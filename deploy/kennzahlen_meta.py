#!/usr/bin/env python3
"""
Meta Ads figures for Anton (KI) – WICH-7.5 (decision Caleb + Niclas, 03.12.2026).

Meta = which ads: spend, reach, clicks and the events Meta counts, per day and per ad (tables from 0056).
Leads and what happens after them come from VibeTrack. The real lead in Meta is the action type "lead".

Read only: the token has only the "ads_read" permission, so this script cannot change ads, budgets or anything else.
Meta only reports totals per ad – no personal data.

Every night (crontab of user "wich", dev):
  20 4 * * * flock -n /tmp/kennzahlen-meta-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/kennzahlen_meta.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/kennzahlen-meta.log 2>&1
  → refreshes the last 28 days (Meta still corrects recent days, e.g. late-counted leads) and all ads with their texts.

By hand:
  ... kennzahlen_meta.py --env <.env> --probe                 # connection test, totals only, saves nothing
  ... kennzahlen_meta.py --env <.env> --seit 2025-12-14       # fetch the whole history once (month by month)

Keys come from the .env file (never in code, never in Git, never in the chat):
  META_ACCESS_TOKEN, META_AD_ACCOUNT_ID (e.g. act_123456789), META_API_VERSION (optional)
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (to save)

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone

DEFAULT_API_VERSION = "v26.0"
USER_AGENT = "WichIntern-Kennzahlen/1.0 (+https://intern.wich-immobilien.de)"
CHUNK_DAYS = 30         # history is fetched month by month (big ranges at ad level time out at Meta)
NIGHTLY_DAYS = 28       # nightly refresh window
RATE_LIMIT_CODES = {4, 17, 32, 613, 80004}  # Meta's "too many calls" codes → wait and retry
ALL_STATUSES = ["ACTIVE", "PAUSED", "ARCHIVED", "CAMPAIGN_PAUSED", "ADSET_PAUSED", "IN_PROCESS",
                "WITH_ISSUES", "DISAPPROVED", "PENDING_REVIEW"]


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


class MetaError(Exception):
    """An error answer from Meta, with its code and the readable explanation."""

    def __init__(self, http: int, err: dict):
        self.code = err.get("code")
        detail = " – ".join(x for x in (err.get("error_user_title"), err.get("error_user_msg")) if x)
        super().__init__(f"HTTP {http}: {err.get('message')} [Code {err.get('code')}"
                         f"{', Subcode ' + str(err.get('error_subcode')) if err.get('error_subcode') else ''}]"
                         f"{' ' + detail if detail else ''}")


class Meta:
    """Minimal Graph API client: GET requests with the token in the Authorization header (not in the URL,
    so it never lands in a log line)."""

    def __init__(self, token: str, version: str):
        self.base = f"https://graph.facebook.com/{version}/"
        self.token = token

    def get(self, path: str, params: dict | None = None, tries: int = 4) -> dict:
        url = self.base + path + ("?" + urllib.parse.urlencode(params) if params else "")
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {self.token}", "User-Agent": USER_AGENT})
        for attempt in range(tries):
            try:
                with urllib.request.urlopen(req, timeout=120) as res:
                    return json.loads(res.read().decode("utf-8"))
            except urllib.error.HTTPError as e:
                # Meta explains errors in the body (e.g. expired token, missing permission) – show that, not the token
                body = e.read().decode("utf-8", "replace")
                try:
                    err = json.loads(body).get("error", {})
                except json.JSONDecodeError:
                    err = {"message": body[:300]}
                if err.get("code") in RATE_LIMIT_CODES and attempt < tries - 1:
                    log(f"Meta bremst (Code {err.get('code')}), warte {60 * (attempt + 1)} s …")
                    time.sleep(60 * (attempt + 1))
                    continue
                raise MetaError(e.code, err)
        raise SystemExit("FEHLER: Meta antwortet nicht")

    def all_pages(self, path: str, params: dict) -> list[dict]:
        """All rows of a list, page by page (cursor "after"; the "next" URL would carry the token)."""
        rows, after = [], None
        while True:
            page = self.get(path, {**params, **({"after": after} if after else {})})
            rows += page.get("data") or []
            after = (page.get("paging") or {}).get("cursors", {}).get("after")
            if not (page.get("paging") or {}).get("next") or not after:
                return rows
            time.sleep(0.5)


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


class Supabase:
    """Writes to the database through PostgREST with the secret key (service_role)."""

    def __init__(self, url: str, secret_key: str):
        self.rest = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": secret_key, "Content-Type": "application/json", "User-Agent": USER_AGENT,
                        "Prefer": "resolution=merge-duplicates,return=minimal"}

    def upsert(self, table: str, conflict: str, rows: list[dict]) -> None:
        """Insert or update (like dict.update per primary key), 500 rows per request."""
        for i in range(0, len(rows), 500):
            req = urllib.request.Request(f"{self.rest}{table}?on_conflict={conflict}",
                                         data=json.dumps(rows[i:i + 500]).encode("utf-8"),
                                         headers=self.headers, method="POST")
            try:
                with urllib.request.urlopen(req, timeout=120):
                    pass
            except urllib.error.HTTPError as e:
                raise SystemExit(f"FEHLER beim Speichern in {table}: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}")


def ad_texts(creative: dict) -> tuple[str | None, str | None, str | None]:
    """Headline, body and landing page from a creative – Meta keeps them in different places per ad type."""
    c = creative or {}
    spec = c.get("object_story_spec") or {}
    data = spec.get("link_data") or spec.get("video_data") or {}
    feed = c.get("asset_feed_spec") or {}
    first = lambda items: (items or [{}])[0].get("text")  # noqa: E731 – first text of a list of variants
    title = c.get("title") or data.get("name") or data.get("title") or first(feed.get("titles"))
    body = c.get("body") or data.get("message") or first(feed.get("bodies"))
    link = data.get("link") or ((data.get("call_to_action") or {}).get("value") or {}).get("link") \
        or ((feed.get("link_urls") or [{}])[0].get("website_url"))
    return title, body, link


# OFI is a different company (Caleb 04.12.2026): its ads are never stored.
# Same rule as public.ist_ofi() in migration 0062: the word "OFI" on its own, any case.
OFI = re.compile(r"\bofi\b", re.IGNORECASE)


def is_ofi(*texts: object) -> bool:
    return any(isinstance(t, str) and OFI.search(t) for t in texts)


def fetch_ads(meta: Meta, db: Supabase, account: str) -> int:
    """All ads (also paused and archived) with names and texts → meta_ads."""
    params = {
        "fields": "id,name,status,created_time,adset_id,adset{name},campaign_id,campaign{name},"
                  "creative{title,body,object_story_spec,asset_feed_spec}",
        "effective_status": json.dumps(ALL_STATUSES),
        "limit": 200,
    }
    try:
        ads = meta.all_pages(f"{account}/ads", params)
    except MetaError as e:
        if e.code != 100:
            raise
        # Meta rejected a parameter (e.g. a status it no longer knows) → ask without the status filter
        log(f"  Hinweis: Anzeigen ohne Statusfilter abgerufen ({e})")
        params.pop("effective_status")
        ads = meta.all_pages(f"{account}/ads", params)
    rows = []
    for a in ads:
        if is_ofi(a.get("name"), (a.get("adset") or {}).get("name"), (a.get("campaign") or {}).get("name")):
            continue
        title, body, link = ad_texts(a.get("creative"))
        rows.append({
            "ad_id": a["id"], "ad_name": a.get("name"), "status": a.get("status"), "created_time": a.get("created_time"),
            "adset_id": a.get("adset_id"), "adset_name": (a.get("adset") or {}).get("name"),
            "campaign_id": a.get("campaign_id"), "campaign_name": (a.get("campaign") or {}).get("name"),
            "title": title, "body": body, "link_url": link, "updated_at": datetime.now(timezone.utc).isoformat(),
        })
    db.upsert("meta_ads", "ad_id", rows)
    return len(rows)


def fetch_days(meta: Meta, db: Supabase, account: str, since: date, until: date) -> tuple[int, float, int]:
    """Figures per day and ad from since to until (inclusive) → meta_ads_daily. Returns (rows, spend, leads)."""
    count, spend, leads = 0, 0.0, 0
    start = since
    while start <= until:
        end = min(start + timedelta(days=CHUNK_DAYS - 1), until)
        data = meta.all_pages(f"{account}/insights", {
            "level": "ad",
            "time_increment": 1,
            "time_range": json.dumps({"since": start.isoformat(), "until": end.isoformat()}),
            "fields": "ad_id,ad_name,adset_id,adset_name,campaign_id,campaign_name,spend,impressions,reach,clicks,actions",
            "limit": 500,
        })
        rows = []
        for r in data:
            if is_ofi(r.get("ad_name"), r.get("adset_name"), r.get("campaign_name")):
                continue
            acts = {a["action_type"]: int(float(a.get("value", 0))) for a in r.get("actions") or []}
            row = {
                "day": r["date_start"], "ad_id": r["ad_id"], "adset_id": r.get("adset_id"),
                "campaign_id": r.get("campaign_id"),
                "spend": float(r.get("spend") or 0), "impressions": int(r.get("impressions") or 0),
                "reach": int(r.get("reach") or 0), "clicks": int(r.get("clicks") or 0),
                "link_clicks": acts.get("link_click", 0), "landing_page_views": acts.get("landing_page_view", 0),
                "leads": acts.get("lead", 0), "actions": acts,
                "fetched_at": datetime.now(timezone.utc).isoformat(),
            }
            rows.append(row)
            spend += row["spend"]
            leads += row["leads"]
        db.upsert("meta_ads_daily", "day,ad_id", rows)
        count += len(rows)
        log(f"  {start} bis {end}: {len(rows)} Zeilen")
        start = end + timedelta(days=1)
        time.sleep(1)  # be gentle with Meta's rate limits
    return count, spend, leads


def main() -> int:
    parser = argparse.ArgumentParser(description="Meta Ads figures for Anton (WICH-7.5).")
    parser.add_argument("--env", required=True, help="path to the .env file with the keys")
    parser.add_argument("--probe", action="store_true", help="only test the connection and print totals, save nothing")
    parser.add_argument("--days", type=int, default=30, help="--probe: period for the totals (default 30 days)")
    parser.add_argument("--seit", help="fetch from this date (YYYY-MM-DD), e.g. once for the whole history")
    args = parser.parse_args()

    env = read_env(args.env)
    token, account = env.get("META_ACCESS_TOKEN"), env.get("META_AD_ACCOUNT_ID", "")
    if not token or not account:
        print("FEHLER: META_ACCESS_TOKEN oder META_AD_ACCOUNT_ID fehlt in der .env")
        return 1
    if not account.startswith("act_"):
        account = "act_" + account  # Meta wants the prefix; Ads Manager sometimes shows the bare number
    meta = Meta(token, env.get("META_API_VERSION") or DEFAULT_API_VERSION)
    if args.probe:
        try:
            probe(meta, account, args.days)
        except MetaError as e:
            log(f"FEHLER von Meta: {e}")
            return 1
        return 0

    url, secret = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    if not url or not secret:
        print("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    db = Supabase(url, secret)
    until = date.today() - timedelta(days=1)  # today is not finished yet
    since = date.fromisoformat(args.seit) if args.seit else until - timedelta(days=NIGHTLY_DAYS - 1)
    log(f"Meta-Kennzahlen {since} bis {until}")
    try:
        ads = fetch_ads(meta, db, account)
        log(f"  Anzeigen mit Texten: {ads}")
    except MetaError as e:  # the figures matter more than the texts – carry on without them
        log(f"  FEHLER bei den Anzeigentexten, weiter mit den Zahlen: {e}")
    try:
        rows, spend, leads = fetch_days(meta, db, account, since, until)
    except MetaError as e:
        log(f"FEHLER bei den Tageszahlen: {e}")
        return 1
    log(f"fertig: {rows} Tageszeilen, Ausgaben {spend:.2f} EUR, Leads {leads}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
