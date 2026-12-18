#!/usr/bin/env python3
"""
Morning check (Caleb 09.12.2026, migration 0085): did the automatic jobs run?

Calls the database function morgen_check_melden(). It checks Meta, VibeTrack, the onOffice mandates, the Akquise copy,
the AI service and Anton's Monday review, and sends ONE notification to every admin who switched on
"notify me in the morning" on /admin/morgen-check – only if something is yellow or red. On a normal day: nothing.

Every morning at 06:50 (crontab of user "wich", dev):
  50 6 * * * /usr/bin/python3 /opt/wich-intern-dev/current/deploy/morgen_check.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/morgen-check.log 2>&1

Keys from the .env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY. Python standard library only.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.request
from datetime import datetime

USER_AGENT = "WichIntern-Morgen-Check/1.0 (+https://intern.wich-immobilien.de)"


def read_env(path: str) -> dict:
    env = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'")
    return env


def main() -> int:
    ap = argparse.ArgumentParser(description="Morning check: notify subscribed admins if an automatic job did not run.")
    ap.add_argument("--env", required=True, help=".env with NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY")
    args = ap.parse_args()
    env = read_env(args.env)
    url, key = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    stamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if not url or not key:
        print(f"{stamp} FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env", flush=True)
        return 1
    req = urllib.request.Request(url.rstrip("/") + "/rest/v1/rpc/morgen_check_melden", data=b"{}", method="POST",
                                 headers={"apikey": key, "Content-Type": "application/json", "User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            n = json.loads(res.read() or b"0")
    except urllib.error.HTTPError as e:
        print(f"{stamp} FEHLER Datenbank: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}", flush=True)
        return 1
    print(f"{stamp} " + ("alles grün – keine Benachrichtigung" if not n else f"{n} Ablauf/Abläufe gelb oder rot – Benachrichtigung verschickt"), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
