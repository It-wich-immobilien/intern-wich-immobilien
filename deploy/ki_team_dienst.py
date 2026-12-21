#!/usr/bin/env python3
"""
WICH-7.4 – Ausführungsdienst für das KI-Team Marketing (Theo schreibt, Paula prüft).

Läuft auf dem Server jede Minute (crontab von "wich"; flock verhindert, dass zwei Läufe gleichzeitig arbeiten):
    * * * * * flock -n /tmp/ki-team-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/ki_team_dienst.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/ki-team-dienst.log 2>&1

Ablauf je Aufgabe (der Weg selbst steht in der Datenbank, Migration 0049):
  1. ki_work_todo      – welche Aufgaben stehen bei "KI arbeitet" oder "Prüfung"? Nur wenn Team und Assistent
                          eingeschaltet sind und das Monatsbudget nicht erreicht ist (Migration 0053).
  2. ki_work_claim     – Aufgabe beanspruchen, damit kein zweiter Lauf sie auch bearbeitet.
  3. Auftrag bauen     – Karte des Assistenten + Aufgabe aus dem Katalog + Angaben und Antworten im Ticket
                          + bisherige Fassungen + das Wissen aus dem Wiki (Firmenwissen und das Fachwissen der Aufgabe).
  4. KI fragen         – OpenRouter, nur EU-Weg, Anbieter ohne Speicherung. Die KI antwortet mit genau einer der
                          vier Meldungen als JSON: fertig · angabe_fehlt · wissen_fehlt · nicht_meine.
  5. ki_route_report   – Meldung an den Weg (wie der Test-Knopf, nur echt). Der Weg schiebt die Aufgabe weiter.
  6. ki_run_log        – Lauf mit echten Kosten protokollieren (für Budget und Admin-Seite /ki-team/steuerung).

Kein KI-Assistent sendet, veröffentlicht oder schaltet etwas: das Ergebnis landet nur im Ticket.
Nur Python-Standardbibliothek. Schlüssel aus der .env (nie im Code, nie im Git):
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY, OPENROUTER_MODEL (optional)

Von Hand (zum Verstehen und Prüfen):
  python3 deploy/ki_team_dienst.py --env … --probe              # zeigt nur, welche Aufgaben dran wären
  python3 deploy/ki_team_dienst.py --env … --zeigen AUF-5       # zeigt den Auftrag an die KI für AUF-5, ohne KI-Aufruf
  python3 deploy/ki_team_dienst.py --env … --ticket AUF-5       # bearbeitet nur AUF-5 (wenn es dran ist)
  python3 deploy/ki_team_dienst.py --env … --anton-woche         # starts Anton's weekly ad review (cron, Mondays)

Anton (task 9 "Anzeige bewerten", 0064): see anton_anzeigen.py. He gets figures + pictures of the ads, his confirmed
lessons and examples people marked "richtig"; every number he cites is checked against the data; each ad review is
stored in ki_ergebnis_punkte, so admins can give feedback per ad (training page).
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import anton_anzeigen as anton  # noqa: E402 – lives next to this file

OPENROUTER_URL = "https://eu.openrouter.ai/api/v1/chat/completions"  # nur EU, wie die App
DEFAULT_MODEL = "anthropic/claude-haiku-5.5"
USER_AGENT = "WichIntern-KI-Team/1.0 (+https://intern.wich-immobilien.de)"  # Cloudflare sperrt "Python-urllib" (1010)
ACTIVE = {"theo", "paula", "anton"}  # Theo + Paula since 02.12.2026; Anton (task 9, ad review) since 04.12.2026
ANTON_TASK = 9  # "Anzeige bewerten" – built by anton_anzeigen.py (data block, pictures, lessons, number check)
CHECK_TASK = {"paula": 4}  # Paula prüft Texte immer auch mit dem Wissen von Aufgabe 4 „Text prüfen“
MAX_PAGE_CHARS = 30000  # je Wiki-Seite höchstens so viel Text
MAX_KNOWLEDGE_CHARS = 160000  # Wissen insgesamt (≈ 40.000 Tokens, wenige Cent je Lauf)

# Der Katalog (Karten und Aufgaben) liegt als erzeugte Datei in der App; wir lesen dieselben Daten.
CATALOG = Path(__file__).resolve().parent.parent / "web" / "src" / "lib" / "ki-team" / "marketing.ts"


# ---------------------------------------------------------------------------------------------------------
# Kleine Helfer
# ---------------------------------------------------------------------------------------------------------
def log(msg: str) -> None:
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def read_env(path: str) -> dict:
    env = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def http(method: str, url: str, headers: dict, body=None, timeout: int = 60):
    """Eine HTTP-Anfrage mit JSON hin und zurück."""
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(
        url, data=data, method=method,
        headers={"Content-Type": "application/json", "User-Agent": USER_AGENT, **headers},
    )
    with urllib.request.urlopen(req, timeout=timeout) as res:
        text = res.read().decode("utf-8")
        return json.loads(text) if text else None


class Supabase:
    """Datenbank mit dem geheimen Schlüssel: Funktionen aufrufen (rpc) und Tabellen lesen (select)."""

    def __init__(self, url: str, secret_key: str):
        self.url = url.rstrip("/")
        self.headers = {"apikey": secret_key}

    def rpc(self, name: str, args: dict):
        return http("POST", f"{self.url}/rest/v1/rpc/{name}", self.headers, args)

    def select(self, table: str, query: dict):
        return http("GET", f"{self.url}/rest/v1/{table}?{urllib.parse.urlencode(query)}", self.headers) or []


def load_catalog() -> tuple[dict, dict]:
    """Liest MARKETING_TEAM und MARKETING_TASKS aus marketing.ts (dort als JSON erzeugt)."""
    src = CATALOG.read_text(encoding="utf-8")

    def block(name: str):
        m = re.search(rf"export const {name}: \w+\[\] = (\[.*?\n\]);", src, re.S)
        if not m:
            raise RuntimeError(f"{name} nicht gefunden in {CATALOG}")
        return json.loads(m.group(1))

    team = {a["id"]: a for a in block("MARKETING_TEAM")}
    tasks = {t["nr"]: t for t in block("MARKETING_TASKS")}
    return team, tasks


# ---------------------------------------------------------------------------------------------------------
# Wissen aus dem Wiki
# ---------------------------------------------------------------------------------------------------------
def wiki_pages(db: Supabase, path: str, with_children: bool = True) -> list[dict]:
    """Eine veröffentlichte Wiki-Seite (und ihre Unterseiten, z. B. die Festlegungen von Niclas)."""
    cols = {"select": "path,title,content_md,confidential", "status": "eq.published", "order": "path"}
    pages = db.select("pages", {**cols, "path": f"eq.{path}"})
    if with_children:
        pages += db.select("pages", {**cols, "path": f"like.{path}/*"})
    # Sicherheitsnetz: vertrauliche Seiten gehen nie an einen KI-Anbieter
    return [p for p in pages if not p.get("confidential")]


def knowledge_text(db: Supabase, task_paths: list[str]) -> str:
    # Reihenfolge beim Laden: zuerst das Fachwissen der Aufgabe (vollständig, mit den Festlegungen von Niclas),
    # dann das Firmenwissen. So wird nie das Wissen gekürzt, das die Aufgabe am dringendsten braucht.
    # (Inhaltlich gilt trotzdem: Firmenwissen geht vor – das steht in den Regeln und in der Überschrift.)
    parts, total = [], 0
    sections = [("Fachwissen dieser Aufgabe", wiki_pages(db, path)) for path in task_paths]
    sections.append(("Firmenwissen (geht immer vor)", wiki_pages(db, "ki-wissen/firmenwissen")))
    seen = set()
    for heading, pages in sections:
        for p in pages:
            if p["path"] in seen:
                continue
            seen.add(p["path"])
            text = (p["content_md"] or "")[:MAX_PAGE_CHARS]
            if total + len(text) > MAX_KNOWLEDGE_CHARS:
                parts.append(f"(Weiteres Wissen gekürzt: {p['title']})")
                continue
            total += len(text)
            parts.append(f"## {heading}: {p['title']}\n{text}")
    return "\n\n".join(parts) if parts else "(kein Wissen gefunden)"


# ---------------------------------------------------------------------------------------------------------
# Der Auftrag an die KI
# ---------------------------------------------------------------------------------------------------------
ANSWER_WRITER = """Antworte NUR mit einem JSON-Objekt, ohne weiteren Text, in genau einer dieser Formen:
{"meldung": "fertig", "text": "<dein Ergebnis>"}
{"meldung": "angabe_fehlt", "frage": "<genau eine Frage an die Person>"}
{"meldung": "wissen_fehlt", "was": "<was im Wissen fehlt>"}
{"meldung": "nicht_meine", "grund": "<kurz, warum das nicht deine Aufgabe ist>"}"""

ANSWER_CHECKER = """Antworte NUR mit einem JSON-Objekt, ohne weiteren Text, in genau einer dieser Formen:
{"meldung": "fertig", "urteil": "frei", "fundstelle": "<kurz: welche Regeln geprüft>"}
{"meldung": "fertig", "urteil": "nicht_frei", "fundstelle": "<Regel und Stelle im Wissen>", "bessere_fassung": "<Beispiel>"}
{"meldung": "wissen_fehlt", "was": "<welche Regel im Wissen fehlt>"}
{"meldung": "nicht_meine", "grund": "<kurz, warum das nicht deine Aufgabe ist>"}"""


def card_text(a: dict) -> str:
    return "\n".join([
        f"Du bist {a['name']} (KI), {a['role']} bei der Wich Immobilien GmbH (Immobilienmakler in Oberfranken).",
        a.get("about", ""),
        f"Dein Auftrag: {a.get('mission', '')}",
        f"Nicht deine Aufgabe: {a.get('notMission', '')}",
        f"Grenzen: {a.get('limits', '')}",
        f"Zugriff: {a.get('access', '')}",
    ])


def build_messages(role: str, agent: dict, task: dict, ticket: dict, versions: list[dict], knowledge: str) -> list[dict]:
    details = ticket.get("route_details") or {}
    angaben = "\n".join(f"- {k}: {v}" for k, v in details.items() if isinstance(v, str) and not k.startswith("pending_"))
    answers = "\n".join(f"- Frage: {a.get('question') or '–'}\n  Antwort: {a.get('answer')}" for a in details.get("answers", []))
    history = "\n\n".join(
        f"Fassung {v['nr']}" + (f" (auf Wunsch: {v['request']})" if v.get("request") else "") + f":\n{v['body']}"
        + (f"\nPrüfung: {v['check_result']} – {v.get('check_note') or ''}" if v.get("check_result") else "")
        for v in versions
    )

    rules = [
        "Arbeite NUR mit dem Wissen unten und den Angaben im Ticket. Das Firmenwissen geht immer vor.",
        "Erfinde nichts: keine Preise, Zahlen, Namen, Versprechen oder Fakten, die nicht im Ticket oder im Wissen stehen.",
        "Fehlt eine Angabe zum Auftrag, melde \"angabe_fehlt\" mit genau EINER Frage.",
        "Fehlt eine Regel oder Information im Wissen, melde \"wissen_fehlt\".",
        "Gehört der Auftrag nicht zu deinen Aufgaben, melde \"nicht_meine\".",
        "Schreibe auf Deutsch. Keine Emojis.",
        "Fasse dich kurz: nur das Ergebnis, keine Erklärungen, keine Vorbemerkungen, keine Zusammenfassung.",
    ]
    if role == "writer":
        rules.append("Liefere das Ergebnis so, wie die Aufgabe es beschreibt (z. B. drei Varianten), mit \"fertig\".")
        if details.get("pending_request"):
            rules.append(f"WICHTIG – setze diesen Änderungswunsch um: {details['pending_request']}")
        answer = ANSWER_WRITER
    else:
        latest = versions[-1] if versions else None
        rules.append("Prüfe die NEUESTE Fassung vollständig gegen Firmenwissen und Fachwissen, nicht nur Teile.")
        if latest and latest.get("request"):
            rules.append(f"Prüfe zusätzlich, ob dieser Änderungswunsch erfüllt ist: {latest['request']}. "
                         "Verstößt der Wunsch selbst gegen eine Regel, urteile \"nicht_frei\" und nenne die Regel.")
        rules.append("Bei \"nicht_frei\": nenne die Regel (Fundstelle) und gib eine bessere Fassung als Beispiel.")
        answer = ANSWER_CHECKER

    system = card_text(agent) + "\n\nRegeln:\n" + "\n".join(f"- {r}" for r in rules) + "\n\n" + answer
    user = "\n\n".join(filter(None, [
        f"# Aufgabe Nr. {task['nr']}: {task['name']}\n{task['text']}",
        f"# Ticket {ticket['key']}: {ticket['title']}",
        f"## Angaben\n{angaben}" if angaben else None,
        f"## Antworten auf Rückfragen\n{answers}" if answers else None,
        f"## Bisherige Fassungen\n{history}" if history else None,
        f"# Wissen\n{knowledge}",
        # ganz am Ende wiederholt – Vorgaben direkt vor der Antwort werden am zuverlässigsten befolgt
        "---\nAntworte jetzt NUR mit dem JSON-Objekt in der oben beschriebenen Form. "
        "Beginne mit { und ende mit }. Kein Text davor oder danach.",
    ]))
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


class TruncatedError(RuntimeError):
    """The answer hit the token limit. Carries the usage, because the (incomplete) answer still cost money."""

    def __init__(self, usage: dict, text: str = ""):
        super().__init__("Antwort abgeschnitten (zu lang)")
        self.usage = usage
        self.text = text  # the incomplete answer – only its start and end go into the server log


def ask_ai(messages: list[dict], key: str, model: str, temperature: float, max_tokens: int = 8000) -> tuple[str, dict]:
    # Hinweis: Die Antwort mit "{" vorzubeginnen geht hier nicht (Amazon Bedrock erlaubt das nicht). Deshalb steht
    # die Formvorgabe zusätzlich ganz am Ende des Auftrags (build_messages).
    data = http(
        "POST", OPENROUTER_URL,
        {"Authorization": f"Bearer {key}", "HTTP-Referer": "https://intern.wich-immobilien.de", "X-Title": "Wich Intern KI-Team"},
        {"model": model, "messages": messages, "max_tokens": max_tokens,
         "temperature": temperature, "usage": {"include": True}},  # OpenRouter liefert dann die echten Kosten mit
        timeout=180,
    )
    choice = data["choices"][0]
    if choice.get("finish_reason") == "length":
        # die Antwort hat die Grenze erreicht und ist unvollständig – nicht als Ergebnis verwenden
        raise TruncatedError(data.get("usage") or {}, choice["message"].get("content") or "")
    return (choice["message"].get("content") or "").strip(), data.get("usage") or {}


class FormatError(ValueError):
    """Die KI hat nicht in der vereinbarten Form geantwortet."""


def parse_answer(text: str) -> dict:
    """Holt das JSON aus der Antwort (auch wenn die KI etwas davor oder danach schreibt)."""
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end <= start:
        raise FormatError("keine JSON-Antwort")
    try:
        # strict=False: Zeilenumbrüche direkt im Text sind erlaubt (die KI schreibt mehrzeilige Varianten)
        answer = json.loads(text[start:end + 1], strict=False)
    except json.JSONDecodeError as e:
        raise FormatError(f"JSON fehlerhaft: {e.msg}") from e
    if answer.get("meldung") not in ("fertig", "angabe_fehlt", "wissen_fehlt", "nicht_meine"):
        raise FormatError(f"unbekannte Meldung: {answer.get('meldung')}")
    return answer


def report_args(role: str, answer: dict) -> dict:
    """Übersetzt die Antwort der KI in die Meldung an den Weg (ki_route_report)."""
    m = answer["meldung"]
    if m == "fertig" and role == "writer":
        if not str(answer.get("text", "")).strip():
            raise ValueError("fertig ohne Text")
        return {"p_message": "fertig", "p_body": answer["text"]}
    if m == "fertig":
        verdict = answer.get("urteil")
        if verdict not in ("frei", "nicht_frei"):
            raise ValueError(f"Prüfung ohne gültiges Urteil: {verdict}")
        note = str(answer.get("fundstelle") or "")
        if verdict == "nicht_frei" and answer.get("bessere_fassung"):
            note += f"\n\nBessere Fassung (Beispiel):\n{answer['bessere_fassung']}"
        return {"p_message": "fertig", "p_result": verdict, "p_note": note.strip() or None}
    note = answer.get("frage") or answer.get("was") or answer.get("grund") or ""
    if m == "angabe_fehlt":
        note = one_question(str(note))  # T1 (Niclas 14.12.2026): one question per message
    return {"p_message": m, "p_note": str(note)[:2000]}


_QUESTION_END = re.compile(r'\?["“”»)\]]*\s*$')


def one_question(text: str) -> str:
    """Keep the first question, drop every later question sentence or question list item (same rule as
    web/src/lib/ai/oneQuestion.ts). Statements stay."""
    asked = False
    out = []
    for line in text.split("\n"):
        if asked and re.match(r"^\s*(?:[-*•]|\d+[.)])\s+", line) and "?" in line:
            continue
        kept = []
        for sent in re.findall(r'[^.!?]*[.!?]+["“”»)\]]*\s*|[^.!?]+$', line) or [line]:
            if _QUESTION_END.search(sent):
                if asked:
                    break
                asked = True
            kept.append(sent)
        joined = "".join(kept).rstrip()
        if not joined.strip() and line.strip():
            continue
        out.append(joined)
    return re.sub(r"\n{3,}", "\n\n", "\n".join(out)).rstrip()


# ---------------------------------------------------------------------------------------------------------
# Eine Aufgabe bearbeiten
# ---------------------------------------------------------------------------------------------------------
def load_ticket(db: Supabase, ticket_id: str) -> tuple[dict, list[dict]]:
    ticket = db.select("it_tickets", {
        "id": f"eq.{ticket_id}",
        "select": "id,key,title,team_task,route_step,route_writer,route_checker,route_details",
    })[0]
    versions = db.select("it_ticket_versions", {
        "ticket_id": f"eq.{ticket_id}",
        "select": "nr,body,author_agent,request,check_result,check_note",
        "order": "nr.asc",
    })
    return ticket, versions


def prepare(db: Supabase, team: dict, tasks: dict, ticket_id: str, agent_id: str):
    ticket, versions = load_ticket(db, ticket_id)
    role = "writer" if ticket["route_step"] == "ki" else "checker"
    task = tasks[ticket["team_task"]]
    paths = [k["path"] for k in task.get("knowledge", []) if k.get("path")]
    if role == "checker" and agent_id in CHECK_TASK:
        paths += [k["path"] for k in tasks[CHECK_TASK[agent_id]].get("knowledge", []) if k.get("path")]
    paths = list(dict.fromkeys(paths))  # doppelte entfernen, Reihenfolge behalten
    messages = build_messages(role, team[agent_id], task, ticket, versions, knowledge_text(db, paths))
    return ticket, role, messages


def progress(db: "Supabase", agent: str, ticket_id: str | None, de: str, en: str, step: str | None = None) -> None:
    """A line in the AI log (0066, kind "progress") – what the assistant is doing, like the server log, in German and
    English. Never stops the work: if the log cannot be written, only the server log notes it."""
    try:
        http("POST", f"{db.url}/rest/v1/ai_agent_actions", {**db.headers, "Prefer": "return=minimal"},
             {"agent": agent, "kind": "progress", "ticket_id": ticket_id,
              "detail": {"text": de[:500], "text_en": en[:500], **({"step": step} if step else {})}})
    except Exception as e:  # noqa: BLE001
        log(f"  (Protokoll nicht geschrieben: {str(e)[:80]})")


def eur(usd: float) -> str:
    """Cost for the log line. OpenRouter reports US dollars; shown as such, German number format."""
    return f"{usd:.2f}".replace(".", ",") + " $"


ANTON_MAX_TOKENS = 16000  # per round (anton.BATCH = 6 ads); 10 ads in one answer were cut off on 04.12.2026


def add_usage(total: dict, usage: dict) -> None:
    for k in ("prompt_tokens", "completion_tokens", "cost"):
        total[k] = (total.get(k) or 0) + (usage.get(k) or 0)


class _Done(Exception):
    """Anton's branch finished normally (keeps one shared logging path in work())."""


def prepare_anton(db: Supabase, team: dict, tasks: dict, ticket_id: str) -> dict:
    """Everything Anton's run needs, loaded once for both rounds."""
    ticket, versions = load_ticket(db, ticket_id)
    if ticket["team_task"] != ANTON_TASK:
        raise RuntimeError(f"Diese Runden gelten nur für Aufgabe {ANTON_TASK}")
    task = tasks[ANTON_TASK]
    umfang = (ticket.get("route_details") or {}).get("umfang") or "laufend"
    ads, avg = anton.select_ads(db, umfang)
    if not ads:
        raise RuntimeError(f"keine Anzeigen in der Auswahl „{anton.SCOPE_TEXT.get(umfang, ('?',))[0]}“")
    paths = [k["path"] for k in task.get("knowledge", []) if k.get("path")]
    return {"ticket": ticket, "versions": versions, "task": task, "ads": ads, "avg": avg,
            "knowledge": knowledge_text(db, paths), "lessons": anton.lessons_text(db),
            "examples": anton.examples_text(db), "card": card_text(team["anton"])}


def anton_rounds(ctx: dict) -> list[tuple[str, list[dict]]]:
    """All rounds of one run: each category (seller leads first) in batches of anton.BATCH ads (e.g. 14 → 6 + 6 + 2)."""
    rounds = []
    for group in anton.GROUP_ORDER:
        ads = [r for r in ctx["ads"] if r.get("gruppe") == group]
        rounds += [(group, ads[i:i + anton.BATCH]) for i in range(0, len(ads), anton.BATCH)]
    return rounds


def touch_claim(db: Supabase, ticket_id: str) -> None:
    """A run over all ads can take longer than the 10-minute claim (0053) – renew it after every round."""
    http("PATCH", f"{db.url}/rest/v1/it_tickets?id=eq.{ticket_id}", {**db.headers, "Prefer": "return=minimal"},
         {"route_claimed_at": datetime.now(timezone.utc).isoformat()})


def anton_messages(db: Supabase, ctx: dict, group: str, ads: list[dict], wrong: list[str] | None = None,
                   missing: list[str] | None = None) -> tuple[list[dict], list[dict], str]:
    """Messages for one round (one batch of one group). Returns (messages, ads of the round, data block)."""
    pictures = anton.picture_parts(db.url, db.headers["apikey"], ads, USER_AGENT)
    messages = anton.build_messages(ctx["card"], ctx["task"], ctx["ticket"], ctx["versions"], ctx["knowledge"],
                                    ads, ctx["avg"], pictures, ctx["lessons"], ctx["examples"], wrong, group, missing)
    return messages, ads, anton.data_block(ads, ctx["avg"])


def work_anton(db: Supabase, team: dict, tasks: dict, item: dict, key: str, model: str, total: dict) -> str:
    """One run of Anton in two rounds (ads with seller leads, then ads without), each with the number check
    (one retry). Then one report and one row per ad. Adds the AI usage to `total` as it goes."""
    ticket_id = item["ticket_id"]
    ctx = prepare_anton(db, team, tasks, ticket_id)
    merged: dict = {"gruppen": [], "gruppen_en": [], "anzeigen": [], "zahlenpruefung": {},
                    "anzeigen_gesamt": ctx["avg"].get("anzeigen"), "umfang": ctx["avg"].get("umfang", "laufend")}
    all_wrong: list[str] = []
    rounds = anton_rounds(ctx)
    log(f"  Anton: {len(ctx['ads'])} Anzeigen in {len(rounds)} Runden")
    sc_de, sc_en = anton.SCOPE_TEXT[ctx["avg"].get("umfang", "laufend")]
    progress(db, "anton", ticket_id, f"Beginnt: {len(ctx['ads'])} Anzeigen in {len(rounds)} Runden – {sc_de}",
             f"Starting: {len(ctx['ads'])} ads in {len(rounds)} rounds – {sc_en}", "ki")
    for n_round, (group, batch) in enumerate(rounds, 1):
        messages, ads, block = anton_messages(db, ctx, group, batch)
        answer, wrong, valid = {}, [], []
        for attempt in (1, 2):
            try:
                text, usage = ask_ai(messages, key, model, 0.2, max_tokens=ANTON_MAX_TOKENS)
            except TruncatedError as e:
                add_usage(total, e.usage)
                # our own ad texts only (no customer data): start and end show whether he repeats himself
                log(f"  Abgeschnitten ({group}), {len(e.text)} Zeichen. Anfang: {e.text[:300]!r} … Ende: {e.text[-300:]!r}")
                if attempt == 2:
                    break
                continue
            add_usage(total, usage)
            try:
                answer = parse_answer(text)
            except FormatError as e:
                log(f"  Runde {n_round}: Antwort nicht lesbar ({str(e)[:80]})")
                answer = {}
                if attempt == 2:
                    break
                continue
            if answer["meldung"] != "fertig":
                args = report_args("writer", answer)
                db.rpc("ki_route_report", {"p_ticket": ticket_id, "p_agent": "anton", **args})
                log(f"  {item['ticket_key']}: anton meldet {args['p_message']}")
                return args["p_message"]
            # one bad entry never throws away the run: keep the valid reviews, ask once for the missing ones
            valid, missing, dropped = anton.clean(answer, ads)
            answer["anzeigen"] = valid
            if dropped:
                log(f"  Runde {n_round}: ungültig verworfen: {', '.join(dropped)}")
            wrong = anton.check_numbers(answer, block)
            if (not wrong and not missing) or attempt == 2:
                if missing:
                    log(f"  Runde {n_round}: ohne Bewertung geblieben: {', '.join(missing)}")
                    progress(db, "anton", ticket_id, f"Runde {n_round}: {', '.join(missing)} ohne Bewertung (Antwort unvollständig)",
                             f"Round {n_round}: {', '.join(missing)} not reviewed (answer incomplete)", "ki")
                break
            if wrong:
                log(f"  Zahlenprüfung ({group}): {len(wrong)} Zahl(en) nicht in den Daten – Anton bekommt die Antwort zurück")
                progress(db, "anton", ticket_id, f"Zahlenprüfung Runde {n_round}: {', '.join(wrong)} steht nicht in den Daten – Anton korrigiert",
                         f"Number check round {n_round}: {', '.join(wrong)} is not in the data – Anton corrects it", "ki")
            if missing:
                log(f"  Runde {n_round}: fehlt {', '.join(missing)} – Anton bekommt die Runde noch einmal")
            messages, ads, block = anton_messages(db, ctx, group, batch, wrong, missing)
        if not valid:
            # the round failed twice – note it and go on with the next round instead of losing the whole run
            log(f"  Runde {n_round}/{len(rounds)} ({group}): übersprungen, keine gültige Antwort")
            progress(db, "anton", ticket_id, f"Runde {n_round}/{len(rounds)} übersprungen: keine gültige Antwort nach 2 Versuchen",
                     f"Round {n_round}/{len(rounds)} skipped: no valid answer after 2 attempts", "ki")
            touch_claim(db, ticket_id)
            continue
        # English version of this round (one short extra call); if it fails, the review stays German only
        try:
            text_en, usage_en = ask_ai(anton.translate_messages(answer), key, model, 0.0, max_tokens=ANTON_MAX_TOKENS)
            add_usage(total, usage_en)
            anton.apply_translation(answer, text_en)
        except TruncatedError as e:
            add_usage(total, e.usage)
            log(f"  Englische Fassung abgeschnitten ({group}) – bleibt deutsch")
        except (ValueError, urllib.error.URLError) as e:
            log(f"  Englische Fassung nicht möglich ({group}): {str(e)[:120]} – bleibt deutsch")
        merged["gruppen"].append((group, answer.get("zusammenfassung") or ""))
        merged["gruppen_en"].append((group, answer.get("zusammenfassung_en") or ""))
        merged["anzeigen"] += answer["anzeigen"]
        log(f"  Runde {n_round}/{len(rounds)} ({group}): {len(answer['anzeigen'])} Anzeigen bewertet")
        g_de, g_en = anton.GROUPS[group][0], anton.GROUPS[group][1]
        progress(db, "anton", ticket_id, f"Runde {n_round}/{len(rounds)}: {len(answer['anzeigen'])} Anzeigen bewertet – {g_de}",
                 f"Round {n_round}/{len(rounds)}: {len(answer['anzeigen'])} ads reviewed – {g_en}", "ki")
        touch_claim(db, ticket_id)
    if not merged["anzeigen"]:
        raise RuntimeError("keine einzige gültige Bewertung in allen Runden")
    body = anton.render(merged, ctx["ads"], all_wrong)
    db.rpc("ki_route_report", {"p_ticket": ticket_id, "p_agent": "anton", "p_message": "fertig", "p_body": body})
    nr = db.select("it_ticket_versions", {"ticket_id": f"eq.{ticket_id}", "select": "nr", "order": "nr.desc", "limit": "1"})[0]["nr"]
    http("POST", f"{db.url}/rest/v1/ki_ergebnis_punkte", {**db.headers, "Prefer": "return=minimal"},
         anton.item_rows(ticket_id, nr, merged, ctx["ads"], ctx["avg"]))
    outcome = "fertig" + (f" (Zahlenprüfung: {len(all_wrong)} offen)" if all_wrong else "")
    log(f"  {item['ticket_key']}: anton meldet {outcome}, {len(merged['anzeigen'])} Anzeigen bewertet")
    return outcome


# ---------------------------------------------------------------------------------------------------------
# Decisions (task kind "entscheidung", e.g. 14 "Kampagnen-Entscheidung vorbereiten") – Caleb 08.12.2026
# ---------------------------------------------------------------------------------------------------------
DECISIONS = {"weiterlaufen": "Weiterlaufen", "aendern": "Ändern", "umschichten": "Budget umschichten", "pausieren": "Pausieren"}
ANSWER_DECISION = """Antworte NUR mit einem JSON-Objekt, ohne weiteren Text, in genau einer dieser Formen:
{"meldung": "fertig",
 "empfehlung": "weiterlaufen | aendern | umschichten | pausieren",
 "kurz": "<EIN Satz: deine Empfehlung und der wichtigste Grund, mit einer Zahl aus den Angaben>",
 "gruende": ["<2 bis 4 kurze Gründe, jeder mit einer Zahl aus den Angaben oder einer Regel aus dem Wissen>"],
 "unsicherheit": "<die wichtigste Unsicherheit, ein Satz>",
 "fehlt": ["<was zur Entscheidung noch fehlt, höchstens 3 Punkte>"],
 "naechster_schritt": "<genau EIN konkreter nächster Schritt, den ein Mensch tun kann>"}
{"meldung": "angabe_fehlt", "frage": "<genau eine Frage an die Person>"}
{"meldung": "wissen_fehlt", "was": "<was im Wissen fehlt>"}
{"meldung": "nicht_meine", "grund": "<kurz, warum das nicht deine Aufgabe ist>"}"""


def decision_body(a: dict) -> str:
    """The recommendation as readable text (ticket version, approval history)."""
    lines = [f"Empfehlung: {DECISIONS[a['empfehlung']]}", "", a["kurz"].strip(), "", "Gründe:"]
    lines += [f"• {g}" for g in a["gruende"]]
    lines += ["", f"Unsicherheit: {a.get('unsicherheit', '').strip()}"]
    if a.get("fehlt"):
        lines += ["", "Fehlt noch:"] + [f"• {f}" for f in a["fehlt"]]
    lines += ["", f"Nächster Schritt: {a.get('naechster_schritt', '').strip()}"]
    return "\n".join(lines).strip()


DECISIONS_EN = {"weiterlaufen": "Keep running", "aendern": "Change", "umschichten": "Move budget", "pausieren": "Pause"}


def decision_body_en(empfehlung: str, en: dict) -> str:
    lines = [f"Recommendation: {DECISIONS_EN[empfehlung]}", "", str(en.get("kurz", "")).strip(), "", "Reasons:"]
    lines += [f"• {g}" for g in (en.get("gruende") or [])]
    lines += ["", f"Uncertain: {str(en.get('unsicherheit', '')).strip()}"]
    if en.get("fehlt"):
        lines += ["", "Still missing:"] + [f"• {f}" for f in en["fehlt"]]
    lines += ["", f"Next step: {str(en.get('naechster_schritt', '')).strip()}"]
    return "\n".join(lines).strip()


def check_decision(a: dict) -> None:
    if a.get("empfehlung") not in DECISIONS:
        raise FormatError(f"ungültige Empfehlung: {a.get('empfehlung')}")
    if not str(a.get("kurz", "")).strip():
        raise FormatError("Empfehlung ohne Satz")
    if not isinstance(a.get("gruende"), list) or not a["gruende"]:
        raise FormatError("Empfehlung ohne Gründe")
    a["gruende"] = [str(g).strip() for g in a["gruende"] if str(g).strip()][:4]
    a["fehlt"] = [str(f).strip() for f in (a.get("fehlt") or []) if str(f).strip()][:3]


def work_decision(db: Supabase, team: dict, tasks: dict, item: dict, key: str, model: str, total: dict) -> str:
    """One answer with fields (recommendation, reasons, uncertainty, missing, next step); one retry if the form is wrong.
    Stores the readable text as the version and the fields as a result row (ref "E1") for the decision card."""
    ticket_id = item["ticket_id"]
    ticket, role, messages = prepare(db, team, tasks, ticket_id, "anton")
    messages[0]["content"] = messages[0]["content"].replace(ANSWER_WRITER, ANSWER_DECISION)
    answer = None
    for attempt in (1, 2):
        text, usage = ask_ai(messages, key, model, 0.3)
        add_usage(total, usage)
        try:
            answer = parse_answer(text)
            if answer["meldung"] == "fertig":
                check_decision(answer)
            break
        except FormatError as e:
            log(f"  Entscheidung, Versuch {attempt}: {e}")
            if attempt == 2:
                raise
            messages = messages + [{"role": "assistant", "content": text},
                                   {"role": "user", "content": f"Die Antwort hatte nicht die verlangte Form ({e}). "
                                                               "Antworte NUR mit dem JSON-Objekt wie oben beschrieben."}]
    if answer["meldung"] != "fertig":
        args = report_args("writer", answer)
        db.rpc("ki_route_report", {"p_ticket": ticket_id, "p_agent": "anton", **args})
        return args["p_message"]
    # translate first, then report and store everything at once (see generic path)
    en = translate_fields({k: answer.get(k) for k in ("kurz", "gruende", "unsicherheit", "fehlt", "naechster_schritt")}, key, model, total)
    db.rpc("ki_route_report", {"p_ticket": ticket_id, "p_agent": "anton", "p_message": "fertig", "p_body": decision_body(answer)})
    nr = db.select("it_ticket_versions", {"ticket_id": f"eq.{ticket_id}", "select": "nr", "order": "nr.desc", "limit": "1"})[0]["nr"]
    if en.get("kurz"):
        save_english(db, ticket_id, {"body_en": decision_body_en(answer["empfehlung"], en)})
    details = ticket.get("route_details") or {}
    http("POST", f"{db.url}/rest/v1/ki_ergebnis_punkte", {**db.headers, "Prefer": "return=minimal"}, [{
        "ticket_id": ticket_id, "version_nr": nr, "agent": "anton", "ref": "E1", "ad_id": None,
        "titel": ticket["title"][:200], "urteil": answer["empfehlung"],
        "inhalt": {"art": "entscheidung", "kurz": answer["kurz"], "gruende": answer["gruende"],
                   "unsicherheit": answer.get("unsicherheit", ""), "fehlt": answer["fehlt"],
                   "naechster_schritt": answer.get("naechster_schritt", ""), "werte": details.get("werte") or {}, "en": en},
    }])
    progress(db, "anton", ticket_id, f"Empfehlung: {DECISIONS[answer['empfehlung']]}",
             f"Recommendation: {answer['empfehlung']}", "ki")
    return f"fertig ({DECISIONS[answer['empfehlung']]})"


# ---------------------------------------------------------------------------------------------------------
# English next to German (Caleb 08.12.2026, 0076): every result is translated right after it is written.
# A failed translation never stops the work – the German result stands, English is only missing.
# ---------------------------------------------------------------------------------------------------------
GLOSSARY = ("Real-estate terms: Auftrag/Aufträge = mandate(s) (never \"order\"), Lead = lead, Termin = appointment, "
            "Provision = commission, Kampagne = campaign, Anzeige = ad, Verkäufer = seller, Makler = broker, "
            "Suchauftrag = search order, Erstgespräch = first consultation.")
TRANSLATE_RULES = ("Translate from German to English. Keep numbers exactly as written (e.g. 1.234,56 € and 6,1 %), "
                   "names, place names, campaign names in quotation marks, URLs and rule references like \"KS 6\" or "
                   "\"FA 18\" unchanged. Plain, short business English. " + GLOSSARY)
TEXT_RULES = TRANSLATE_RULES + " Keep line breaks, bullet points and labels like \"Gründe:\" (as \"Reasons:\")."
JSON_RULES = (TRANSLATE_RULES + " Translate every text value of this JSON; keep the keys and the number of list items "
              "exactly the same – do not add headings or extra items. Answer ONLY with the JSON object.")


def translate_text(text: str, key: str, model: str, total: dict) -> str | None:
    if not (text or "").strip():
        return None
    try:
        out, usage = ask_ai([{"role": "system", "content": TEXT_RULES + " Answer ONLY with the translation."},
                             {"role": "user", "content": text}], key, model, 0.0, 4000)
        add_usage(total, usage)
        return out.strip() or None
    except Exception as e:  # noqa: BLE001
        log(f"  Englische Fassung nicht möglich: {str(e)[:120]}")
        return None


def translate_fields(fields: dict, key: str, model: str, total: dict) -> dict:
    """Same JSON structure, texts in English (for decision cards)."""
    try:
        out, usage = ask_ai([{"role": "system", "content": JSON_RULES},
                             {"role": "user", "content": json.dumps(fields, ensure_ascii=False)}], key, model, 0.0, 4000)
        add_usage(total, usage)
        start, end = out.find("{"), out.rfind("}")
        en = json.loads(out[start:end + 1], strict=False) if start >= 0 else {}
        # safety net: drop list items that are only a heading ("Reasons:") and keep lists as long as the German ones
        for k, v in list(en.items()):
            if isinstance(v, list) and isinstance(fields.get(k), list):
                items = [x for x in v if not (isinstance(x, str) and x.strip().endswith(":") and len(x) < 30)]
                en[k] = items[:len(fields[k])]
        return en
    except Exception as e:  # noqa: BLE001
        log(f"  Englische Fassung nicht möglich: {str(e)[:120]}")
        return {}


def save_english(db: Supabase, ticket_id: str, values: dict) -> None:
    """Writes body_en / check_note_en on the newest version of the ticket."""
    values = {k: v for k, v in values.items() if v}
    if not values:
        return
    nr = db.select("it_ticket_versions", {"ticket_id": f"eq.{ticket_id}", "select": "nr", "order": "nr.desc", "limit": "1"})
    if nr:
        http("PATCH", f"{db.url}/rest/v1/it_ticket_versions?ticket_id=eq.{ticket_id}&nr=eq.{nr[0]['nr']}",
             {**db.headers, "Prefer": "return=minimal"}, values)


def ticket_task(db: Supabase, ticket_id: str) -> int | None:
    rows = db.select("it_tickets", {"id": f"eq.{ticket_id}", "select": "team_task"})
    return rows[0]["team_task"] if rows else None


def work(db: Supabase, team: dict, tasks: dict, item: dict, key: str, model: str) -> None:
    agent, ticket_id = item["agent"], item["ticket_id"]
    if not db.rpc("ki_work_claim", {"p_ticket": ticket_id, "p_agent": agent}):
        return  # inzwischen von jemand anderem bearbeitet
    started = time.time()
    usage, outcome, error, text = {}, "fehler", None, ""
    step_de = {"ki": "schreibt", "pruefung": "prüft"}.get(item["step"], item["step"])
    step_en = {"ki": "writing", "pruefung": "checking"}.get(item["step"], item["step"])
    progress(db, agent, ticket_id, f"Übernimmt {item['ticket_key']} ({step_de})", f"Takes {item['ticket_key']} ({step_en})", item["step"])
    try:
        # Anton's ad review (task 9) has its own rounds; his other tasks (e.g. 14 "Kampagnen-Entscheidung
        # vorbereiten", started from the KPI suggestions, 0074) run the normal way below
        nr_task = ticket_task(db, ticket_id) if agent == "anton" else None
        if nr_task == ANTON_TASK:
            outcome = work_anton(db, team, tasks, item, key, model, usage)
            raise _Done()
        # a decision (task kind "entscheidung", e.g. 14): fields instead of free text → readable card (0075)
        if item["step"] == "ki" and nr_task and tasks.get(nr_task, {}).get("kind") == "entscheidung":
            outcome = work_decision(db, team, tasks, item, key, model, usage)
            raise _Done()
        ticket, role, messages = prepare(db, team, tasks, ticket_id, agent)
        text, usage = ask_ai(messages, key, model, 0.4 if role == "writer" else 0.0)
        try:
            args = report_args(role, parse_answer(text))
        except FormatError:
            # nur ins Server-Protokoll (nicht in die Datenbank): die ersten Zeilen der Antwort, zur Fehlersuche
            log(f"  Antwort der KI (Anfang): {text[:400]!r}")
            if role != "writer" or len(text) < 40:
                raise
            # Sicherheitsnetz für den Schreiber: reiner Text ist sein Entwurf. Paula prüft ihn, ein Mensch gibt frei.
            args = {"p_message": "fertig", "p_body": text}
            log("  → als Entwurf übernommen (ohne JSON-Form)")
        # English next to German (0076), translated BEFORE the report: the ticket page stops refreshing once the
        # step changes, so both languages must be there in the same moment (Caleb 08.12.2026)
        english = {}
        if args.get("p_body"):
            english = {"body_en": translate_text(args["p_body"], key, model, usage)}
        elif args.get("p_note") and role == "checker":
            english = {"check_note_en": translate_text(args["p_note"], key, model, usage)}
        db.rpc("ki_route_report", {"p_ticket": ticket_id, "p_agent": agent, **args})
        save_english(db, ticket_id, english)
        outcome = args["p_message"] + (f" ({args['p_result']})" if args.get("p_result") else "")
        log(f"  {item['ticket_key']}: {agent} meldet {outcome}")
    except _Done:
        pass
    except TruncatedError as e:
        if agent != "anton":  # Anton's runs have already added it to `usage`
            usage = e.usage
        error = str(e)
    except urllib.error.HTTPError as e:
        error = f"HTTP {e.code}: {e.read().decode('utf-8', 'replace')[:300]}"
    except Exception as e:  # ein Fehler hält die anderen Aufgaben nicht auf
        error = str(e)[:300]
    secs = int(time.time() - started)
    took = f"{secs // 60} Min. {secs % 60} s" if secs >= 60 else f"{secs} s"
    took_en = f"{secs // 60} min {secs % 60} s" if secs >= 60 else f"{secs} s"
    tokens = int(usage.get("prompt_tokens") or 0) + int(usage.get("completion_tokens") or 0)
    cost = float(usage.get("cost") or 0)
    if error:
        log(f"  FEHLER {item['ticket_key']} ({agent}): {error}")
        db.rpc("ki_work_release", {"p_ticket": ticket_id})
        progress(db, agent, ticket_id, f"Fehler nach {took}: {error[:200]} – neuer Versuch in einer Minute (höchstens 3 je Stunde)",
                 f"Error after {took_en}: {error[:200]} – new attempt in a minute (at most 3 per hour)", item["step"])
    else:
        progress(db, agent, ticket_id, f"Fertig in {took}: {outcome} · {f'{tokens:,}'.replace(',', '.')} Tokens · {eur(cost)}",
                 f"Done in {took_en}: {outcome} · {tokens:,} tokens · {eur(cost)}", item["step"])
    db.rpc("ki_run_log", {
        "p_agent": agent, "p_ticket": ticket_id, "p_step": item["step"], "p_model": model,
        "p_tokens_in": int(usage.get("prompt_tokens") or 0), "p_tokens_out": int(usage.get("completion_tokens") or 0),
        "p_cost_usd": float(usage.get("cost") or 0), "p_duration_ms": int((time.time() - started) * 1000),
        "p_outcome": outcome if not error else "fehler", "p_error": error,
    })


def why_not(db: Supabase, key: str) -> str:
    """Erklärt, warum eine Aufgabe gerade nicht dran ist (für --ticket)."""
    found = db.select("it_tickets", {"key": f"eq.{key}", "select": "id,route_step,route_writer,route_checker,route_waiting,route_claimed_at,deleted_at"})
    if not found:
        return "Ticket nicht gefunden"
    t = found[0]
    if t["deleted_at"]:
        return "Ticket ist gelöscht"
    if t["route_step"] not in ("ki", "pruefung"):
        return f"steht nicht bei „KI arbeitet“ oder „Prüfung“ (Schritt: {t['route_step'] or 'kein Weg'})"
    if t["route_waiting"]:
        return f"wartet auf einen Menschen ({t['route_waiting']})"
    agent = t["route_writer"] if t["route_step"] == "ki" else t["route_checker"]
    team = (db.select("ki_team_settings", {"id": "eq.1", "select": "enabled"}) or [{}])[0]
    if not team.get("enabled"):
        return "das ganze KI-Team ist ausgeschaltet"
    a = db.select("ki_assistant_settings", {"agent": f"eq.{agent}", "select": "enabled"})
    if not a or not a[0]["enabled"]:
        return f"{agent} ist ausgeschaltet"
    if agent not in ACTIVE:
        return f"{agent} wird von diesem Dienst noch nicht bearbeitet"
    budget = (db.rpc("ki_budget_state", {}) or [{}])[0]
    if budget.get("exceeded"):
        return "Monatsbudget erreicht"
    hour_ago = datetime.fromtimestamp(time.time() - 3600).astimezone().isoformat()
    errors = db.select("ki_runs", {"ticket_id": f"eq.{t['id']}", "outcome": "eq.fehler", "created_at": f"gt.{hour_ago}",
                                   "select": "created_at", "order": "created_at.desc", "limit": "3"})
    if len(errors) >= 3:
        until = datetime.fromisoformat(errors[-1]["created_at"]).timestamp() + 3600
        return f"ruht nach 3 Fehlern bis etwa {datetime.fromtimestamp(until):%H:%M} Uhr"
    if t["route_claimed_at"]:
        return f"wird gerade bearbeitet (seit {datetime.fromisoformat(t['route_claimed_at']).astimezone():%H:%M} Uhr)"
    return "unbekannt – bitte melden"


def main() -> int:
    parser = argparse.ArgumentParser(description="WICH-7.4 Ausführungsdienst für das KI-Team Marketing.")
    parser.add_argument("--env", required=True, help="Pfad zur .env-Datei mit den Schlüsseln")
    parser.add_argument("--probe", action="store_true", help="nur anzeigen, welche Aufgaben dran wären")
    parser.add_argument("--zeigen", metavar="TICKET", help="den Auftrag an die KI für dieses Ticket zeigen (ohne KI)")
    parser.add_argument("--ticket", metavar="TICKET", help="nur dieses Ticket bearbeiten (z. B. AUF-5)")
    parser.add_argument("--anton-woche", action="store_true", help="start Anton's weekly ad review (cron, Mondays)")
    args = parser.parse_args()

    env = read_env(args.env)
    url, secret = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    key, model = env.get("OPENROUTER_API_KEY"), env.get("OPENROUTER_MODEL") or DEFAULT_MODEL
    if not url or not secret:
        log("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    db = Supabase(url, secret)
    team, tasks = load_catalog()

    if args.anton_woche:
        try:
            res = db.rpc("anton_anzeigen_start", {"p_umfang": "laufend"})
        except urllib.error.HTTPError as e:
            log(f"Anton Wochenlauf nicht gestartet: {e.read().decode('utf-8', 'replace')[:300]}")
            return 1
        log(f"Anton Wochenlauf: {res['key']} {'(war schon offen)' if res.get('schon_offen') else 'angelegt'}")
        if res.get("fehler"):
            log(f"Anton Wochenlauf: alte Bewertung {res['key']} nicht abgeschlossen: {res['fehler'][:300]}")
        return 0

    if args.zeigen:
        found = db.select("it_tickets", {"key": f"eq.{args.zeigen}", "select": "id,route_step,route_writer,route_checker"})
        if not found or found[0]["route_step"] not in ("ki", "pruefung"):
            log(f"{args.zeigen}: steht nicht bei „KI arbeitet“ oder „Prüfung“")
            return 1
        t = found[0]
        agent = t["route_writer"] if t["route_step"] == "ki" else t["route_checker"]
        if agent == "anton":
            ctx = prepare_anton(db, team, tasks, t["id"])
            for group, batch in anton_rounds(ctx):
                print(anton.show(anton_messages(db, ctx, group, batch)[0]))
            return 0
        _, role, messages = prepare(db, team, tasks, t["id"], agent)
        for m in messages:
            print(f"===== {m['role']} ({len(m['content'])} Zeichen) =====\n{m['content']}\n")
        return 0

    todo = [x for x in (db.rpc("ki_work_todo", {"p_limit": 20 if args.ticket else 5}) or []) if x["agent"] in ACTIVE]
    if args.ticket:
        todo = [x for x in todo if x["ticket_key"] == args.ticket]
        if not todo:
            log(f"{args.ticket}: wird nicht bearbeitet – {why_not(db, args.ticket)}")
            return 0
    if not todo:
        return 0  # nichts zu tun (oder alles ausgeschaltet / Budget erreicht) – kein Eintrag, damit das Protokoll klein bleibt
    if args.probe:
        for x in todo:
            log(f"wäre dran: {x['ticket_key']} – {x['agent']} ({x['step']})")
        return 0
    if not key:
        log("Übersprungen: OPENROUTER_API_KEY fehlt")
        return 0
    log(f"{len(todo)} Aufgabe(n)")
    for item in todo:
        work(db, team, tasks, item, key, model)
    return 0


if __name__ == "__main__":
    sys.exit(main())
