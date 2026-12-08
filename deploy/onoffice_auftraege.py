#!/usr/bin/env python3
"""
What became of our mandates – onOffice copy for the KPIs, WICH-7.5 (Caleb 07.12.2026, migration 0067).

Reads every estate from onOffice with the fields that say how a mandate ended:
  status2                       status (Aktive Vermarktung, Reserviert/Abschlussphase, Absage, Archiviert …)
  auftragvon                    start of the mandate ("Auftrag von")
  verkauft_am                   notary date ("Verkauft am / Notartermin", set by onOffice after the appointment)
  kaufpreis                     asking price
  ind_2814_Feld_ObjPreise310    actual sale price
  ind_2880_Feld_ObjPreise314    total commission (net)
  vermarktungsart, benutzer, plz, ort (the property's postcode and town – for the districts, 0078)
and saves them in the table onoffice_auftraege. The grouping (sold / notary / on the market / ended) happens in the
database (function onoffice_auftrag_gruppe), so a rule change needs no new script.
The same field names have been used by the Akquise app since 02.10.2026 (checked there against 50 sales).

Read only: onOffice is never written to. No customer data – estate id, status, dates, prices, user id.

Every night (crontab of user "wich", dev):
  50 4 * * * flock -n /tmp/onoffice-auftraege-dev.lock /usr/bin/python3 /opt/wich-intern-dev/current/deploy/onoffice_auftraege.py --env /opt/wich-intern-dev/shared/.env --onoffice-env /opt/wich-intern/shared/.env >> /opt/wich-intern-dev/shared/onoffice-auftraege.log 2>&1

By hand:
  ... onoffice_auftraege.py --env <.env> --onoffice-env <prod .env> --probe   # connection test: counts per status, saves nothing
  ... onoffice_auftraege.py --env <.env> --onoffice-env <prod .env>           # fetch and save now

Keys come from .env files (never in code, never in Git, never in the chat):
  --env           NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY (where to save)
  --onoffice-env  ONOFFICE_API_TOKEN, ONOFFICE_API_SECRET, ONOFFICE_API_URL (optional); default: the --env file.
The dev instance has NO onOffice keys on purpose (no customer data in wich-dev; SERVER-SETUP.md). For dev this script
therefore reads ONLY the three ONOFFICE_ lines from the prod .env – the dev app itself stays without onOffice. What it
saves holds no customer data (estate id, status, dates, prices, commission, user id).

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import date, datetime, timezone

USER_AGENT = "WichIntern-Auftraege/1.0 (+https://intern.wich-immobilien.de)"
DEFAULT_URL = "https://api.onoffice.de/api/stable/api.php"
READ = "urn:onoffice-de-ns:smart:2.5:smartml:action:read"
GET = "urn:onoffice-de-ns:smart:2.5:smartml:action:get"
PAGE = 500
FIELDS = ["Id", "vermarktungsart", "status2", "kaufpreis", "ind_2814_Feld_ObjPreise310",
          "ind_2880_Feld_ObjPreise314", "auftragvon", "verkauft_am", "benutzer", "plz", "ort"]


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


class OnOffice:
    """Minimal onOffice API client. Every action is signed (HMAC version 2):
    base64(HMAC-SHA256(timestamp + token + resourcetype + actionid, secret)). Only read/get actions are used."""

    def __init__(self, token: str, secret: str, url: str):
        self.token, self.secret, self.url = token, secret, url

    def call(self, actionid: str, resourcetype: str, parameters: dict, tries: int = 3) -> dict:
        if actionid not in (READ, GET):
            raise ValueError("read only")  # safety net: this script never writes to onOffice
        for attempt in range(tries):
            ts = str(int(time.time()))
            sig = hmac.new(self.secret.encode(), (ts + self.token + resourcetype + actionid).encode(), hashlib.sha256)
            body = {"token": self.token, "request": {"actions": [{
                "actionid": actionid, "resourceid": "", "identifier": "0", "resourcetype": resourcetype,
                "timestamp": ts, "hmac": base64.b64encode(sig.digest()).decode(), "hmac_version": "2",
                "parameters": parameters}]}}
            req = urllib.request.Request(self.url, data=json.dumps(body).encode("utf-8"), method="POST",
                                         headers={"Content-Type": "application/json", "User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(req, timeout=90) as res:
                    answer = json.loads(res.read().decode("utf-8"))
            except (urllib.error.URLError, TimeoutError) as e:
                if attempt < tries - 1:
                    log(f"onOffice antwortet nicht ({e}), neuer Versuch in 20 s …")
                    time.sleep(20)
                    continue
                raise SystemExit(f"FEHLER: onOffice nicht erreichbar: {e}")
            status = answer.get("status") or {}
            if status.get("errorcode"):
                raise SystemExit(f"FEHLER onOffice {status.get('errorcode')}: {status.get('message')}")
            result = ((answer.get("response") or {}).get("results") or [{}])[0]
            rstatus = result.get("status") or {}
            if rstatus.get("errorcode"):
                raise SystemExit(f"FEHLER onOffice {rstatus.get('errorcode')}: {rstatus.get('message')}")
            return result.get("data") or {}
        raise SystemExit("FEHLER: onOffice antwortet nicht")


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
        """Insert or update (like dict.update per primary key), 500 rows per request."""
        for i in range(0, len(rows), 500):
            self._send("POST", f"{table}?on_conflict={conflict}", json.dumps(rows[i:i + 500]).encode("utf-8"))

    def ids(self, table: str, column: str) -> list[str]:
        """All values of one column, 1000 per page."""
        out, start = [], 0
        while True:
            page = json.loads(self._send("GET", f"{table}?select={column}", extra={"Range": f"{start}-{start + 999}"}))
            out += [str(r[column]) for r in page]
            if len(page) < 1000:
                return out
            start += 1000

    def delete_in(self, table: str, column: str, values: list[str]) -> None:
        """Delete rows whose column is in values, 100 per request."""
        for i in range(0, len(values), 100):
            quoted = ",".join('"' + v.replace('"', "") + '"' for v in values[i:i + 100])
            encoded = urllib.parse.quote(quoted, safe=',"')
            self._send("DELETE", f"{table}?{column}=in.({encoded})")


# ── reading onOffice values (they come as text, numbers, lists or "0000-00-00") ─────────────────────────────

def text(v: object) -> str | None:
    if isinstance(v, list):
        v = v[0] if v else None
    s = "" if v is None else str(v).strip()
    return s or None


def amount(v: object) -> float | None:
    """'350000.00' / 350000 / '350.000,00' → 350000.0; 0 and empty → None (onOffice uses 0 for 'not set')."""
    s = text(v)
    if not s:
        return None
    if "," in s:
        s = s.replace(".", "").replace(",", ".")
    try:
        n = float(s)
    except ValueError:
        return None
    return n if n != 0 else None


def day(v: object) -> str | None:
    """'2026-10-08' or '2026-10-08 16:00:00' → '2026-10-08'; '0000-00-00' and empty → None."""
    s = text(v)
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", s or "")
    if not m or m.group(1) == "0000":
        return None
    try:
        return date(int(m.group(1)), int(m.group(2)), int(m.group(3))).isoformat()
    except ValueError:
        return None


def labels(oo: OnOffice) -> dict[str, dict[str, str]]:
    """Readable names of the select fields (status2, vermarktungsart) from the field configuration."""
    data = oo.call(GET, "fields", {"labels": True, "language": "DEU", "modules": ["estate"]})
    fields = ((data.get("records") or [{}])[0].get("elements") or {})
    out = {}
    for name in ("status2", "vermarktungsart"):
        out[name] = (fields.get(name) or {}).get("permittedvalues") or {}
    return out


def fetch(oo: OnOffice) -> list[dict]:
    """All estates (all statuses), page by page, as rows for onoffice_auftraege."""
    names = labels(oo)
    now = datetime.now(timezone.utc).isoformat()
    rows: list[dict] = []
    for offset in range(0, 50000, PAGE):
        data = oo.call(READ, "estate", {"data": FIELDS, "listlimit": PAGE, "listoffset": offset})
        records = data.get("records") or []
        for r in records:
            e = r.get("elements") or {}
            estate_id = text(e.get("Id")) or text(r.get("id"))
            if not estate_id:
                continue
            key = text(e.get("status2"))
            art = text(e.get("vermarktungsart"))
            rows.append({
                "estate_id": estate_id,
                "vermarktungsart": names["vermarktungsart"].get(art or "", art),
                "status_key": key,
                "status": names["status2"].get(key or "", key),
                "auftrag_am": day(e.get("auftragvon")),
                "notar_am": day(e.get("verkauft_am")),
                "angebotspreis": amount(e.get("kaufpreis")),
                "verkaufspreis": amount(e.get("ind_2814_Feld_ObjPreise310")),
                "provision_netto": amount(e.get("ind_2880_Feld_ObjPreise314")),
                "user_id": text(e.get("benutzer")),
                "plz": text(e.get("plz")),   # location of the property only (no street, no owner) – for the districts (0078)
                "ort": text(e.get("ort")),
                "synced_at": now,
            })
        if len(records) < PAGE:
            break
        time.sleep(0.5)
    return rows


def probe(rows: list[dict]) -> None:
    """Counts only (no ids, no prices): per marketing type and status, how many have a mandate / notary date."""
    today = date.today().isoformat()
    per = Counter((r["vermarktungsart"] or "–", r["status"] or "–") for r in rows)
    print(f"{len(rows)} Objekte gelesen.\n")
    print(f"{'Art':<8} {'Status':<42} {'Objekte':>7} {'Auftrag von':>11} {'Notar vorbei':>12} {'Notar künftig':>13} {'mit Provision':>13}")
    for (art, status), n in sorted(per.items(), key=lambda x: (x[0][0], -x[1])):
        grp = [r for r in rows if (r["vermarktungsart"] or "–") == art and (r["status"] or "–") == status]
        print(f"{art[:8]:<8} {status[:42]:<42} {n:>7} {sum(1 for r in grp if r['auftrag_am']):>11} "
              f"{sum(1 for r in grp if r['notar_am'] and r['notar_am'] <= today):>12} "
              f"{sum(1 for r in grp if r['notar_am'] and r['notar_am'] > today):>13} "
              f"{sum(1 for r in grp if r['provision_netto']):>13}")
    print("\nNichts gespeichert (--probe).")


def main() -> int:
    ap = argparse.ArgumentParser(description="onOffice → onoffice_auftraege (read only)")
    ap.add_argument("--env", required=True, help="path to the .env file")
    ap.add_argument("--onoffice-env", help="path to the .env file with the onOffice keys (default: --env)")
    ap.add_argument("--probe", action="store_true", help="only read and print counts, save nothing")
    args = ap.parse_args()

    env = read_env(args.env)
    # only the onOffice lines are taken from the other file – nothing else (e.g. not prod's database keys)
    oo_env = read_env(args.onoffice_env) if args.onoffice_env else env
    token, secret = oo_env.get("ONOFFICE_API_TOKEN"), oo_env.get("ONOFFICE_API_SECRET")
    if not token or not secret:
        raise SystemExit(f"FEHLER: ONOFFICE_API_TOKEN / ONOFFICE_API_SECRET fehlen in {args.onoffice_env or args.env}")
    oo = OnOffice(token, secret, oo_env.get("ONOFFICE_API_URL") or DEFAULT_URL)

    started = time.time()
    rows = fetch(oo)
    if args.probe:
        probe(rows)
        return 0
    if not rows:
        raise SystemExit("FEHLER: onOffice lieferte keine Objekte – nichts geändert")

    url, key = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    if not url or not key:
        raise SystemExit("FEHLER: NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY fehlen in der .env")
    db = Supabase(url, key)
    db.upsert("onoffice_auftraege", "estate_id", rows)
    # estates deleted in onOffice disappear here too
    keep = {r["estate_id"] for r in rows}
    gone = [i for i in db.ids("onoffice_auftraege", "estate_id") if i not in keep]
    db.delete_in("onoffice_auftraege", "estate_id", gone)

    kauf = [r for r in rows if (r["vermarktungsart"] or "").lower() == "kauf"]
    log(f"fertig in {time.time() - started:.0f} s: {len(rows)} Objekte ({len(kauf)} Kauf, "
        f"{sum(1 for r in kauf if r['auftrag_am'])} mit „Auftrag von“, "
        f"{sum(1 for r in kauf if r['notar_am'])} mit Notardatum), {len(gone)} entfernt")
    return 0


if __name__ == "__main__":
    sys.exit(main())
