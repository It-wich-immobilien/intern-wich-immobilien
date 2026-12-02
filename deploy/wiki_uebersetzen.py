#!/usr/bin/env python3
"""
Wiki auf Englisch – übersetzt Wiki-Seiten automatisch und speichert sie (Migration 0051).

Läuft auf dem Server alle 15 Minuten (crontab von "wich"):
    */15 * * * * /usr/bin/python3 /opt/wich-intern/current/deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env >> /opt/wich-intern/shared/wiki-uebersetzen.log 2>&1

Was es tut:
  1. fragt Supabase, welche Seiten neu oder geändert sind (wiki_translation_todo) – nie vertrauliche Bereiche,
     nur veröffentlichte Seiten;
  2. lässt jede Seite von der KI übersetzen (OpenRouter, nur EU-Weg, Anbieter ohne Speicherung);
  3. speichert die Übersetzung (wiki_translation_save). Hat sich die deutsche Seite inzwischen geändert,
     lehnt Supabase ab, und die Seite kommt beim nächsten Lauf wieder dran.

Verbindlich ist immer die deutsche Fassung. Tickets und Kommentare werden nicht übersetzt.

Nur Python-Standardbibliothek – auf dem Server muss nichts installiert werden.
Schlüssel kommen aus der .env-Datei (nie im Code, nie im Git):
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, OPENROUTER_API_KEY, OPENROUTER_MODEL (optional)

Von Hand:
  python3 deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env --probe   # nur anzeigen, was dran wäre
  python3 deploy/wiki_uebersetzen.py --env /opt/wich-intern/shared/.env --limit 5 # höchstens 5 Seiten
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime

OPENROUTER_URL = "https://eu.openrouter.ai/api/v1/chat/completions"  # nur EU, wie die App
DEFAULT_MODEL = "anthropic/claude-haiku-5.5"
USER_AGENT = "WichIntern-Wiki-Uebersetzung/1.0 (+https://intern.wich-immobilien.de)"
CHUNK_CHARS = 6000  # lange Seiten in Stücken übersetzen (an Absätzen getrennt)

PROMPT = """You translate pages of the internal wiki of Wich Immobilien GmbH (a German real estate company) from German into English.

Rules:
- Translate faithfully. Do not add, shorten, explain or summarise anything.
- Keep the Markdown exactly: headings, lists, tables, bold, links, images, code blocks. Only translate the visible text.
- Never change URLs, file paths, code, commands, ticket numbers (e.g. WICH-7, IT-1, AUF-5), e-mail addresses or numbers.
- Keep names of people, products and the company unchanged (e.g. Wich Intern, onOffice, Niclas, Felix (KI)).
- Keep German menu and button names of the app in German, followed by the English meaning in brackets the first time,
  e.g. „Aufgaben & Tickets“ (Tasks & tickets).
- Answer with the translation only."""


def log(msg: str) -> None:
    """Eine Zeile ins Protokoll, mit Uhrzeit."""
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}", flush=True)


def read_env(path: str) -> dict:
    """Liest KEY=VALUE-Zeilen aus der .env-Datei (Kommentare und leere Zeilen werden übersprungen)."""
    env = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def post_json(url: str, headers: dict, body: dict, timeout: int = 120):
    """Schickt JSON per POST und gibt die JSON-Antwort zurück (wie fetch(...).json() in der App)."""
    req = urllib.request.Request(
        url,
        data=json.dumps(body).encode("utf-8"),
        # Eigener User-Agent: Cloudflare (vor OpenRouter) sperrt den Standard "Python-urllib" mit Fehler 1010
        headers={"Content-Type": "application/json", "User-Agent": USER_AGENT, **headers},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as res:
        return json.loads(res.read().decode("utf-8") or "null")


class Supabase:
    """Ruft Funktionen in der Datenbank auf (POST /rest/v1/rpc/<name>) – mit dem geheimen Schlüssel."""

    def __init__(self, url: str, secret_key: str):
        self.base = url.rstrip("/") + "/rest/v1/rpc/"
        self.headers = {"apikey": secret_key}

    def rpc(self, name: str, args: dict):
        return post_json(self.base + name, self.headers, args)


def split_chunks(text: str, size: int = CHUNK_CHARS) -> list[str]:
    """Teilt langen Markdown an Leerzeilen in Stücke von höchstens etwa `size` Zeichen."""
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


def translate(text: str, key: str, model: str) -> tuple[str, int]:
    """Übersetzt einen Text. Gibt (Übersetzung, verbrauchte Tokens) zurück."""
    if not text.strip():
        return text, 0
    data = post_json(
        OPENROUTER_URL,
        {"Authorization": f"Bearer {key}", "HTTP-Referer": "https://intern.wich-immobilien.de", "X-Title": "Wich Intern Wiki-Uebersetzung"},
        {
            "model": model,
            "max_tokens": 8000,
            "temperature": 0,
            "messages": [{"role": "system", "content": PROMPT}, {"role": "user", "content": text}],
        },
        timeout=180,
    )
    answer = data["choices"][0]["message"]["content"].strip()
    tokens = int((data.get("usage") or {}).get("total_tokens") or 0)
    return answer, tokens


def translate_page(page: dict, key: str, model: str) -> tuple[str, str, int]:
    """Übersetzt Titel und Text einer Seite. Gibt (Titel, Text, Tokens) zurück."""
    title, tokens = translate(page["title"], key, model)
    parts = []
    for chunk in split_chunks(page["content_md"] or ""):
        out, n = translate(chunk, key, model)
        parts.append(out)
        tokens += n
    return title.splitlines()[0].lstrip("# ").strip() or page["title"], "\n\n".join(parts), tokens


def main() -> int:
    parser = argparse.ArgumentParser(description="Wiki-Seiten automatisch ins Englische übersetzen (0051).")
    parser.add_argument("--env", required=True, help="Pfad zur .env-Datei mit den Schlüsseln")
    parser.add_argument("--limit", type=int, default=20, help="höchstens so viele Seiten pro Lauf (Standard 20)")
    parser.add_argument("--probe", action="store_true", help="nur anzeigen, was übersetzt würde")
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

    db = Supabase(url, secret)
    todo = db.rpc("wiki_translation_todo", {"p_lang": "en", "p_limit": args.limit}) or []
    if not todo:
        return 0  # nichts zu tun – kein Eintrag im Protokoll, damit es klein bleibt
    log(f"{len(todo)} Seite(n) zu übersetzen")
    if args.probe:
        for page in todo:
            log(f"  würde übersetzen: /wiki/{page['path']} ({len(page['content_md'] or '')} Zeichen)")
        return 0

    done, total_tokens = 0, 0
    for page in todo:
        try:
            title, content, tokens = translate_page(page, key, model)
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
        except Exception as e:  # eine kaputte Seite hält die anderen nicht auf
            log(f"  FEHLER /wiki/{page['path']}: {e}")
        time.sleep(1)  # dem KI-Anbieter etwas Luft lassen
    log(f"fertig: {done} von {len(todo)} gespeichert, {total_tokens} Tokens")
    return 0


if __name__ == "__main__":
    sys.exit(main())
