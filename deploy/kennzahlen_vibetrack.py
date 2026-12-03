#!/usr/bin/env python3
"""
VibeTrack figures for Anton (KI) – WICH-7.5, step 1: connection test (decision Caleb + Niclas, 03.12.2026).

VibeTrack = leads and what happens after them (appointment, mandate, sale). Meta = which ads (kennzahlen_meta.py).

This test only READS (GET requests, plus one read-only "aggregate" query) and prints STRUCTURE only:
field names, value types and counts. It never prints names, e-mails, phone numbers or other values of a lead.
From the output we design the database table and the daily fetch.

Endpoints used (from the public API overview at api.vibetrack.com, screenshots Caleb 03.12.2026):
  GET  /api/v1/auth                  validate the key
  GET  /api/v1/projects              projects (name only)
  GET  /api/v1/conversion-triggers   which conversion events exist (names, e.g. "Lead")
  GET  /api/v1/offline-triggers      which later events exist (e.g. appointment, sale)
  GET  /api/v1/conversions           online conversions (leads)
  GET  /api/v1/offline-conversions   offline conversions (what happened later)

Key from the .env file (never in code, never in Git, never in the chat):  VIBETRACK_API_KEY

Run on the server:
  python3 deploy/kennzahlen_vibetrack.py --env /opt/wich-intern-dev/shared/.env --probe

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request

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


def main() -> int:
    parser = argparse.ArgumentParser(description="VibeTrack figures for Anton (WICH-7.5) – connection test.")
    parser.add_argument("--env", required=True, help="path to the .env file with the key")
    parser.add_argument("--probe", action="store_true", help="test the connection, print structure only (default)")
    args = parser.parse_args()
    key = read_env(args.env).get("VIBETRACK_API_KEY")
    if not key:
        print("FEHLER: VIBETRACK_API_KEY fehlt in der .env")
        return 1
    return probe(key)


if __name__ == "__main__":
    sys.exit(main())
