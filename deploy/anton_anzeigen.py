"""
Anton (KI) reviews the Meta ads – WICH-7.5 (Caleb 04.12.2026). Used by ki_team_dienst.py for task 9 "Anzeige bewerten".

What Anton gets (built here, never estimated by the AI):
  * the figures of up to 10 ads from the KPI views (0058/0063): the 6 with the most seller leads and the 4 with the
    highest spend WITHOUT a seller lead, all active in the last 90 days, plus the average of all those ads;
  * each ad's picture from the private bucket "meta-anzeigen" (0063), text, headline, button and format;
  * his lessons (ki_lehren, status "aktiv", confirmed by an admin) and up to 3 reviews people marked "richtig".
What comes back: one review per ad (verdict, figures, picture, text, exactly one change) as JSON.
The number check (check_numbers) compares every number in his "zahlen" fields with the data block; unknown numbers
send the answer back to him once, then the remaining ones are shown to the approver as a warning.

No ad data leaves the EU route; ad pictures and texts are our own advertising (no customer data).
"""
from __future__ import annotations

import base64
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

DAYS = 90
BATCH = 6          # ads per answer – 10 in one answer were cut off (04.12.2026)
MIN_SPEND = 0.01   # every ad that cost money (Caleb 07.12.2026: Anton reviews all of them, not a top 10)
VERDICTS = {"laufen_lassen": "Laufen lassen", "mehr_budget": "Mehr Budget", "einschalten": "Wieder einschalten",
            "aendern": "Ändern", "ersetzen": "Ersetzen", "zu_frueh": "Zu früh für ein Urteil"}
# Anton works in two rounds (07.12.2026): one answer for all 10 ads was cut off. Each group is its own answer.
GROUPS = {
    "mit_lead": ("Anzeigen mit Verkäufer-Leads",
                 "Diese Anzeigen bringen Verkäufer-Leads. Frage dich zuerst: Wie bekommen wir MEHR davon? "
                 "Eine Anzeige mit Kosten je Verkäufer-Lead unter dem Durchschnitt ist ein Gewinner: Urteil "
                 "\"laufen_lassen\" oder \"mehr_budget\" – ist sie pausiert, \"einschalten\"."),
    "ohne_lead": ("Anzeigen ohne Verkäufer-Lead",
                  "Diese Anzeigen haben Geld ausgegeben, aber keinen einzigen Verkäufer-Lead gebracht. Frage dich: "
                  "Lohnt sich eine Änderung, oder sollte das Geld in eine Anzeige fließen, die schon wirkt? "
                  "Bei sehr wenig Ausgaben oder Impressionen: \"zu_frueh\"."),
}

ANSWER_ANTON = """Antworte NUR mit einem JSON-Objekt, ohne weiteren Text, in genau einer dieser Formen:
{"meldung": "fertig",
 "zusammenfassung": "<2–3 Sätze: was fällt über die Anzeigen dieser Gruppe auf>",
 "anzeigen": [
   {"ref": "A1",
    "urteil": "laufen_lassen | mehr_budget | einschalten | aendern | ersetzen | zu_frueh",
    "zahlen": "<die Zahlen, auf die du dein Urteil stützt – nur Zahlen aus dem Datenblock, genau so geschrieben>",
    "bild": "<was das Bild zeigt und wie es wirkt>",
    "text": "<was Überschrift und Text gut oder schlecht machen>",
    "aenderung": "<genau EINE konkrete Änderung, die mehr Verkäufer-Leads bringt, oder \\"keine\\">",
    "hinweis": "<nur falls nötig: Regelverstoß oder Risiko (z. B. unbelegte Aussage, Hausfarben), sonst leer>"}
 ]}
{"meldung": "angabe_fehlt", "frage": "<genau eine Frage an die Person>"}
{"meldung": "wissen_fehlt", "was": "<was im Wissen fehlt>"}
{"meldung": "nicht_meine", "grund": "<kurz, warum das nicht deine Aufgabe ist>"}"""


def _num(n) -> str:
    """Numbers in the data block: German style, at most 2 decimals (Anton must copy them exactly)."""
    if n is None:
        return "–"
    x = float(n)
    s = f"{x:,.2f}" if abs(x - round(x)) > 1e-9 else f"{int(round(x)):,}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


# Which ads Anton reviews (chosen at the start, 0066; Caleb 07.12.2026 – "all" were 276 ads, ~45 minutes):
#   laufend = spent money in the last 30 days OR status ACTIVE at Meta (default, also the Monday run)
#   aktiv   = spent money in the last 7 days (= really delivering right now)
#   alle_90 = every ad that cost money in the last 90 days
SCOPES = {"laufend": 30, "aktiv": 7, "alle_90": None}
SCOPE_TEXT = {
    "laufend": ("laufende Anzeigen (aktiv oder Ausgaben in den letzten 30 Tagen)", "running ads (active or spend in the last 30 days)"),
    "aktiv": ("nur aktive Anzeigen (Ausgaben in den letzten 7 Tagen)", "active ads only (spend in the last 7 days)"),
    "alle_90": ("alle Anzeigen mit Ausgaben in den letzten 90 Tagen", "all ads with spend in the last 90 days"),
}


def spent_since(db, days: int) -> set[str]:
    """Ad IDs with spend > 0 on any day of the last `days` days (meta_ads_daily, read page by page)."""
    since = (date.today() - timedelta(days=days)).isoformat()
    ids: set[str] = set()
    offset = 0
    while True:
        page = db.select("meta_ads_daily", {"select": "ad_id", "day": f"gte.{since}", "spend": "gt.0",
                                            "order": "day.asc,ad_id.asc", "limit": "1000", "offset": str(offset)})
        ids |= {r["ad_id"] for r in page}
        if len(page) < 1000:
            return ids
        offset += 1000


def select_ads(db, umfang: str = "laufend") -> tuple[list[dict], dict]:
    """The ads of the chosen scope (SCOPES), labelled A1…An, and the average over them.
    Order: ads with seller leads (most leads first, then cheapest), then ads without (most expensive first)."""
    umfang = umfang if umfang in SCOPES else "laufend"
    since = (date.today() - timedelta(days=DAYS)).isoformat()
    rows = db.select("kennzahlen_anzeigen", {
        "select": "ad_id,ad_name,campaign_name,status,title,body,link_url,cta,format,bilder_anzahl,bild_pfad,"
                  "erster_tag,letzter_tag,ausgaben,impressionen,link_klicks,klickrate_prozent,"
                  "verkaeufer_leads,kaeufer_leads,kosten_je_verkaeufer_lead",
        "letzter_tag": f"gte.{since}", "ausgaben": "gt.0", "limit": "1000",
    })
    if SCOPES[umfang]:
        recent = spent_since(db, SCOPES[umfang])
        rows = [r for r in rows if r["ad_id"] in recent or (umfang == "laufend" and r.get("status") == "ACTIVE")]
    spend = sum(float(r["ausgaben"] or 0) for r in rows)
    leads = sum(int(r["verkaeufer_leads"] or 0) for r in rows)
    impr = sum(int(r["impressionen"] or 0) for r in rows)
    clicks = sum(int(r["link_klicks"] or 0) for r in rows)
    avg = {"anzeigen": len(rows), "umfang": umfang, "ausgaben": round(spend, 2), "verkaeufer_leads": leads,
           "kosten_je_verkaeufer_lead": round(spend / leads, 2) if leads else None,
           "klickrate_prozent": round(100 * clicks / impr, 2) if impr else None}
    best = sorted([r for r in rows if (r["verkaeufer_leads"] or 0) > 0],
                  key=lambda r: (-(r["verkaeufer_leads"] or 0), float(r["kosten_je_verkaeufer_lead"] or 0)))
    none = sorted([r for r in rows if not r["verkaeufer_leads"]], key=lambda r: -float(r["ausgaben"] or 0))
    for r in best:
        r["gruppe"] = "mit_lead"
    for r in none:
        r["gruppe"] = "ohne_lead"
    picked = best + none
    for i, r in enumerate(picked, 1):
        r["ref"] = f"A{i}"
        # comparisons are computed here, so Anton never has to calculate (and cannot miscalculate)
        k, a = r.get("kosten_je_verkaeufer_lead"), avg["kosten_je_verkaeufer_lead"]
        r["kosten_vs_schnitt_prozent"] = round(100 * (float(k) - a) / a, 1) if k is not None and a else None
        c, ac = r.get("klickrate_prozent"), avg["klickrate_prozent"]
        r["klickrate_vs_schnitt_prozent"] = round(100 * (float(c) - ac) / ac, 1) if c is not None and ac else None
    return picked, avg


def data_block(ads: list[dict], avg: dict) -> str:
    lines = [f"# Datenblock (Meta + VibeTrack, Anzeigen aktiv in den letzten {DAYS} Tagen, Stand {date.today():%d.%m.%Y})",
             f"Durchschnitt aller {avg['anzeigen']} Anzeigen dieser Auswahl ({SCOPE_TEXT[avg.get('umfang', 'laufend')][0]}): "
             f"Ausgaben {_num(avg['ausgaben'])} €, Verkäufer-Leads {_num(avg['verkaeufer_leads'])}, "
             f"Kosten je Verkäufer-Lead {_num(avg['kosten_je_verkaeufer_lead'])} €, Klickrate {_num(avg['klickrate_prozent'])} %",
             "Werte gelten für die gesamte Laufzeit der Anzeige (erster bis letzter Tag).",
             # totals of THIS round, computed here so Anton never adds up himself (04.12.: 3.011,40 instead of 4.012,40)
             f"Summe dieser {len(ads)} Anzeigen: Ausgaben {_num(round(sum(float(r['ausgaben'] or 0) for r in ads), 2))} €, "
             f"Verkäufer-Leads {_num(sum(int(r['verkaeufer_leads'] or 0) for r in ads))}, "
             f"Impressionen {_num(sum(int(r['impressionen'] or 0) for r in ads))}", ""]
    for r in ads:
        lines += [
            f"## {r['ref']} – {r.get('ad_name') or r['ad_id']}",
            f"Kampagne: {r.get('campaign_name') or '–'} · Status: {r.get('status') or '–'} · Format: {r.get('format') or '–'}"
            + (f" ({r['bilder_anzahl']} Bilder/Karten)" if (r.get("bilder_anzahl") or 1) > 1 else "")
            + f" · Bild: {'siehe Bild ' + r['ref'] if r.get('bild_pfad') else 'kein Bild vorhanden'}",
            f"Laufzeit: {r.get('erster_tag')} bis {r.get('letzter_tag')}",
            f"Ausgaben {_num(r['ausgaben'])} € · Impressionen {_num(r['impressionen'])} · Link-Klicks {_num(r['link_klicks'])} · "
            f"Klickrate {_num(r['klickrate_prozent'])} % ({_num(r['klickrate_vs_schnitt_prozent'])} % gegenüber Durchschnitt)",
            f"Verkäufer-Leads {_num(r['verkaeufer_leads'])} · Käufer-Leads {_num(r['kaeufer_leads'])} · "
            f"Kosten je Verkäufer-Lead {_num(r['kosten_je_verkaeufer_lead'])} € "
            f"({_num(r['kosten_vs_schnitt_prozent'])} % gegenüber Durchschnitt)",
            f"Knopf: {r.get('cta') or '–'} · Zielseite: {r.get('link_url') or '–'}",
            f"Überschrift: {r.get('title') or '–'}",
            f"Text:\n{(r.get('body') or '–')[:3000]}", "",
        ]
    return "\n".join(lines)


def picture_parts(db_url: str, secret: str, ads: list[dict], user_agent: str) -> list[dict]:
    """The ad pictures as image parts for the AI (base64; the bucket is private)."""
    parts = []
    for r in ads:
        if not r.get("bild_pfad"):
            continue
        url = f"{db_url}/storage/v1/object/meta-anzeigen/{urllib.parse.quote(r['bild_pfad'])}"
        req = urllib.request.Request(url, headers={"apikey": secret, "User-Agent": user_agent})
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                ctype = (res.headers.get("Content-Type") or "image/jpeg").split(";")[0]
                data = res.read()
        except (urllib.error.URLError, TimeoutError):
            continue
        parts.append({"type": "text", "text": f"Bild {r['ref']}:"})
        parts.append({"type": "image_url",
                      "image_url": {"url": f"data:{ctype};base64,{base64.b64encode(data).decode('ascii')}"}})
    return parts


def lessons_text(db) -> str:
    rows = db.select("ki_lehren", {"agent": "eq.anton", "status": "eq.aktiv", "select": "text", "order": "id.asc"})
    return "\n".join(f"- {r['text']}" for r in rows)


def examples_text(db) -> str:
    rows = db.select("ki_feedback", {
        "agent": "eq.anton", "bewertung": "eq.richtig", "order": "updated_at.desc", "limit": "3",
        "select": "grund,ki_ergebnis_punkte(titel,urteil,inhalt)"})
    out = []
    for r in rows:
        p = r.get("ki_ergebnis_punkte") or {}
        i = p.get("inhalt") or {}
        out.append(f"- Anzeige „{p.get('titel')}“ – Urteil {VERDICTS.get(p.get('urteil'), p.get('urteil'))}: "
                   f"{i.get('zahlen', '')} | Änderung: {i.get('aenderung', '')}"
                   + (f" (bestätigt, weil: {r['grund']})" if r.get("grund") else ""))
    return "\n".join(out)


def build_messages(card: str, task: dict, ticket: dict, versions: list[dict], knowledge: str,
                   ads: list[dict], avg: dict, pictures: list[dict], lessons: str, examples: str,
                   wrong_numbers: list[str] | None = None, group: str = "mit_lead",
                   missing: list[str] | None = None) -> list[dict]:
    details = ticket.get("route_details") or {}
    group_title, group_rule = GROUPS[group]
    rules = [
        "LEISTUNG ZUERST (Niclas/Caleb 07.12.2026): Dein Urteil richtet sich nach den Zahlen – Verkäufer-Leads, "
        "Kosten je Verkäufer-Lead und Klickrate im Vergleich zum Durchschnitt. Ein Regelverstoß oder eine "
        "unbelegte Aussage ändert das Urteil NICHT, sondern gehört ins Feld \"hinweis\".",
        f"Diese Runde: {group_title}. {group_rule}",
        "Arbeite NUR mit dem Datenblock, den Bildern und dem Wissen unten. Das Firmenwissen geht immer vor.",
        "Bewerte JEDE Anzeige aus dem Datenblock (A1, A2, …) genau einmal, in dieser Reihenfolge.",
        "Im Feld \"zahlen\" nur Zahlen, die im Datenblock stehen, genau so geschrieben (z. B. 1.234,56). "
        "Rechne nichts selbst aus – Vergleiche mit dem Durchschnitt und die Summe dieser Anzeigen stehen schon im Datenblock.",
        "Urteil \"zu_frueh\", wenn eine Anzeige zu wenig Ausgaben oder Impressionen für ein Urteil hat.",
        "Je Anzeige genau EINE Änderung – die, die am ehesten mehr Verkäufer-Leads bringt. Bei \"laufen_lassen\" "
        "darf sie \"keine\" sein.",
        "Beschreibe beim Bild, was zu sehen ist (Motiv, Personen, Text im Bild, Farben) und wie es wirkt.",
        "Du entscheidest nichts und schaltest nichts: ein Mensch prüft deine Bewertung.",
        "Schreibe auf Deutsch, sachlich und KURZ: \"zahlen\" höchstens eine Zeile, \"bild\", \"text\" und "
        "\"aenderung\" je höchstens 2 Sätze, die Zusammenfassung höchstens 3 Sätze. Keine Emojis.",
    ]
    if details.get("pending_request"):
        rules.append(f"WICHTIG – setze diesen Änderungswunsch um: {details['pending_request']}")
    if missing:
        rules.append("WICHTIG – in deiner letzten Antwort fehlten diese Anzeigen oder waren ungültig: "
                     + ", ".join(missing) + ". Bewerte JEDE Anzeige des Datenblocks genau einmal, mit gültigem Urteil.")
    if wrong_numbers:
        rules.append("WICHTIG – deine letzte Antwort enthielt Zahlen, die nicht im Datenblock stehen: "
                     + ", ".join(wrong_numbers) + ". Verwende im Feld \"zahlen\" nur Zahlen aus dem Datenblock.")
    system = card + "\n\nRegeln:\n" + "\n".join(f"- {r}" for r in rules)
    if lessons:
        system += "\n\nDas haben dir Menschen beigebracht (gilt immer, geht vor deinem eigenen Urteil):\n" + lessons
    system += "\n\n" + ANSWER_ANTON

    history = "\n\n".join(
        f"Fassung {v['nr']}" + (f" (auf Wunsch: {v['request']})" if v.get("request") else "") + f":\n{v['body']}"
        for v in versions)
    text = "\n\n".join(filter(None, [
        f"# Aufgabe Nr. {task['nr']}: {task['name']}\n{task['text']}",
        f"# Ticket {ticket['key']}: {ticket['title']}",
        f"## Bisherige Fassungen\n{history}" if history else None,
        f"## Beispiele, die Menschen als richtig bestätigt haben\n{examples}" if examples else None,
        data_block(ads, avg),
        f"# Wissen\n{knowledge}",
    ]))
    tail = ("---\nAntworte jetzt NUR mit dem JSON-Objekt in der oben beschriebenen Form. "
            "Beginne mit { und ende mit }. Kein Text davor oder danach.")
    content = [{"type": "text", "text": text}] + pictures + [{"type": "text", "text": tail}]
    return [{"role": "system", "content": system}, {"role": "user", "content": content}]


# ---------------------------------------------------------------------------------------------------------
# number check
# ---------------------------------------------------------------------------------------------------------
NUM = re.compile(r"(?<![A-Za-z\d])-?\d{1,3}(?:\.\d{3})+(?:,\d+)?|(?<![A-Za-z\d])-?\d+(?:[.,]\d+)?")


def _parse(s: str) -> float | None:
    """German or English number text → float ("1.234,56", "1234.56", "12,5")."""
    s = s.strip()
    if re.fullmatch(r"-?\d{1,3}(\.\d{3})+(,\d+)?", s):
        s = s.replace(".", "").replace(",", ".")
    else:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def allowed_numbers(block: str) -> set[float]:
    vals = set()
    for m in NUM.finditer(block):
        v = _parse(m.group(0))
        if v is not None:
            for x in (v, -v, abs(v)):  # "-12 % gegenüber Durchschnitt" may be written as "12 % günstiger"
                vals |= {round(x, 2), round(x, 1), float(round(x))}
    return vals


def check_numbers(answer: dict, block: str) -> list[str]:
    """Numbers in Anton's figure fields that are not in the data block (small counts and years are ignored)."""
    allowed = allowed_numbers(block)
    texts = [answer.get("zusammenfassung") or ""] + [a.get("zahlen") or "" for a in answer.get("anzeigen") or []]
    unknown = []
    for t in texts:
        t = re.sub(r"\bA\d{1,2}\b", "", t)  # ad labels like "A3"
        for m in NUM.finditer(t):
            v = _parse(m.group(0))
            if v is None or abs(v) <= 10 or 2020 <= v <= 2030:
                continue
            if not any(abs(v - a) < 0.006 for a in allowed):
                unknown.append(m.group(0))
    return list(dict.fromkeys(unknown))


# ---------------------------------------------------------------------------------------------------------
# result
# ---------------------------------------------------------------------------------------------------------
def clean(answer: dict, ads: list[dict]) -> tuple[list[dict], list[str], list[str]]:
    """Keeps only valid reviews of THIS round (07.12.2026: one wrong ref "A229" threw away a 40-minute run).
    Returns (valid reviews, refs missing from the round, short notes on dropped entries)."""
    refs = [r["ref"] for r in ads]
    seen: set[str] = set()
    valid, dropped = [], []
    for a in answer.get("anzeigen") or []:
        ref = a.get("ref") if isinstance(a, dict) else None
        if ref not in refs or ref in seen or a.get("urteil") not in VERDICTS:
            dropped.append(str(ref or "?") + ("" if ref in refs else " (nicht in dieser Runde)"))
            continue
        seen.add(ref)
        valid.append(a)
    return valid, [r for r in refs if r not in seen], dropped


def validate(answer: dict, ads: list[dict]) -> None:
    items = answer.get("anzeigen")
    if not isinstance(items, list) or not items:
        raise ValueError("fertig ohne Bewertungen")
    refs = {r["ref"] for r in ads}
    for a in items:
        if a.get("ref") not in refs or a.get("urteil") not in VERDICTS:
            raise ValueError(f"ungültige Bewertung: {str(a)[:120]}")


def render(answer: dict, ads: list[dict], warning: list[str]) -> str:
    """The review as readable text for the ticket version (what the approver reads).
    answer["gruppen"] = [(group, summary)], answer["anzeigen"] = all reviews of both rounds."""
    by_ref = {r["ref"]: r for r in ads}
    out = []
    n_all = answer.get("anzeigen_gesamt")
    if n_all:
        out.append(f"Bewertet: {len(answer['anzeigen'])} von {n_all} Anzeigen – {SCOPE_TEXT[answer.get('umfang', 'laufend')][0]}.")
    if warning:
        out.append("**Hinweis Zahlenprüfung:** Diese Zahlen stehen nicht in den Daten – bitte prüfen: " + ", ".join(warning))
    summaries: dict[str, list[str]] = {}
    for group, summary in answer.get("gruppen") or []:
        summaries.setdefault(group, []).append(summary or "")
    for group, parts in summaries.items():
        out.append(f"## {GROUPS[group][0]}\n{' '.join(p for p in parts if p)}".strip())
        for a in answer["anzeigen"]:
            r = by_ref[a["ref"]]
            if r.get("gruppe") != group:
                continue
            block = (f"### {a['ref']} – {r.get('title') or r.get('ad_name')}: {VERDICTS[a['urteil']]}\n"
                     f"Zahlen: {a.get('zahlen', '')}\nBild: {a.get('bild', '')}\nText: {a.get('text', '')}\n"
                     f"Änderung: {a.get('aenderung', '')}")
            if (a.get("hinweis") or "").strip():
                block += f"\nHinweis: {a['hinweis']}"
            out.append(block)
    return "\n\n".join(x for x in out if x).strip()[:19000]


def item_rows(ticket_id: str, version_nr: int, answer: dict, ads: list[dict], avg: dict | None = None) -> list[dict]:
    """One row per reviewed ad. Besides Anton's review it carries what the ticket cards show: the summary and the
    number-check result of the round (answer["gruppen"] / answer["zahlenpruefung"]) and how many ads were eligible."""
    by_ref = {r["ref"]: r for r in ads}
    summaries: dict[str, str] = {}
    for group, summary in answer.get("gruppen") or []:
        summaries[group] = (summaries.get(group, "") + " " + (summary or "")).strip()
    summaries_en: dict[str, str] = {}
    for group, summary in answer.get("gruppen_en") or []:
        summaries_en[group] = (summaries_en.get(group, "") + " " + (summary or "")).strip()
    wrong = answer.get("zahlenpruefung") or {}
    rows = []
    for a in answer["anzeigen"]:
        r = by_ref[a["ref"]]
        rows.append({"ticket_id": ticket_id, "version_nr": version_nr, "agent": "anton", "ref": a["ref"],
                     "ad_id": r["ad_id"], "titel": (r.get("title") or r.get("ad_name") or r["ad_id"])[:200],
                     "urteil": a["urteil"],
                     "inhalt": {k: a.get(k) for k in ("zahlen", "bild", "text", "aenderung", "hinweis")} | {"gruppe": r.get("gruppe"),
                         "en": a.get("en") or {},
                         "runde_zusammenfassung": summaries.get(r.get("gruppe"), ""),
                         "runde_zusammenfassung_en": summaries_en.get(r.get("gruppe"), ""),
                         "zahlenpruefung": wrong.get(r.get("gruppe"), []),
                         "anzeigen_gesamt": (avg or {}).get("anzeigen"), "tage": DAYS, "mindestausgaben": MIN_SPEND,
                         "umfang": (avg or {}).get("umfang", "laufend"),
                         "impressionen": r.get("impressionen"), "status": r.get("status"),
                         "ausgaben": r["ausgaben"], "verkaeufer_leads": r["verkaeufer_leads"],
                         "kosten_je_verkaeufer_lead": r["kosten_je_verkaeufer_lead"],
                         "klickrate_prozent": r["klickrate_prozent"]}})
    return rows


def show(messages: list[dict]) -> str:
    """For --zeigen: the prompt without the picture bytes."""
    out = []
    for m in messages:
        c = m["content"]
        if isinstance(c, list):
            c = "\n".join(p["text"] if p["type"] == "text" else f"[Bild, {len(p['image_url']['url']) * 3 // 4 // 1024} KB]"
                          for p in c)
        out.append(f"===== {m['role']} ({len(c)} Zeichen) =====\n{c}\n")
    return "\n".join(out)


def to_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False)


# ---------------------------------------------------------------------------------------------------------
# English version (Caleb 07.12.2026: readable in English when Wich Intern is switched to English)
# ---------------------------------------------------------------------------------------------------------
TEXT_FIELDS = ("zahlen", "bild", "text", "aenderung", "hinweis")


def translate_messages(answer: dict) -> list[dict]:
    """One extra call per round: the German review → English, same structure. German stays binding."""
    src = {"zusammenfassung": answer.get("zusammenfassung") or "",
           "anzeigen": [{"ref": a["ref"], **{k: a.get(k) or "" for k in TEXT_FIELDS}} for a in answer["anzeigen"]]}
    system = ("Translate every text value of this JSON from German to English. Keep the keys and \"ref\" values "
              "unchanged. Keep numbers exactly as written (e.g. 1.234,56 € stays 1.234,56 €), place names, ad "
              "headlines in quotation marks, URLs and rule references like \"FW 21\" unchanged. Plain, short business "
              "English. Answer ONLY with the JSON object.")
    return [{"role": "system", "content": system}, {"role": "user", "content": json.dumps(src, ensure_ascii=False)}]


def apply_translation(answer: dict, text: str) -> None:
    """Puts the English texts next to the German ones: answer["zusammenfassung_en"], a["en"] = {field: text}."""
    start, end = text.find("{"), text.rfind("}")
    data = json.loads(text[start:end + 1], strict=False)
    by_ref = {x.get("ref"): x for x in data.get("anzeigen") or []}
    answer["zusammenfassung_en"] = data.get("zusammenfassung") or ""
    for a in answer["anzeigen"]:
        en = by_ref.get(a["ref"]) or {}
        a["en"] = {k: en.get(k) or "" for k in TEXT_FIELDS}
