#!/usr/bin/env python3
"""
WICH-18 Akquise move, part 1 (Caleb 09.12.2026, migration 0084): copy the Akquise tables WITHOUT customer data.

Reads through Niclas's read interface (GET only, one key) and saves every row in the table akquise_kopie:
  ad_tage, kampagne_quelle, werbung_woche, werbung_hand, marketing_weeks, kennzahl_verlauf, ziele,
  bewertungen, google_bewertungen, markt_kauffaelle
Only the tables in TABELLEN can be copied; the database refuses any other table name as well (check constraint).
People, properties, calls, documents, sales and the change log are NOT copied here – they hold customer data
(part 2 decides where they go).

Full refresh per table: fetch all pages, save them, then remove rows the Akquise app no longer has. If a table
suddenly returns far fewer rows than last time, nothing is removed and the run is marked as an error (protects the
copy if the interface has a hiccup). The last run per table lands in akquise_kopie_laeufe (shown on /admin/akquise).

Every 30 minutes (crontab of user "wich", dev):
  7,37 * * * * flock -n /tmp/akquise-kopie-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/akquise_kopie.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/akquise-kopie.log 2>&1

By hand:
  ... akquise_kopie.py --env <.env> --probe        # first page of ad_tage: only field names and types, saves nothing
  ... akquise_kopie.py --env <.env>                # copy now
  ... akquise_kopie.py --env <.env> --nur ziele    # copy one table

Keys from the .env (never in code, Git or the chat): AKQUISE_API_URL, AKQUISE_API_KEY (read interface),
NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (where to save). Python standard library only.
"""
from __future__ import annotations

import argparse
import gzip
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

USER_AGENT = "WichIntern-Akquise-Umzug/1.0 (+https://intern.wich-immobilien.de)"
PAGE = 2000  # the interface allows at most 2000 rows per page

# table → the columns that identify a row (its key). Nothing else can be copied.
TABELLEN: dict[str, tuple[str, ...]] = {
    "ad_tage": ("tag", "kanal", "kampagne_id"),
    "kampagne_quelle": ("kanal", "kampagne_id"),
    "werbung_woche": ("jahr", "kw", "kanal", "kampagne_id"),
    "werbung_hand": ("monat", "kanal", "kampagne_id"),
    "marketing_weeks": ("id",),
    "kennzahl_verlauf": ("tag", "kennzahl"),
    "ziele": ("nutzer_id", "kennzahl"),
    "bewertungen": ("id",),
    "google_bewertungen": ("tag",),
    "markt_kauffaelle": ("landkreis", "jahr"),
}


def log(msg: str) -> None:
    print(f"{datetime.now().strftime('%Y-%m-%d %H:%M:%S')} {msg}", flush=True)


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


class Akquise:
    """Niclas's read interface: GET only."""

    def __init__(self, url: str, key: str):
        self.url = url.rstrip("/")
        self.headers = {"Authorization": f"Bearer {key}", "Accept": "application/json", "Accept-Encoding": "gzip",
                        "User-Agent": USER_AGENT}

    def get(self, path: str, tries: int = 3) -> object:
        for n in range(tries):
            req = urllib.request.Request(self.url + path, headers=self.headers)
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    raw = r.read()
                    if r.headers.get("Content-Encoding") == "gzip":
                        raw = gzip.decompress(raw)
                return json.loads(raw.decode("utf-8"))
            except urllib.error.HTTPError as e:
                if e.code in (401, 403):
                    raise SystemExit(f"FEHLER Akquise: HTTP {e.code} – Schlüssel falsch oder nicht aktiv")
                if n == tries - 1 or e.code < 500:
                    raise SystemExit(f"FEHLER Akquise ({path.split('?')[0]}): HTTP {e.code}")
            except urllib.error.URLError as e:
                if n == tries - 1:
                    raise SystemExit(f"FEHLER Akquise: keine Verbindung ({e.reason})")
            time.sleep(5 * (n + 1))
        raise SystemExit("FEHLER Akquise: keine Antwort")

    def counts(self) -> dict[str, int]:
        """Row count per table from the overview (GET /api/intern/v1)."""
        data = self.get("")
        out = {}
        for t in (data.get("tabellen") or []) if isinstance(data, dict) else []:
            if isinstance(t, dict) and t.get("name"):
                out[str(t["name"])] = int(t.get("zeilen") or 0)
        return out

    def rows(self, table: str) -> list[dict]:
        """All rows of one table, page by page (nach=naechsteNach until it is null)."""
        out: list[dict] = []
        nach: object = 0
        for _ in range(10_000):
            page = self.get(f"/tabellen/{urllib.parse.quote(table)}?nach={urllib.parse.quote(str(nach))}&limit={PAGE}")
            if not isinstance(page, dict):
                raise SystemExit(f"FEHLER Akquise: unerwartete Antwort für {table}")
            batch = page.get("zeilen", page.get("rows"))
            if not isinstance(batch, list):
                raise SystemExit(f"FEHLER Akquise: keine Zeilen in der Antwort für {table} (Felder: {', '.join(page.keys())})")
            out += [r for r in batch if isinstance(r, dict)]
            nach = page.get("naechsteNach")
            if nach is None or not batch:
                return out
        raise SystemExit(f"FEHLER Akquise: zu viele Seiten für {table}")


class Supabase:
    """Writes to the database through PostgREST with the secret key (service_role)."""

    def __init__(self, url: str, secret_key: str):
        self.rest = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": secret_key, "Content-Type": "application/json", "User-Agent": USER_AGENT,
                        "Prefer": "resolution=merge-duplicates,return=minimal"}

    def _send(self, method: str, path: str, data: bytes | None = None, extra: dict | None = None) -> bytes:
        req = urllib.request.Request(self.rest + path, data=data, method=method, headers={**self.headers, **(extra or {})})
        try:
            with urllib.request.urlopen(req, timeout=120) as res:
                return res.read()
        except urllib.error.HTTPError as e:
            raise SystemExit(f"FEHLER Datenbank ({method} {path.split('?')[0]}): HTTP {e.code} "
                             f"{e.read().decode('utf-8', 'replace')[:300]}")

    def upsert(self, table: str, conflict: str, rows: list[dict]) -> None:
        for i in range(0, len(rows), 500):
            self._send("POST", f"{table}?on_conflict={conflict}", json.dumps(rows[i:i + 500]).encode("utf-8"))

    def count_rows(self, table: str, flt: str) -> int:
        req = urllib.request.Request(self.rest + f"{table}?select=tabelle&{flt}", method="GET",
                                     headers={**self.headers, "Prefer": "count=exact", "Range": "0-0"})
        with urllib.request.urlopen(req, timeout=60) as res:
            total = res.headers.get("Content-Range", "*/0").split("/")[-1]
        return int(total) if total.isdigit() else 0

    def delete(self, table: str, flt: str) -> None:
        self._send("DELETE", f"{table}?{flt}")


def key_of(row: dict, cols: tuple[str, ...]) -> str | None:
    if any(row.get(c) is None for c in cols):
        return None
    return "|".join(str(row[c]) for c in cols)


def copy_table(ak: Akquise, db: Supabase, table: str, quelle: int | None) -> tuple[int, str | None]:
    cols = TABELLEN[table]
    run = datetime.now(timezone.utc).isoformat()
    rows = ak.rows(table)
    by_key: dict[str, dict] = {}
    for r in rows:
        k = key_of(r, cols)
        if k is None:
            # no key: fall back to the whole row (stable as long as the row does not change)
            k = "#" + json.dumps(r, sort_keys=True, ensure_ascii=False)[:500]
        by_key[k] = r  # duplicates: the last one wins
    payload = [{"tabelle": table, "schluessel": k, "daten": r, "geholt_at": run} for k, r in by_key.items()]
    before = db.count_rows("akquise_kopie", f"tabelle=eq.{table}")
    db.upsert("akquise_kopie", "tabelle,schluessel", payload)

    fehler = None
    if before > 20 and len(payload) < before * 0.5:
        # far fewer rows than last time: keep the old ones, report instead of deleting
        fehler = f"nur {len(payload)} statt {before} Zeilen – nichts gelöscht"
    else:
        db.delete("akquise_kopie", f"tabelle=eq.{table}&geholt_at=lt.{urllib.parse.quote(run)}")
    if quelle is not None and len(rows) != quelle and fehler is None:
        fehler = f"Akquise meldet {quelle} Zeilen, geholt {len(rows)}"
    if len(by_key) != len(rows) and fehler is None:
        fehler = f"{len(rows) - len(by_key)} doppelte Schlüssel zusammengefasst"
    db.upsert("akquise_kopie_laeufe", "tabelle", [{"tabelle": table, "zeilen": len(payload), "quelle": quelle, "gelaufen_at": run, "fehler": fehler}])
    return len(payload), fehler


def main() -> int:
    ap = argparse.ArgumentParser(description="Copy the Akquise tables without customer data into Wich Intern (WICH-18, part 1).")
    ap.add_argument("--env", required=True, help=".env with AKQUISE_API_URL, AKQUISE_API_KEY, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY")
    ap.add_argument("--probe", action="store_true", help="show the field names of the first page of ad_tage, save nothing")
    ap.add_argument("--nur", choices=sorted(TABELLEN), help="copy only this table")
    args = ap.parse_args()
    env = read_env(args.env)
    if not env.get("AKQUISE_API_URL") or not env.get("AKQUISE_API_KEY"):
        log("FEHLER: AKQUISE_API_URL oder AKQUISE_API_KEY fehlt in der .env")
        return 1
    ak = Akquise(env["AKQUISE_API_URL"], env["AKQUISE_API_KEY"])

    if args.probe:
        page = ak.get(f"/tabellen/ad_tage?nach=0&limit=3")
        print("Felder der Antwort:", ", ".join(page.keys()) if isinstance(page, dict) else type(page).__name__)
        batch = page.get("zeilen", page.get("rows")) if isinstance(page, dict) else None
        if isinstance(batch, list) and batch:
            print("Spalten einer Zeile:", ", ".join(f"{k} <{type(v).__name__}>" for k, v in batch[0].items()))
        print("naechsteNach:", type(page.get("naechsteNach")).__name__ if isinstance(page, dict) else "–")
        return 0

    url, key = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    if not url or not key:
        log("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    db = Supabase(url, key)
    counts = ak.counts()
    tabellen = [args.nur] if args.nur else list(TABELLEN)
    errors = 0
    for t in tabellen:
        n, fehler = copy_table(ak, db, t, counts.get(t))
        log(f"{t}: {n} Zeilen" + (f" – HINWEIS: {fehler}" if fehler else ""))
        errors += 1 if fehler and fehler.startswith("nur ") else 0
    log(f"fertig: {len(tabellen)} Tabellen")
    return 2 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
