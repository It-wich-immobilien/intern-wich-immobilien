#!/usr/bin/env python3
"""
Wiki in English – translates wiki pages automatically and stores them (migration 0051).

Runs on the server every 15 minutes (crontab of user "wich"):
    */15 * * * * /usr/bin/python3 /opt/wich-intern/current/deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env >> /opt/wich-intern/shared/wiki-uebersetzen.log 2>&1

What it does:
  1. asks Supabase which pages are new or changed (wiki_translation_todo) – never confidential areas,
     only published pages;
  2. has the AI translate each page (OpenRouter, EU route only, providers without storage);
  3. stores the translation (wiki_translation_save). If the German page changed in the meantime,
     Supabase refuses and the page is picked up again on the next run.

The German version is always the binding one. Tickets and comments are not translated.

Since 03.12.2026 (Caleb: page names in links stayed German):
  - link texts, headings, table headers and template text are translated too;
  - the AI gets a glossary of the English page titles, so a link to a page reads exactly like the menu;
  - --alle redoes every English page once (needed after a change to the prompt);
  - a lock file stops two runs (cron + manual) from working at the same time.

Python standard library only – nothing to install on the server.
Keys come from the .env file (never in code, never in Git):
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY, OPENROUTER_MODEL (optional)

By hand:
  python3 deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env --probe              # only show what is due
  python3 deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env --limit 5            # at most 5 pages
  python3 deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env --alle --limit 500   # redo all pages
"""
from __future__ import annotations

import argparse
import fcntl
import hashlib
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime

OPENROUTER_URL = "https://eu.openrouter.ai/api/v1/chat/completions"  # EU only, like the app
DEFAULT_MODEL = "anthropic/claude-haiku-5.5"
USER_AGENT = "WichIntern-Wiki-Uebersetzung/1.1 (+https://intern.wich-immobilien.de)"
CHUNK_CHARS = 6000  # long pages are translated in pieces (split at paragraphs)
STALE = "neu-uebersetzen"  # source_hash marker set by --alle: never matches a real md5, so every page is due again

PROMPT = """You translate pages of the internal wiki of Wich Immobilien GmbH (a German real estate company) from German into English.

Rules:
- Translate faithfully. Do not add, shorten, explain or summarise anything.
- Translate ALL visible German text: headings, paragraphs, list items, table headers and table cells,
  quotes, image alt texts, and the visible text of links.
- Keep the Markdown structure exactly: heading levels, lists, tables, bold, italics, links, images, code blocks.
- Links: translate only the text in square brackets, never the target in round brackets.
  Example: [Entwicklung](/wiki/business-development/entwicklung) -> [Development](/wiki/business-development/entwicklung)
- When a link text or a mention is the name of a wiki page from the glossary below, use exactly the English name
  from the glossary.
- Template pages: translate the headings, table headers and example rows too. Keep placeholders such as "..." as they are.
- Never change URLs, file paths, code, commands, ticket numbers (e.g. WICH-7, IT-1, AUF-5), e-mail addresses or numbers.
- Keep names of people, products and the company unchanged (e.g. Wich Intern, onOffice, Niclas, Felix (KI)).
- Keep German menu and button names of the app in German, followed by the English meaning in brackets the first time,
  e.g. „Aufgaben & Tickets“ (Tasks & tickets). Wiki page names are NOT menu names: translate them (glossary).
- Answer with the translation only."""


def log(msg: str) -> None:
    """One line in the log, with time."""
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def read_env(path: str) -> dict:
    """Reads KEY=VALUE lines from the .env file (comments and empty lines are skipped)."""
    env = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def http_json(url: str, headers: dict, body: dict | None = None, method: str = "POST", timeout: int = 120):
    """Sends a request with a JSON body and returns the JSON answer (like fetch(...).json() in the app)."""
    req = urllib.request.Request(
        url,
        data=None if body is None else json.dumps(body).encode("utf-8"),
        # Own User-Agent: Cloudflare (in front of OpenRouter) blocks the default "Python-urllib" with error 1010
        headers={"Content-Type": "application/json", "User-Agent": USER_AGENT, **headers},
        method=method,
    )
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.loads(res.read().decode("utf-8") or "null")


class Supabase:
    """Talks to the database through PostgREST, with the secret key (service_role, bypasses row security)."""

    def __init__(self, url: str, secret_key: str):
        self.rest = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": secret_key}

    def rpc(self, name: str, args: dict):
        """Calls a database function: POST /rest/v1/rpc/<name>."""
        return http_json(self.rest + "rpc/" + name, self.headers, args)

    def select(self, query: str):
        """Reads rows: GET /rest/v1/<query>."""
        return http_json(self.rest + query, self.headers, method="GET")

    def update(self, query: str, values: dict):
        """Changes rows: PATCH /rest/v1/<query>."""
        return http_json(self.rest + query, {**self.headers, "Prefer": "return=minimal"}, values, method="PATCH")


def glossary(db: Supabase) -> str:
    """German page title -> English page title, for all pages that already have a translation.
    Only translated pages appear here, so confidential pages (never translated) are never in it."""
    rows = db.select("page_translations?select=title,pages(title)&lang=eq.en") or []
    pairs = sorted({(r["pages"]["title"], r["title"]) for r in rows if r.get("pages") and r["pages"]["title"] != r["title"]})
    if not pairs:
        return ""
    return "\n\nGlossary of wiki page names (German -> English):\n" + "\n".join(f"- {de} -> {en}" for de, en in pairs)


def split_chunks(text: str, size: int = CHUNK_CHARS) -> list[str]:
    """Splits long Markdown at empty lines into pieces of at most about `size` characters."""
    if len(text) <= size:
        return [text]
    chunks, current = [], ""
    for part in text.split("\n\n"):
        if current and len(current) + len(part) + 2 > size:
            chunks.append(current)
            current = part
        else:
            current = f"{current}\n\n{part}" if current else part
    if current:
        chunks.append(current)
    return chunks


def translate(text: str, key: str, model: str, system: str) -> tuple[str, int]:
    """Translates one text. Returns (translation, tokens used)."""
    if not text.strip():
        return text, 0
    data = http_json(
        OPENROUTER_URL,
        {"Authorization": f"Bearer {key}", "HTTP-Referer": "https://intern.wich-immobilien.de", "X-Title": "Wich Intern Wiki-Uebersetzung"},
        {
            "model": model,
            "max_tokens": 8000,
            "temperature": 0,
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": text}],
        },
        timeout=180,
    )
    answer = data["choices"][0]["message"]["content"].strip()
    tokens = int((data.get("usage") or {}).get("total_tokens") or 0)
    return answer, tokens


def translate_page(page: dict, key: str, model: str, system: str) -> tuple[str, str, int]:
    """Translates title and text of one page. Returns (title, text, tokens)."""
    title, tokens = translate(page["title"], key, model, system)
    parts = []
    for chunk in split_chunks(page["content_md"] or ""):
        out, n = translate(chunk, key, model, system)
        parts.append(out)
        tokens += n
    return title.splitlines()[0].lstrip("# ").strip() or page["title"], "\n\n".join(parts), tokens


def take_lock(env_path: str):
    """Only one run per environment at a time (cron every 15 minutes + a manual --alle run).
    Returns the open lock file (keep it open until the end) or None if another run is busy."""
    name = hashlib.md5(env_path.encode()).hexdigest()[:8]
    f = open(f"/tmp/wiki-uebersetzen-{name}.lock", "w")
    try:
        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        return f
    except BlockingIOError:
        f.close()
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Translate wiki pages to English automatically (0051).")
    parser.add_argument("--env", required=True, help="path to the .env file with the keys")
    parser.add_argument("--limit", type=int, default=20, help="at most this many pages per run (default 20)")
    parser.add_argument("--probe", action="store_true", help="only show what would be translated")
    parser.add_argument("--alle", action="store_true", help="redo all English pages once (e.g. after a prompt change)")
    args = parser.parse_args()

    env = read_env(args.env)
    url, secret = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    key, model = env.get("OPENROUTER_API_KEY"), env.get("OPENROUTER_MODEL") or DEFAULT_MODEL
    if not url or not secret:
        log("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    if not key and not args.probe:
        log("Übersprungen: OPENROUTER_API_KEY fehlt (ohne KI keine Übersetzung)")
        return 0

    lock = take_lock(args.env)
    if lock is None:
        if args.alle or args.probe:
            log("Läuft schon – bitte in ein paar Minuten noch einmal.")
        return 0  # cron: silently skip, the running job does the work

    db = Supabase(url, secret)
    system = PROMPT + glossary(db)  # glossary is read before --alle, so it still has all English titles
    if args.alle and not args.probe:
        # mark every English page as outdated; until it is redone, the old English stays readable in menus,
        # the page itself shows German with the note "is being translated"
        db.update("page_translations?lang=eq.en", {"source_hash": STALE})
        log("--alle: alle englischen Seiten werden neu übersetzt")

    todo = db.rpc("wiki_translation_todo", {"p_lang": "en", "p_limit": args.limit}) or []
    if not todo:
        return 0  # nothing to do – no log line, so the log stays small
    log(f"{len(todo)} Seite(n) zu übersetzen")
    if args.probe:
        for page in todo:
            log(f"  würde übersetzen: /wiki/{page['path']} ({len(page['content_md'] or '')} Zeichen)")
        return 0

    done, total_tokens = 0, 0
    for page in todo:
        try:
            title, content, tokens = translate_page(page, key, model, system)
            saved = db.rpc(
                "wiki_translation_save",
                {
                    "p_page": page["page_id"],
                    "p_lang": "en",
                    "p_title": title,
                    "p_content": content,
                    "p_source_hash": page["source_hash"],
                    "p_model": model,
                },
            )
            total_tokens += tokens
            if saved:
                done += 1
                log(f"  übersetzt: /wiki/{page['path']} ({tokens} Tokens)")
            else:
                log(f"  inzwischen geändert, nächstes Mal: /wiki/{page['path']}")
        except urllib.error.HTTPError as e:
            log(f"  FEHLER /wiki/{page['path']}: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}")
        except Exception as e:  # one broken page does not stop the others
            log(f"  FEHLER /wiki/{page['path']}: {e}")
        time.sleep(1)  # give the AI provider a little air
    log(f"fertig: {done} von {len(todo)} gespeichert, {total_tokens} Tokens")
    return 0


if __name__ == "__main__":
    sys.exit(main())
