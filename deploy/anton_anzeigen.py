"""
Anton (KI) reviews the Meta ads – WICH-7.5 (Caleb 04.12.2026). Used by ki_team_dienst.py for task 9 "Anzeige bewerten".

What Anton gets (built here, never estimated by the AI):
  * the figures of ALL ads of the chosen scope (0066), grouped by Niclas's categories (0069/0070) – seller-lead
    categories first – each compared with the average of its own category and judged against its own goal
    (seller leads, traffic, impressions, applications);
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
# WICH-7.9 (Caleb 14.12.2026): what accepting a card starts (0094 anton_punkt_umsetzen). Anton suggests one per ad;
# the admin can change it on the card before clicking.
ACTIONS = {"keine": "Keine", "text": "Text ändern", "varianten": "Neue Varianten", "seite": "Landingpage/Formular",
           "bild": "Bild/Motiv", "video": "Video", "budget": "Mehr Budget", "pausieren": "Pausieren",
           "einschalten": "Wieder einschalten", "umschichten": "Geld umschichten"}
ACTION_LABELS = {**ACTIONS, "regeln": "Regeln korrigieren"}  # "regeln" = second step on a card (0095), never Anton's
ACTION_BY_VERDICT = {"laufen_lassen": "keine", "zu_frueh": "keine", "mehr_budget": "budget", "einschalten": "einschalten",
                     "aendern": "text", "ersetzen": "varianten"}


def action_for(a: dict) -> str:
    """Anton's action if it is a known one, else derived from the verdict (older runs, slips)."""
    act = str(a.get("aktion") or "").strip().lower()
    if act in ACTIONS:
        return act
    return ACTION_BY_VERDICT.get(a.get("urteil"), "keine")
# Anton reviews ALL ads, each against the goal of its category (Niclas 07.12.2026, migration 0069/0070).
# Seller leads are the most important, so their categories come first. Each category is its own round(s).
LEAD_CATS = ("suchauftrag", "erstgespraech")
CPM_MAX_HAUS = 20.0  # Niclas 07.12.2026: stage 2 ("Anlässe", Haus-Werbung) – CPM at most 20 €
# 0093 (Niclas 13.12.2026): employer & growth ads (key "personal") are marketing again – reviewed like trust
GROUP_ORDER = ("suchauftrag", "erstgespraech", "retargeting", "haus", "vertrauen", "personal", "ohne")
# key → (title DE, title EN, rule for Anton)
GROUPS = {
    "suchauftrag": ("Suchauftrag + Investor/Mehrfamilienhaus (Ziel: Verkäufer-Leads)",
                    "Search order + investor/MFH (goal: seller leads)",
                    "Ziel dieser Kategorie: Verkäufer-Leads – das Wichtigste überhaupt. Frage dich zuerst: Wie bekommen wir MEHR "
                    "davon? Kosten je Verkäufer-Lead unter dem Durchschnitt der Kategorie = Gewinner: \"laufen_lassen\" oder "
                    "\"mehr_budget\", pausiert \"einschalten\". Geld ohne Verkäufer-Lead: ändern oder Geld umschichten."),
    "erstgespraech": ("Erstgespräch (Ziel: Verkäufer-Leads)", "First consultation (goal: seller leads)",
                      "Ziel dieser Kategorie: Verkäufer-Leads (Erstgespräch gebucht). Gleiche Regeln wie beim Suchauftrag: "
                      "Kosten je Verkäufer-Lead im Vergleich zum Durchschnitt der Kategorie entscheiden."),
    "retargeting": ("Retargeting (Ziel: Traffic)", "Retargeting (goal: traffic)",
                    "Ziel dieser Kategorie: Traffic – Menschen, die uns schon kennen, kommen wieder auf die Seite (eigenes "
                    "Setup). Miss an Link-Klicks, Kosten je Klick und Klickrate im Vergleich zum Durchschnitt der Kategorie. "
                    "Verkäufer-Leads sind ein Bonus, ihr Fehlen ist KEIN Fehler."),
    "haus": ("Haus-Werbung (Ziel: Traffic, CPM höchstens 20 €)", "House ads (goal: traffic, CPM at most €20)",
             "Ziel dieser Kategorie (Stufe 2, Anlässe): Traffic, der das Retargeting-Publikum aufbaut. Grenze: CPM höchstens "
             "20 € – liegt eine Anzeige darüber, ist das das Wichtigste. Sonst Kosten je Klick und Klickrate im Vergleich "
             "zum Durchschnitt der Kategorie. Fehlende Verkäufer-Leads sind KEIN Fehler."),
    "vertrauen": ("Vertrauen, Bekanntheit (Ziel: Impressionen)", "Trust, awareness (goal: impressions)",
                  "Ziel dieser Kategorie (Stufe 1): viele Menschen sehen uns – Impressionen zu niedrigem CPM. Miss am CPM im "
                  "Vergleich zum Durchschnitt der Kategorie und daran, ob Bild und Text Vertrauen schaffen. Fehlende Klicks "
                  "oder Leads sind KEIN Fehler."),
    "personal": ("Arbeitgeber & Wachstum (Ziel: Impressionen)", "Employer & growth (goal: impressions)",
                 "Ziel dieser Kategorie (wie Stufe 1): Menschen sehen, dass Wich wächst und ein guter Arbeitgeber ist – das "
                 "schafft Vertrauen, auch bei Eigentümern (Niclas). Miss am CPM im Vergleich zum Durchschnitt der Kategorie "
                 "und daran, ob Bild und Text Wachstum und ein echtes Team zeigen. Bewerbungen sind eine Zusatz-Information, "
                 "ihr Fehlen ist KEIN Fehler; fehlende Klicks oder Verkäufer-Leads auch nicht."),
    "ohne": ("Ohne Kategorie", "Without category",
             "Die Kampagne dieser Anzeigen hat noch keine Kategorie. Bewerte nach Verkäufer-Leads und Klickrate und schreibe "
             "in \"hinweis\", welche Kategorie du vermutest (Suchauftrag, Erstgespräch, Retargeting, Haus-Werbung, "
             "Vertrauen, Arbeitgeber & Wachstum)."),
    # older runs (before 07.12.2026 evening) – only to read their reports
    "mit_lead": ("Anzeigen mit Verkäufer-Leads", "Ads with seller leads", ""),
    "ohne_lead": ("Anzeigen ohne Verkäufer-Lead", "Ads without a seller lead", ""),
}

ANSWER_ANTON = """Antworte NUR mit einem JSON-Objekt, ohne weiteren Text, in genau einer dieser Formen:
{"meldung": "fertig",
 "zusammenfassung": "<2–3 Sätze: was fällt über die Anzeigen dieser Gruppe auf>",
 "anzeigen": [
   {"ref": "A1",
    "urteil": "laufen_lassen | mehr_budget | einschalten | aendern | ersetzen | zu_frueh",
    "zahlen": "<die Zahlen, auf die du dein Urteil stützt – nur Zahlen aus dem Datenblock, genau so geschrieben>",
    "problem": "<EIN Satz: was an den Zahlen das Problem ist, mit den Zahlen – oder \\"kein Problem\\">",
    "bild": "<was das Bild zeigt und wie es wirkt>",
    "text": "<was Überschrift und Text gut oder schlecht machen>",
    "aenderung": "<genau EINE konkrete Änderung, die das Ziel der Kategorie am ehesten verbessert, oder \\"keine\\">",
    "aktion": "keine | text | varianten | seite | bild | video | budget | pausieren | einschalten | umschichten",
    "wirkung": "<EIN Satz: was sich durch die Änderung verbessern soll, z. B. mehr Verkäufer-Leads aus denselben Klicks – oder leer>",
    "sicher": true,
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


def _f(v) -> float:
    return float(v or 0)


def _rate(x: float, y: float, factor: float = 1.0) -> float | None:
    return round(factor * x / y, 2) if y else None


def _vs(value, avg) -> float | None:
    """value compared with the category average, in percent (computed here – Anton never calculates)."""
    return round(100 * (float(value) - avg) / avg, 1) if value is not None and avg else None


def category_figures(rows: list[dict]) -> dict:
    """Totals and averages of one group of ads (one category)."""
    spend = sum(_f(r["ausgaben"]) for r in rows)
    impr = sum(_f(r["impressionen"]) for r in rows)
    clicks = sum(_f(r["link_klicks"]) for r in rows)
    leads = sum(_f(r["verkaeufer_leads"]) for r in rows)
    conv = sum(_f(r.get("bewerbungen")) or _f(r.get("meta_leads")) for r in rows)
    return {"anzeigen": len(rows), "ausgaben": round(spend, 2), "impressionen": int(impr), "link_klicks": int(clicks),
            "verkaeufer_leads": int(leads), "conversions": int(conv),
            "kosten_je_verkaeufer_lead": _rate(spend, leads), "cpm": _rate(spend, impr, 1000),
            "kosten_je_klick": _rate(spend, clicks), "klickrate_prozent": _rate(clicks, impr, 100),
            "kosten_je_conversion": _rate(spend, conv)}


def target_cost_per_lead(db) -> float | None:
    """Niclas's target: cost per seller lead at most … € (kennzahlen_ziele 'kosten_lead', 0081/0083: 375 €)."""
    try:
        rows = db.select("kennzahlen_ziele", {"select": "wert", "key": "eq.kosten_lead"})
        return float(rows[0]["wert"]) if rows and rows[0].get("wert") is not None else None
    except Exception:  # noqa: BLE001 – without a target the review still works
        return None


def select_ads(db, umfang: str = "laufend") -> tuple[list[dict], dict]:
    """The ads of the chosen scope (SCOPES), grouped by category (GROUP_ORDER, seller-lead categories first),
    labelled A1…An, with every comparison against the average of their OWN category computed here."""
    umfang = umfang if umfang in SCOPES else "laufend"
    since = (date.today() - timedelta(days=DAYS)).isoformat()
    rows = db.select("kennzahlen_anzeigen", {
        "select": "ad_id,ad_name,campaign_id,campaign_name,status,title,body,link_url,cta,format,bilder_anzahl,bild_pfad,"
                  "video_bild_pfad,video_laenge,karten_bild_pfad,karten,"
                  "erster_tag,letzter_tag,ausgaben,impressionen,link_klicks,klickrate_prozent,meta_leads,"
                  "verkaeufer_leads,kaeufer_leads,bewerbungen,kosten_je_verkaeufer_lead",
        "letzter_tag": f"gte.{since}", "ausgaben": "gt.0", "limit": "1000",
    })
    if SCOPES[umfang]:
        recent = spent_since(db, SCOPES[umfang])
        rows = [r for r in rows if r["ad_id"] in recent or (umfang == "laufend" and r.get("status") == "ACTIVE")]
    cats = {c["campaign_id"]: c["kategorie"] for c in (db.rpc("meta_kategorien_alle", {}) or [])}
    for r in rows:
        r["gruppe"] = cats.get(r.get("campaign_id")) or "ohne"
        r["cpm"] = _rate(_f(r["ausgaben"]), _f(r["impressionen"]), 1000)
        r["kosten_je_klick"] = _rate(_f(r["ausgaben"]), _f(r["link_klicks"]))
        r["conversions"] = int(_f(r.get("bewerbungen")) or _f(r.get("meta_leads")))
        r["kosten_je_conversion"] = _rate(_f(r["ausgaben"]), r["conversions"])
    overall = category_figures(rows)
    avg = {"anzeigen": len(rows), "umfang": umfang, "ausgaben": overall["ausgaben"],
           "verkaeufer_leads": overall["verkaeufer_leads"],
           "kosten_je_verkaeufer_lead": overall["kosten_je_verkaeufer_lead"],
           "klickrate_prozent": overall["klickrate_prozent"], "kategorien": {},
           "ziel_kosten_lead": target_cost_per_lead(db)}
    picked: list[dict] = []
    for g in GROUP_ORDER:
        grp = [r for r in rows if r["gruppe"] == g]
        if not grp:
            continue
        fig = category_figures(grp)
        avg["kategorien"][g] = fig
        if g in LEAD_CATS or g == "ohne":
            grp.sort(key=lambda r: (-_f(r["verkaeufer_leads"]), _f(r["kosten_je_verkaeufer_lead"]) if r["verkaeufer_leads"] else -_f(r["ausgaben"])))
        else:
            grp.sort(key=lambda r: -_f(r["ausgaben"]))
        for r in grp:
            r["kosten_vs_schnitt_prozent"] = _vs(r.get("kosten_je_verkaeufer_lead"), fig["kosten_je_verkaeufer_lead"])
            r["klickrate_vs_schnitt_prozent"] = _vs(r.get("klickrate_prozent"), fig["klickrate_prozent"])
            r["cpm_vs_schnitt_prozent"] = _vs(r["cpm"], fig["cpm"])
            r["klick_vs_schnitt_prozent"] = _vs(r["kosten_je_klick"], fig["kosten_je_klick"])
        picked += grp
    for i, r in enumerate(picked, 1):
        r["ref"] = f"A{i}"
    attach_followups(db, picked)
    return picked, avg


FOLLOW_UP_DAYS = 42  # look back at what was started from Anton's cards in the last six weeks


def _in(ids) -> str:
    return "in.(" + ",".join('"' + str(i).replace('"', "") + '"' for i in ids) + ")"


def attach_followups(db, ads: list[dict]) -> None:
    """WICH-7.9: for every ad with a change started from an earlier review (ki_umsetzung, 0094): what, when, the
    ticket and its status, and the figures 7 days before vs. since – computed here, Anton only compares."""
    by_ad = {r["ad_id"]: r for r in ads}
    if not by_ad:
        return
    since = (date.today() - timedelta(days=FOLLOW_UP_DAYS)).isoformat()
    try:
        done = db.select("ki_umsetzung", {"select": "ad_id,aktion,created_at,ticket_id", "ad_id": _in(by_ad),
                                          "created_at": f"gte.{since}", "order": "created_at.desc"})
    except Exception:  # noqa: BLE001 – before 0094 the table does not exist; the review works without it
        return
    latest: dict[str, dict] = {}
    for u in done:  # newest per ad; the change for the figures counts before a rules fix
        cur = latest.get(u["ad_id"])
        if cur is None or (cur["aktion"] == "regeln" and u["aktion"] != "regeln"):
            latest[u["ad_id"]] = u
    if not latest:
        return
    tickets = {t["id"]: t for t in db.select("it_tickets", {
        "select": "id,key,status,route_step,done_at",
        "id": _in([u["ticket_id"] for u in latest.values() if u.get("ticket_id")] or ["00000000-0000-0000-0000-000000000000"])})}
    first = min(date.fromisoformat(u["created_at"][:10]) for u in latest.values()) - timedelta(days=7)
    days = db.select("meta_ads_daily", {"select": "ad_id,day,spend,impressions,link_clicks", "ad_id": _in(latest),
                                        "day": f"gte.{first.isoformat()}", "limit": "5000"})
    leads = db.select("kennzahlen_vt_ziele", {"select": "meta_ad_id,tag", "meta_ad_id": _in(latest),
                                              "gruppe": "eq.verkaeufer", "tag": f"gte.{first.isoformat()}", "limit": "5000"})
    yesterday = date.today() - timedelta(days=1)
    for ad_id, u in latest.items():
        start = date.fromisoformat(u["created_at"][:10])
        t = tickets.get(u.get("ticket_id")) or {}

        def figures(lo: date, hi: date) -> dict:
            rows = [d for d in days if d["ad_id"] == ad_id and lo.isoformat() <= d["day"] <= hi.isoformat()]
            spend = sum(_f(d["spend"]) for d in rows)
            impr = sum(_f(d["impressions"]) for d in rows)
            clicks = sum(_f(d["link_clicks"]) for d in rows)
            n = sum(1 for x in leads if x["meta_ad_id"] == ad_id and lo.isoformat() <= str(x["tag"])[:10] <= hi.isoformat())
            return {"ausgaben": round(spend, 2), "impressionen": int(impr), "link_klicks": int(clicks),
                    "klickrate_prozent": _rate(clicks, impr, 100), "verkaeufer_leads": n}

        since_days = (yesterday - start).days + 1
        by_ad[ad_id]["umsetzung"] = {
            "aktion": ACTION_LABELS.get(u["aktion"], u["aktion"]), "datum": start.strftime("%d.%m.%Y"),
            "ticket": t.get("key") or "–",
            "erledigt": t.get("status") == "erledigt" or t.get("route_step") == "erledigt",
            "vorher": figures(start - timedelta(days=7), start - timedelta(days=1)),
            "seitdem": figures(start, yesterday) if since_days > 0 else None, "tage_seitdem": max(since_days, 0)}


def data_block(ads: list[dict], avg: dict) -> str:
    """The figures Anton may use – everything computed here. One round = ads of ONE category."""
    group = ads[0].get("gruppe", "ohne") if ads else "ohne"
    fig = (avg.get("kategorien") or {}).get(group) or category_figures(ads)
    rnd = category_figures(ads)
    lines = [f"# Datenblock (Meta + VibeTrack, Anzeigen aktiv in den letzten {DAYS} Tagen, Stand {date.today():%d.%m.%Y})",
             f"Kategorie dieser Runde: {GROUPS[group][0]}",
             f"Durchschnitt aller {fig['anzeigen']} Anzeigen dieser Kategorie ({SCOPE_TEXT[avg.get('umfang', 'laufend')][0]}): "
             f"Ausgaben {_num(fig['ausgaben'])} €, Impressionen {_num(fig['impressionen'])}, CPM {_num(fig['cpm'])} €, "
             f"Link-Klicks {_num(fig['link_klicks'])}, Kosten je Klick {_num(fig['kosten_je_klick'])} €, "
             f"Klickrate {_num(fig['klickrate_prozent'])} %, Verkäufer-Leads {_num(fig['verkaeufer_leads'])}, "
             f"Kosten je Verkäufer-Lead {_num(fig['kosten_je_verkaeufer_lead'])} €"
             + (f", Conversions {_num(fig['conversions'])}, Kosten je Conversion {_num(fig['kosten_je_conversion'])} €"
                if group == "personal" else ""),
             "Werte gelten für die gesamte Laufzeit der Anzeige (erster bis letzter Tag). "
             "„gegenüber Durchschnitt“ = gegenüber dem Durchschnitt dieser Kategorie.",
             # totals of THIS round, computed here so Anton never adds up himself (04.12.: 3.011,40 instead of 4.012,40)
             f"Summe dieser {len(ads)} Anzeigen: Ausgaben {_num(rnd['ausgaben'])} €, "
             f"Verkäufer-Leads {_num(rnd['verkaeufer_leads'])}, Impressionen {_num(rnd['impressionen'])}, "
             f"Link-Klicks {_num(rnd['link_klicks'])}", ""]
    if group == "haus":
        lines.insert(2, f"Grenze dieser Kategorie (Niclas): CPM höchstens {_num(CPM_MAX_HAUS)} €.")
    target = (avg or {}).get("ziel_kosten_lead")
    if target and group in (*LEAD_CATS, "ohne"):
        lines.insert(2, f"Ziel (Niclas): Kosten je Verkäufer-Lead höchstens {_num(target)} €.")
    for r in ads:
        cpm_line = f"CPM {_num(r['cpm'])} € ({_num(r['cpm_vs_schnitt_prozent'])} % gegenüber Durchschnitt)"
        if group == "haus" and r["cpm"] is not None:
            cpm_line += " – über der Grenze" if r["cpm"] > CPM_MAX_HAUS else " – innerhalb der Grenze"
        lines += [
            f"## {r['ref']} – {r.get('ad_name') or r['ad_id']}",
            f"Kampagne: {r.get('campaign_name') or '–'} · Status: {r.get('status') or '–'} · Format: {r.get('format') or '–'}"
            + (f" ({r['bilder_anzahl']} Bilder/Karten)" if (r.get("bilder_anzahl") or 1) > 1 else "")
            + (f" · Video ({_num(r.get('video_laenge'))} Sekunden): 4 Standbilder aus dem Film (2 × 2: oben links Anfang, "
               f"oben rechts ¼, unten links ½, unten rechts ¾) – siehe Bild {r['ref']}; Ton hörst du nicht"
               if r.get("format") == "video" and r.get("video_bild_pfad") else
               f" · Karussell: ALLE {len(r.get('karten') or [])} Karten in einem Bild (von links oben nach rechts unten in "
               f"Reihenfolge) – siehe Bild {r['ref']}"
               if r.get("format") == "karussell" and r.get("karten_bild_pfad") else
               f" · Bild: NUR das Titelbild (Standbild) des Videos – siehe Bild {r['ref']}; den Film selbst siehst du NICHT"
               if r.get("format") == "video" and r.get("bild_pfad") else
               f" · Bild: {'siehe Bild ' + r['ref'] if r.get('bild_pfad') else 'kein Bild vorhanden'}"),
            f"Laufzeit: {r.get('erster_tag')} bis {r.get('letzter_tag')}",
            f"Ausgaben {_num(r['ausgaben'])} € · Impressionen {_num(r['impressionen'])} · {cpm_line}",
            f"Link-Klicks {_num(r['link_klicks'])} · Kosten je Klick {_num(r['kosten_je_klick'])} € "
            f"({_num(r['klick_vs_schnitt_prozent'])} % gegenüber Durchschnitt) · "
            f"Klickrate {_num(r['klickrate_prozent'])} % ({_num(r['klickrate_vs_schnitt_prozent'])} % gegenüber Durchschnitt)",
            f"Verkäufer-Leads {_num(r['verkaeufer_leads'])} · Käufer-Leads {_num(r['kaeufer_leads'])} · "
            f"Kosten je Verkäufer-Lead {_num(r['kosten_je_verkaeufer_lead'])} € "
            f"({_num(r['kosten_vs_schnitt_prozent'])} % gegenüber Durchschnitt)"
            + target_note(r, group, target)
            + (f" · Conversions (Bewerbungen) {_num(r['conversions'])} · Kosten je Conversion {_num(r['kosten_je_conversion'])} €"
               if group == "personal" else ""),
            *followup_lines(r),
            f"Knopf: {r.get('cta') or '–'} · Zielseite: {r.get('link_url') or '–'}",
            f"Überschrift: {r.get('title') or '–'}",
            f"Text:\n{(r.get('body') or '–')[:3000]}",
            *([f"Karte {i + 1}: {(k.get('titel') or '–')}" + (f" – {k['text']}" if k.get("text") else "")
               for i, k in enumerate(r.get("karten") or [])] if r.get("format") == "karussell" else []),
            "",
        ]
    return "\n".join(lines)


def target_note(r: dict, group: str, target: float | None) -> str:
    """WICH-7.9 (Caleb 14.12.2026): say in the data whether an ad is within Niclas's cost target – computed here."""
    if not target or group not in (*LEAD_CATS, "ohne") or not r.get("verkaeufer_leads"):
        return ""
    cost = r.get("kosten_je_verkaeufer_lead")
    if cost is None:
        return ""
    return " – im Ziel" if float(cost) <= target else " – über dem Ziel"


def followup_lines(r: dict) -> list[str]:
    """WICH-7.9: what was started for this ad after the last review, with figures before and since."""
    u = r.get("umsetzung")
    if not u:
        return []

    def fig(x: dict) -> str:
        return (f"Ausgaben {_num(x['ausgaben'])} €, Impressionen {_num(x['impressionen'])}, Link-Klicks {_num(x['link_klicks'])}, "
                f"Klickrate {_num(x['klickrate_prozent'])} %, Verkäufer-Leads {_num(x['verkaeufer_leads'])}")

    lines = [f"Umgesetzt nach der letzten Bewertung: {u['aktion']} – angenommen am {u['datum']} (Ticket {u['ticket']}, "
             f"{'erledigt' if u['erledigt'] else 'noch nicht erledigt'})",
             f"  7 Tage vorher: {fig(u['vorher'])}"]
    if u.get("seitdem"):
        lines.append(f"  seitdem ({u['tage_seitdem']} Tage): {fig(u['seitdem'])}")
    return lines


def picture_parts(db_url: str, secret: str, ads: list[dict], user_agent: str) -> list[dict]:
    """The ad pictures as image parts for the AI (base64; the bucket is private)."""
    parts = []
    for r in ads:
        # video ads: the 2 × 2 still frames (0087); carousels: all cards in one picture (0088); else the picture
        pfad = (r.get("video_bild_pfad") if r.get("format") == "video" and r.get("video_bild_pfad") else
                r.get("karten_bild_pfad") if r.get("format") == "karussell" and r.get("karten_bild_pfad") else r.get("bild_pfad"))
        if not pfad:
            continue
        url = f"{db_url}/storage/v1/object/meta-anzeigen/{urllib.parse.quote(pfad)}"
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
                   wrong_numbers: list[str] | None = None, group: str = "ohne",
                   missing: list[str] | None = None) -> list[dict]:
    details = ticket.get("route_details") or {}
    group_title, _, group_rule = GROUPS[group]
    rules = [
        "LEISTUNG ZUERST, gemessen am ZIEL DER KATEGORIE (Niclas/Caleb 07.12.2026): Jede Anzeige gehört zu einer "
        "Kategorie mit eigenem Ziel (Verkäufer-Leads, Traffic, Impressionen oder Bewerbungen). Dein Urteil richtet sich "
        "nach den Zahlen dieses Ziels im Vergleich zum Durchschnitt der Kategorie. Ein Regelverstoß oder eine unbelegte "
        "Aussage ändert das Urteil NICHT, sondern gehört ins Feld \"hinweis\".",
        "AM ENDE ZÄHLEN VERKÄUFER-LEADS (Caleb 08.12.2026): Jede Anzeige – auch Bekanntheit, Haus-Werbung und Retargeting – "
        "ist ein Schritt auf dem Weg zum Verkäufer-Lead (Spitze des Trichters). Eine Traffic- oder Bekanntheits-Anzeige ohne "
        "eigenen Lead ist darum kein Fehler; bringt sie trotzdem Verkäufer-Leads, ist das ein klares Plus und gehört ins Urteil. "
        "Deine Änderung soll immer auch fragen: Bringt sie am Ende mehr Verkäufer-Leads?",
        f"Diese Runde: {group_title}. {group_rule}",
        "Arbeite NUR mit dem Datenblock, den Bildern und dem Wissen unten. Das Firmenwissen geht immer vor.",
        "Bewerte JEDE Anzeige aus dem Datenblock (A1, A2, …) genau einmal, in dieser Reihenfolge.",
        "Im Feld \"zahlen\" nur Zahlen, die im Datenblock stehen, genau so geschrieben (z. B. 1.234,56). "
        "Rechne nichts selbst aus – Vergleiche mit dem Durchschnitt und die Summe dieser Anzeigen stehen schon im Datenblock.",
        "Urteil \"zu_frueh\", wenn eine Anzeige zu wenig Ausgaben oder Impressionen für ein Urteil hat.",
        "ZUERST DAS ZIEL: Steht bei einer Anzeige \"im Ziel\" (Kosten je Verkäufer-Lead höchstens so hoch wie Niclas' "
        "Ziel), ist sie ein Erfolg: Urteil \"laufen_lassen\" oder \"mehr_budget\". \"aendern\" oder \"ersetzen\" nur "
        "mit einem klaren Grund aus den Zahlen, und den nennst du im Feld \"problem\".",
        "Feld \"problem\": EIN Satz, was an den Zahlen nicht stimmt, mit den Zahlen aus dem Datenblock (z. B. \"1.247 "
        "Link-Klicks, aber nur 6 Verkäufer-Leads\"). Ohne Problem: \"kein Problem\". Deine Änderung muss genau dieses "
        "Problem lösen, und \"wirkung\" sagt in einem Satz, was sich dadurch verbessern soll.",
        "Feld \"sicher\": false, wenn deine Änderung auf etwas zielt, das du NICHT siehst – die Landingpage, das "
        "Formular, die Zielgruppe oder die Einstellungen im Werbekonto. Dann ist sie eine Vermutung, und du schreibst in "
        "\"aenderung\" zuerst, was ein Mensch dort prüfen soll. Sonst true.",
        "Feld \"hinweis\" ist NUR für echte Regelverstöße in Bild und Text, mit Regel (z. B. FW 12). Freigegebene Belege "
        "aus dem Wissen sind kein Verstoß. Der Hinweis ändert dein Urteil nicht und hat mit der Änderung nichts zu tun.",
        "Je Anzeige genau EINE Änderung – die, die das Ziel ihrer Kategorie am ehesten verbessert. Bei \"laufen_lassen\" "
        "darf sie \"keine\" sein.",
        "Beschreibe beim Bild, was zu sehen ist (Motiv, Personen, Text im Bild, Farben) und wie es wirkt.",
        "VIDEOS mit Standbildern (im Datenblock steht \"4 Standbilder aus dem Film\"): Du siehst ein Bild mit 4 Szenen "
        "(oben links Anfang, oben rechts ¼, unten links ½, unten rechts ¾). Beginne das Feld \"bild\" mit "
        "\"Video (4 Standbilder, X s):\" und beschreibe kurz den Ablauf: was am Anfang zu sehen ist (die ersten Sekunden "
        "entscheiden, ob jemand stehen bleibt), was sich ändert, ob Text im Bild lesbar ist und ob am Ende klar ist, was "
        "man tun soll. Ton hörst du nicht – behaupte nichts über Sprache oder Musik; was zwischen den Standbildern "
        "passiert, weißt du nicht.",
        "KARUSSELLS (im Datenblock steht \"ALLE … Karten in einem Bild\"): Du siehst alle Karten nebeneinander, in "
        "Reihenfolge von links oben nach rechts unten; Überschrift und Text je Karte stehen im Datenblock. Beginne das "
        "Feld \"bild\" mit \"Karussell (N Karten):\" und beurteile die Geschichte: ob die erste Karte zum Weiterwischen "
        "bringt, ob die Karten aufeinander aufbauen und ob die letzte Karte klar zum nächsten Schritt führt. Nenne "
        "Karten mit ihrer Nummer (\"Karte 3\").",
        "VIDEOS ohne Standbilder (im Datenblock steht \"NUR das Titelbild\"): Du siehst nur das Titelbild. Beginne das "
        "Feld \"bild\" mit \"Video (nur Titelbild gesehen):\" und behaupte nichts über Inhalt, Länge, Ton oder Ablauf.",
        "Du entscheidest nichts und schaltest nichts: ein Mensch prüft deine Bewertung.",
        "Feld \"aktion\" = was deine Änderung braucht, wenn ein Mensch sie annimmt: \"text\" (Überschrift, Text oder "
        "Einstieg neu – schreibt Theo), \"varianten\" (neue Anzeigen nach dem Muster dieser Anzeige – schreibt Theo), "
        "\"seite\" (Landingpage oder Formular), \"bild\" (Bild oder Motiv), \"video\", \"budget\" (mehr Budget), "
        "\"pausieren\", \"einschalten\", \"umschichten\" (Geld in eine andere Anzeige) oder \"keine\" (bei "
        "\"laufen_lassen\" ohne Änderung und bei \"zu_frueh\"). Genau eine, passend zu deiner Änderung.",
        "Steht bei einer Anzeige \"Umgesetzt nach der letzten Bewertung\", prüfe zuerst, ob das gewirkt hat: vergleiche "
        "die Zahlen vorher und seitdem aus dem Datenblock und nenne das Ergebnis am Anfang des Feldes \"zahlen\" "
        "(z. B. \"Neuer Text: Klickrate 1,2 % statt 0,8 %\", ohne Datum). Wenige Tage seitdem = noch kein sicheres Urteil.",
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
    texts = [answer.get("zusammenfassung") or ""] + [(a.get("zahlen") or "") + " " + (a.get("problem") or "")
                                                     for a in answer.get("anzeigen") or []]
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
        a["aktion"] = action_for(a)
        a["sicher"] = a.get("sicher") is not False and str(a.get("sicher")).lower() != "false"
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
                     f"Zahlen: {a.get('zahlen', '')}\nProblem: {a.get('problem', '')}\n"
                     f"Bild: {a.get('bild', '')}\nText: {a.get('text', '')}\n"
                     f"Änderung{'' if a.get('sicher', True) else ' (Vermutung – erst prüfen)'}: {a.get('aenderung', '')}"
                     + (f"\nSoll bewirken: {a['wirkung']}" if (a.get('wirkung') or '').strip() else ""))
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
                     "inhalt": {k: a.get(k) for k in ("zahlen", "problem", "bild", "text", "aenderung", "wirkung", "hinweis")}
                     | {"gruppe": r.get("gruppe"),
                         "aktion": action_for(a), "sicher": a.get("sicher", True),
                         "en": a.get("en") or {},
                         "runde_zusammenfassung": summaries.get(r.get("gruppe"), ""),
                         "runde_zusammenfassung_en": summaries_en.get(r.get("gruppe"), ""),
                         "zahlenpruefung": wrong.get(r.get("gruppe"), []),
                         "anzeigen_gesamt": (avg or {}).get("anzeigen"), "tage": DAYS, "mindestausgaben": MIN_SPEND,
                         "umfang": (avg or {}).get("umfang", "laufend"),
                         "impressionen": r.get("impressionen"), "status": r.get("status"),
                         "ausgaben": r["ausgaben"], "verkaeufer_leads": r["verkaeufer_leads"],
                         "kosten_je_verkaeufer_lead": r["kosten_je_verkaeufer_lead"],
                         "klickrate_prozent": r["klickrate_prozent"],
                         "link_klicks": r.get("link_klicks"), "cpm": r.get("cpm"), "kosten_je_klick": r.get("kosten_je_klick"),
                         "conversions": r.get("conversions"), "kosten_je_conversion": r.get("kosten_je_conversion")}})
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
TEXT_FIELDS = ("zahlen", "problem", "bild", "text", "aenderung", "wirkung", "hinweis")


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
