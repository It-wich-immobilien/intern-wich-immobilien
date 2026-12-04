#!/usr/bin/env python3
"""
VibeTrack leads for Anton (KI) – WICH-7.5 (decision Caleb + Niclas, 03.12.2026).

VibeTrack = leads (first contact). Meta = which ads (kennzahlen_meta.py). Acquiza = what happens after (later).
Each lead carries the Meta campaign / ad set / ad ID (VibeTrack fields vt.*), so it links to the ad and its text.

Read only towards VibeTrack (GET requests). Stored (tables from 0057), never contact data: no name, e-mail or phone,
only an e-mail fingerprint (SHA-256 with VIBETRACK_HASH_SALT) for matching with Acquiza later.

Every night (crontab of user "wich", dev):
  35 4 * * * flock -n /tmp/kennzahlen-vibetrack-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/kennzahlen_vibetrack.py --env /opt/wich-intern-dev/shared/.env >> /opt/wich-intern-dev/shared/kennzahlen-vibetrack.log 2>&1
  → newest leads back to 7 days ago (newest first, stops at older ones), plus the event list.

By hand:
  ... kennzahlen_vibetrack.py --env <.env> --probe   # connection test, structure only, saves nothing
  ... kennzahlen_vibetrack.py --env <.env> --alle    # the whole history once

Endpoints (api.vibetrack.com, screenshots Caleb 03.12.2026; "projectId" is required):
  GET /api/v1/auth, /projects, /conversion-triggers, /offline-triggers, /conversions, /offline-conversions

Keys from the .env file (never in code, never in Git, never in the chat):
  VIBETRACK_API_KEY, VIBETRACK_HASH_SALT (random, for the e-mail fingerprint),
  NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (to save)

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

BASE = "https://api.vibetrack.com"
USER_AGENT = "WichIntern-Kennzahlen/1.0 (+https://intern.wich-immobilien.de)"
# The docs page does not show how the key is sent; the usual ways are tried in this order and the first that
# works is used for the rest of the run (and printed, so the real job can use it directly).
AUTH_STYLES = {
    "Authorization: Bearer": lambda k: {"Authorization": f"Bearer {k}"},
    "X-API-Key": lambda k: {"X-API-Key": k},
    "Authorization (ohne Bearer)": lambda k: {"Authorization": k},
}
# keys that hold names of things we may show (projects, triggers) – everything else is printed as type only
NAME_KEYS = ("name", "title", "label", "event", "event_name", "type", "status", "domain", "slug")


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


def call(path: str, headers: dict, params: dict | None = None) -> tuple[int, object]:
    """GET request; returns (HTTP status, parsed JSON or text). Never raises for HTTP errors."""
    url = BASE + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": USER_AGENT, **headers})
    try:
        with urllib.request.urlopen(req, timeout=60) as res:
            body, status = res.read().decode("utf-8"), res.status
    except urllib.error.HTTPError as e:
        body, status = e.read().decode("utf-8", "replace"), e.code
    try:
        return status, json.loads(body)
    except json.JSONDecodeError:
        return status, body[:300]


def shape(value: object, depth: int = 0) -> str:
    """Structure of a value without its content: {"email": str, "value": float, "utm": {"source": str}} → text."""
    pad = "    " * depth
    if isinstance(value, dict):
        lines = []
        for k, v in value.items():
            if isinstance(v, (dict, list)) and v and depth < 3:
                lines.append(f"{pad}{k}:")
                lines.append(shape(v, depth + 1))
            else:
                lines.append(f"{pad}{k}: {type(v).__name__ if v is not None else 'leer'}")
        return "\n".join(lines)
    if isinstance(value, list):
        return f"{pad}Liste mit {len(value)} Einträgen, erster:\n" + shape(value[0], depth + 1) if value else f"{pad}leere Liste"
    return f"{pad}{type(value).__name__}"


def items_of(data: object) -> list:
    """The list inside an answer – APIs wrap it differently ({"data": [...]}, {"items": [...]}, or a bare list)."""
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("data", "items", "results", "conversions", "projects", "triggers", "conversionTriggers",
                    "offlineTriggers", "offlineConversions"):
            if isinstance(data.get(key), list):
                return data[key]
    return []


def names(items: list) -> list[str]:
    """Readable names of projects/triggers (only fields that are names, never personal values)."""
    out = []
    for it in items:
        if isinstance(it, dict):
            label = next((str(it[k]) for k in NAME_KEYS if it.get(k)), None)
            out.append(f"{label} (id {it.get('id', '?')})" if label else f"id {it.get('id', '?')}")
    return out


def probe(key: str) -> int:
    # 1. find out how the key is sent
    headers = None
    for style, make in AUTH_STYLES.items():
        status, data = call("/api/v1/auth", make(key))
        if status == 200:
            headers = make(key)
            print(f"Schlüssel gültig, Anmeldung per {style}")
            if isinstance(data, dict):
                print("Antwort /auth (nur Felder):\n" + shape(data, 1))
            break
    if headers is None:
        print(f"FEHLER: Schlüssel wird nicht angenommen (letzte Antwort HTTP {status}: {str(data)[:200]})")
        return 1

    # 2. projects and event names (names are fine to show: they are our own setup, not personal data)
    status, data = call("/api/v1/projects", headers)
    projects = items_of(data)
    print(f"\nProjekte (HTTP {status}): " + ("; ".join(names(projects)) or str(data)[:200]))
    project_id = projects[0].get("id") if projects and isinstance(projects[0], dict) else None

    for path, title in (("/api/v1/conversion-triggers", "Online-Ereignisse (Trigger)"),
                        ("/api/v1/offline-triggers", "Offline-Ereignisse (Trigger)")):
        status, data = call(path, headers)
        if status >= 400 and project_id:  # VibeTrack needs the project as "projectId" (answer of the first test, 03.12.2026)
            status, data = call(path, headers, {"projectId": project_id})
        print(f"\n{title} (HTTP {status}): " + ("; ".join(names(items_of(data))) or str(data)[:200]))

    # 3. conversions: count + field names of one entry (values hidden)
    for path, title in (("/api/v1/conversions", "Online-Conversions (Leads)"),
                        ("/api/v1/offline-conversions", "Offline-Conversions (was danach passierte)")):
        status, data = call(path, headers)
        if status >= 400 and project_id:
            status, data = call(path, headers, {"projectId": project_id})
        rows = items_of(data)
        print(f"\n{title} (HTTP {status}): {len(rows)} Einträge auf der ersten Seite")
        if status >= 400:
            print(f"    Antwort: {str(data)[:300]}")
            continue
        if isinstance(data, dict):  # paging info etc. (keys only)
            others = {k: v for k, v in data.items() if not isinstance(v, list)}
            if others:
                print("    Weitere Angaben der Antwort (z. B. Seiten):\n" + shape(others, 2))
        if rows:
            print("    Felder eines Eintrags (ohne Werte):\n" + shape(rows[0], 2))

    # 4. per event: how many leads in total (summary.total with triggerId, limit 1)
    if project_id:
        status, data = call("/api/v1/conversion-triggers", headers, {"projectId": project_id})
        print("\nLeads je Ereignis (gesamt):")
        for t in items_of(data):
            st, d = call("/api/v1/conversions", headers, {"projectId": project_id, "triggerId": t.get("id"), "limit": 1})
            total = (d.get("summary") or {}).get("total") if isinstance(d, dict) else None
            first = items_of(d)[0].get("timestamp", "")[:10] if items_of(d) else ""
            print(f"    {t.get('name')}: {total} (aktiv {t.get('active')}, Kategorie {t.get('category')}, neuester {first})")

        # 5. attribution: which fields are filled, and the most common sources/campaigns (no personal data)
        rows, offset = [], 0
        while offset < 500:
            st, d = call("/api/v1/conversions", headers, {"projectId": project_id, "limit": 100, "offset": offset})
            page = items_of(d)
            rows += page
            if not page or not (d.get("summary") or {}).get("hasMore"):
                break
            offset += len(page)
        print(f"\nZuordnung (Attribution), ausgewertet: {len(rows)} neueste Leads")
        filled: dict[str, int] = {}
        counts: dict[str, dict[str, int]] = {}
        for r in rows:
            att = r.get("attribution") or {}
            for group in ("utm", "vt", "firstTouch", "lastTouch"):
                for k, v in (att.get(group) or {}).items():
                    if v not in (None, "", {}, []):
                        filled[f"{group}.{k}"] = filled.get(f"{group}.{k}", 0) + 1
                        # values of source/medium/campaign-like fields are our own campaign setup → count them
                        if isinstance(v, str) and any(w in k.lower() for w in ("source", "medium", "campaign", "channel", "platform")):
                            c = counts.setdefault(f"{group}.{k}", {})
                            c[v[:60]] = c.get(v[:60], 0) + 1
            for k in ("fbc", "fbp", "gclid"):
                if att.get(k):
                    filled[k] = filled.get(k, 0) + 1
        print("    Gefüllte Felder (Anzahl Leads):")
        for k, n in sorted(filled.items(), key=lambda x: -x[1]):
            print(f"        {k:40} {n}")
        for k, c in counts.items():
            top = sorted(c.items(), key=lambda x: -x[1])[:8]
            print(f"    Häufigste Werte {k}: " + "; ".join(f"{v} ({n})" for v, n in top))
    return 0


PAGE = 100          # conversions per request
NIGHTLY_DAYS = 7    # nightly window (VibeTrack returns newest first)


def log(msg: str) -> None:
    """One line in the log, with time."""
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} {msg}", flush=True)


class Supabase:
    """Writes to the database through PostgREST with the secret key (service_role)."""

    def __init__(self, url: str, secret_key: str):
        self.rest = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": secret_key, "Content-Type": "application/json", "User-Agent": USER_AGENT,
                        "Prefer": "resolution=merge-duplicates,return=minimal"}

    def upsert(self, table: str, conflict: str, rows: list[dict]) -> None:
        """Insert or update per primary key – only the columns sent are changed (so groups set by hand stay)."""
        if not rows:
            return
        req = urllib.request.Request(f"{self.rest}{table}?on_conflict={conflict}", data=json.dumps(rows).encode("utf-8"),
                                     headers=self.headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=120):
                pass
        except urllib.error.HTTPError as e:
            raise SystemExit(f"FEHLER beim Speichern in {table}: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}")


def clean(v: object) -> str | None:
    """Empty values and unfilled placeholders like "{{campaign.id}}" become None."""
    if v in (None, "", {}, []):
        return None
    s = str(v).strip()
    return None if not s or s.startswith("{{") else s


def page_path(url: object) -> str | None:
    """Page address without query string and #fragment (forms sometimes put personal data there)."""
    u = clean(url)
    if not u:
        return None
    parts = urllib.parse.urlsplit(u)
    return urllib.parse.urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))


def email_hash(email: object, salt: str | None) -> str | None:
    """SHA-256 of salt + e-mail (lower case) – the same e-mail always gives the same fingerprint, but it
    cannot be turned back into the e-mail. Without a salt nothing is stored."""
    e = clean(email)
    if not e or not salt:
        return None
    return hashlib.sha256((salt + e.lower()).encode("utf-8")).hexdigest()


# OFI is a different company (Caleb 04.12.2026): its leads are never stored.
# Same rule as public.ist_ofi() in migration 0062: the word "OFI" on its own, any case.
OFI = re.compile(r"\bofi\b", re.IGNORECASE)


def is_ofi_row(r: dict) -> bool:
    return any(isinstance(r.get(k), str) and OFI.search(r[k])
               for k in ("event_name", "utm_campaign", "first_utm_campaign", "source_page", "trigger_page"))


def to_row(c: dict, salt: str | None) -> dict:
    """One VibeTrack conversion → one database row (only the fields we keep)."""
    att = c.get("attribution") or {}
    utm, vt = att.get("utm") or {}, att.get("vt") or {}
    first = att.get("firstTouch") or {}
    pages = c.get("pages") or {}
    trig = c.get("trigger") or {}
    value = c.get("value")
    return {
        "id": c["id"],
        "ts": c.get("timestamp") or c.get("createdAt"),
        "trigger_id": trig.get("id"),
        "event_name": trig.get("name") or ((c.get("eventNames") or [None])[0]),
        "value": float(value) if isinstance(value, (int, float)) else None,
        "currency": clean(c.get("currency")),
        "utm_source": clean(utm.get("source")), "utm_medium": clean(utm.get("medium")),
        "utm_campaign": clean(utm.get("campaign")), "utm_term": clean(utm.get("term")),
        "utm_content": clean(utm.get("content")),
        "meta_campaign_id": clean(vt.get("campaign")), "meta_adset_id": clean(vt.get("adset")),
        "meta_ad_id": clean(vt.get("ad")),
        "first_utm_source": clean(first.get("utmSource")), "first_utm_campaign": clean(first.get("utmCampaign")),
        "first_meta_campaign_id": clean(first.get("vtCampaign")), "first_meta_ad_id": clean(first.get("vtAd")),
        "source_page": page_path(pages.get("sourcePage")), "trigger_page": page_path(pages.get("triggerPage")),
        "email_hash": email_hash((c.get("contact") or {}).get("email"), salt),
        "fetched_at": datetime.now(timezone.utc).isoformat(),
    }


def fetch(headers: dict, db: Supabase, project_id: str, salt: str | None, since: datetime | None) -> int:
    """Conversions newest first, page by page; stops at entries older than `since` (None = whole history)."""
    # event list first, so new events appear (group "sonstiges" until someone sorts them)
    st, data = call("/api/v1/conversion-triggers", headers, {"projectId": project_id})
    db.upsert("vibetrack_triggers", "id", [
        {"id": t["id"], "name": t.get("name") or t["id"], "active": bool(t.get("active", True)),
         "updated_at": datetime.now(timezone.utc).isoformat()}
        for t in items_of(data) if isinstance(t, dict) and t.get("id")])

    saved, offset = 0, 0
    while True:
        st, data = call("/api/v1/conversions", headers, {"projectId": project_id, "limit": PAGE, "offset": offset})
        if st != 200:
            raise SystemExit(f"FEHLER von VibeTrack (HTTP {st}): {str(data)[:300]}")
        page = items_of(data)
        rows = [to_row(c, salt) for c in page if isinstance(c, dict) and c.get("id")]
        if since:
            rows = [r for r in rows if r["ts"] and datetime.fromisoformat(r["ts"].replace("Z", "+00:00")) >= since]
        kept = [r for r in rows if not is_ofi_row(r)]  # filter after the date check: the stop rule below needs `rows`
        db.upsert("vibetrack_conversions", "id", kept)
        saved += len(kept)
        if offset % 2000 == 0:
            log(f"  {offset + len(page)} gelesen, {saved} gespeichert")
        more = (data.get("summary") or {}).get("hasMore") if isinstance(data, dict) else False
        if not page or not more or (since and len(rows) < len(page)):  # reached older entries → done
            return saved
        offset += len(page)
        time.sleep(0.3)  # be gentle with VibeTrack



def main() -> int:
    parser = argparse.ArgumentParser(description="VibeTrack leads for Anton (WICH-7.5).")
    parser.add_argument("--env", required=True, help="path to the .env file with the key")
    parser.add_argument("--probe", action="store_true", help="only test the connection, print structure, save nothing")
    parser.add_argument("--alle", action="store_true", help="fetch the whole history once")
    args = parser.parse_args()
    env = read_env(args.env)
    key = env.get("VIBETRACK_API_KEY")
    if not key:
        print("FEHLER: VIBETRACK_API_KEY fehlt in der .env")
        return 1
    if args.probe:
        return probe(key)

    url, secret = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    if not url or not secret:
        print("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    salt = env.get("VIBETRACK_HASH_SALT")
    if not salt:
        log("Hinweis: VIBETRACK_HASH_SALT fehlt – E-Mail-Fingerabdruck wird nicht gespeichert")
    headers = {"Authorization": f"Bearer {key}"}  # found by --probe on 03.12.2026
    st, data = call("/api/v1/projects", headers)
    projects = items_of(data)
    if st != 200 or not projects:
        print(f"FEHLER: kein Projekt gefunden (HTTP {st}): {str(data)[:200]}")
        return 1
    project_id = projects[0]["id"]
    since = None if args.alle else datetime.now(timezone.utc) - timedelta(days=NIGHTLY_DAYS)
    log(f"VibeTrack-Leads {'gesamte Historie' if since is None else 'seit ' + since.date().isoformat()}")
    saved = fetch(headers, Supabase(url, secret), project_id, salt, since)
    log(f"fertig: {saved} Conversions gespeichert")
    return 0


if __name__ == "__main__":
    sys.exit(main())
