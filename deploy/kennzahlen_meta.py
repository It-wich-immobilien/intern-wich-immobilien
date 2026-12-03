#!/usr/bin/env python3
"""
Meta Ads figures for Anton (KI) – WICH-7.5, step 1: connection test.

Read only: the token has only the "ads_read" permission, so this script cannot change ads, budgets or anything else.
It prints TOTALS only (spend, impressions, clicks, leads per action type) – no names, no personal data.
Later steps of WICH-7.5 build on this: daily fetch into the database, KPI page, Anton's analysis.

Keys come from the .env file (never in code, never in Git, never in the chat):
  META_ACCESS_TOKEN    system user token (Business Manager, "Wich Intern Anton", ads_read)
  META_AD_ACCOUNT_ID   e.g. act_123456789
  META_API_VERSION     optional, default below

Run on the server:
  python3 deploy/kennzahlen_meta.py --env /opt/wich-intern-dev/shared/.env --probe
  python3 deploy/kennzahlen_meta.py --env /opt/wich-intern-dev/shared/.env --probe --days 90

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

DEFAULT_API_VERSION = "v26.0"
USER_AGENT = "WichIntern-Kennzahlen/0.1 (+https://intern.wich-immobilien.de)"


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


class Meta:
    """Minimal Graph API client: GET requests with the token in the Authorization header (not in the URL,
    so it never lands in a log line)."""

    def __init__(self, token: str, version: str):
        self.base = f"https://graph.facebook.com/{version}/"
        self.token = token

    def get(self, path: str, params: dict | None = None) -> dict:
        url = self.base + path + ("?" + urllib.parse.urlencode(params) if params else "")
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {self.token}", "User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                return json.loads(res.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            # Meta explains errors in the body (e.g. expired token, missing permission) – show that, not the token
            body = e.read().decode("utf-8", "replace")
            try:
                err = json.loads(body).get("error", {})
                raise SystemExit(f"FEHLER von Meta (HTTP {e.code}): {err.get('message')} [Code {err.get('code')}]")
            except json.JSONDecodeError:
                raise SystemExit(f"FEHLER von Meta (HTTP {e.code}): {body[:300]}")


def probe(meta: Meta, account: str, days: int) -> None:
    # 1. Which ad account does the token see? (name, currency, status – no personal data)
    acc = meta.get(account, {"fields": "name,currency,account_status,timezone_name"})
    print(f"Werbekonto: {acc.get('name')} ({account}), Währung {acc.get('currency')}, "
          f"Status {acc.get('account_status')}, Zeitzone {acc.get('timezone_name')}")

    # 2. Totals for the period, account level
    since = (date.today() - timedelta(days=days)).isoformat()
    until = (date.today() - timedelta(days=1)).isoformat()
    ins = meta.get(f"{account}/insights", {
        "level": "account",
        "time_range": json.dumps({"since": since, "until": until}),
        "fields": "spend,impressions,reach,clicks,ctr,cpc,actions,cost_per_action_type",
    })
    rows = ins.get("data") or []
    if not rows:
        print(f"Keine Zahlen von {since} bis {until} (keine Anzeigen gelaufen?)")
        return
    r = rows[0]
    print(f"Zeitraum {since} bis {until}:")
    print(f"  Ausgaben {r.get('spend')} {acc.get('currency')}, Impressionen {r.get('impressions')}, "
          f"Reichweite {r.get('reach')}, Klicks {r.get('clicks')}, CTR {r.get('ctr')} %, CPC {r.get('cpc')}")
    # every action type Meta counts – shows us which "lead" events your account really tracks
    print("  Aktionen (Anzahl):")
    for a in sorted(r.get("actions") or [], key=lambda x: -float(x.get("value", 0))):
        print(f"    {a.get('action_type'):45} {a.get('value')}")
    cpa = {a["action_type"]: a["value"] for a in r.get("cost_per_action_type") or []}
    lead_types = [t for t in cpa if "lead" in t]
    for t in lead_types:
        print(f"  Kosten je {t}: {cpa[t]} {acc.get('currency')}")

    # 3. How many campaigns and ads exist (count only), and how far back the history goes
    camps = meta.get(f"{account}/campaigns", {"fields": "id,created_time", "limit": 500})
    c = camps.get("data") or []
    first = min((x.get("created_time", "") for x in c), default="")
    print(f"Kampagnen (erste Seite): {len(c)}, älteste angelegt {first[:10] or 'unbekannt'}"
          f"{' – es gibt mehr' if camps.get('paging', {}).get('next') else ''}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Meta Ads figures for Anton (WICH-7.5) – connection test.")
    parser.add_argument("--env", required=True, help="path to the .env file with the keys")
    parser.add_argument("--probe", action="store_true", help="test the connection and print totals (default)")
    parser.add_argument("--days", type=int, default=30, help="period for the totals (default 30 days)")
    args = parser.parse_args()

    env = read_env(args.env)
    token, account = env.get("META_ACCESS_TOKEN"), env.get("META_AD_ACCOUNT_ID", "")
    if not token or not account:
        print("FEHLER: META_ACCESS_TOKEN oder META_AD_ACCOUNT_ID fehlt in der .env")
        return 1
    if not account.startswith("act_"):
        account = "act_" + account  # Meta wants the prefix; Ads Manager sometimes shows the bare number
    probe(Meta(token, env.get("META_API_VERSION") or DEFAULT_API_VERSION), account, args.days)
    return 0


if __name__ == "__main__":
    sys.exit(main())
