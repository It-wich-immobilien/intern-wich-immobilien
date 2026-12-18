#!/usr/bin/env python3
"""WICH-18 step 1: look at the Akquise read interface WITHOUT reading any customer data.

Calls only GET <AKQUISE_API_URL> (the "map": tables, columns, row counts) and prints
table names, column names/types and row counts. It never fetches table rows or documents,
and it never prints values it does not recognise as structure (only their type), so the
output is safe to paste into the chat.

Usage (server, user wich):
    python3 akquise_probe.py --env /opt/wich-intern-dev/shared/.env

Needs in .env: AKQUISE_API_URL (…/api/intern/v1) and AKQUISE_API_KEY (from NordPass).
Python standard library only.
"""
import argparse
import gzip
import json
import sys
import urllib.error
import urllib.request

USER_AGENT = "WichIntern-Akquise-Umzug/1.0 (+https://intern.wich-immobilien.de)"

# keys we print as they are: names, types and counts (structure, never customer data)
SAFE_TEXT = {"name", "tabelle", "table", "spalte", "column", "typ", "type", "datentyp", "notnull", "pk", "primary_key", "nullable", "version"}
SAFE_COUNT = {"zeilen", "rows", "count", "anzahl", "zeilenzahl", "row_count"}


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


def get(url: str, key: str) -> object:
    req = urllib.request.Request(url, headers={
        "Authorization": f"Bearer {key}",
        "Accept": "application/json",
        "Accept-Encoding": "gzip",
        "User-Agent": USER_AGENT,
    })
    with urllib.request.urlopen(req, timeout=60) as r:
        raw = r.read()
        if r.headers.get("Content-Encoding") == "gzip":
            raw = gzip.decompress(raw)
    return json.loads(raw.decode("utf-8"))


def show(value: object, indent: int = 0, key: str = "") -> None:
    """Prints the structure. Lists of tables/columns are walked; any other value is shown only as its type."""
    pad = "  " * indent
    k = key.lower()
    if isinstance(value, dict):
        print(f"{pad}{key}:" if key else f"{pad}-")
        for kk, vv in value.items():
            show(vv, indent + 1, str(kk))
    elif isinstance(value, list):
        print(f"{pad}{key}: [{len(value)}]")
        for item in value[:400]:
            if isinstance(item, str) and k in {"spalten", "columns", "tabellen", "tables"}:
                print(f"{pad}  - {item}")
            else:
                show(item, indent + 1)
    elif isinstance(value, bool) or value is None:
        print(f"{pad}{key}: {value}")
    elif isinstance(value, (int, float)) and (k in SAFE_COUNT or k in SAFE_TEXT):
        print(f"{pad}{key}: {value}")
    elif isinstance(value, str) and k in SAFE_TEXT and len(value) <= 80:
        print(f"{pad}{key}: {value}")
    else:
        print(f"{pad}{key}: <{type(value).__name__}>")


def main() -> int:
    ap = argparse.ArgumentParser(description="Show the structure of the Akquise read interface (no customer data).")
    ap.add_argument("--env", required=True, help="path to the .env with AKQUISE_API_URL and AKQUISE_API_KEY")
    args = ap.parse_args()
    env = read_env(args.env)
    url, key = env.get("AKQUISE_API_URL", "").rstrip("/"), env.get("AKQUISE_API_KEY", "")
    if not url or not key:
        print("AKQUISE_API_URL or AKQUISE_API_KEY missing in .env", file=sys.stderr)
        return 1
    try:
        data = get(url, key)
    except urllib.error.HTTPError as e:
        print(f"HTTP {e.code} {e.reason} – 401/403 = key wrong or not active", file=sys.stderr)
        return 2
    except urllib.error.URLError as e:
        print(f"no connection: {e.reason}", file=sys.stderr)
        return 2
    show(data)
    return 0


if __name__ == "__main__":
    sys.exit(main())
