#!/usr/bin/env python3
"""
Email activities in onOffice – structure check, WICH-24 step 1 (Caleb 11.12.2026).

Before we copy any email into Wich Intern we look at what onOffice actually holds – WITHOUT customer data:
  1. which activity kinds (Aktionsart) exist in the newest 500 activities and how often
  2. all activities of kind "Email" (or the spelling onOffice uses): total, per type (in/out …), per year,
     per user number, how many are linked to a property / a contact, oldest and newest date
  3. five emails with fullmail=true: only WHICH fields come back and how LONG the email text is – never the text

Prints counts, field names, dates, lengths and user numbers only. No names, no addresses, no subjects, no text.
Saves nothing. Read only: onOffice is never written to.

Run by hand (server, user wich):
  /usr/bin/python3 /opt/wich-intern-dev/current/deploy/onoffice_email_probe.py --onoffice-env /opt/wich-intern/shared/.env

Keys: ONOFFICE_API_TOKEN, ONOFFICE_API_SECRET, ONOFFICE_API_URL (optional) from the given .env (the prod one – the
dev instance has no onOffice keys on purpose). Never printed.

Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import hmac
import json
import sys
import time
import urllib.error
import urllib.request
from collections import Counter

USER_AGENT = "WichIntern-EmailProbe/1.0 (+https://intern.wich-immobilien.de)"
DEFAULT_URL = "https://api.onoffice.de/api/stable/api.php"
READ = "urn:onoffice-de-ns:smart:2.5:smartml:action:read"
PAGE = 500
MAX_PAGES = 40  # at most 20,000 email activities for the counts – enough to see the structure
FIELDS = ["Nr", "Aktionsart", "Aktionstyp", "Datum", "created", "mailDate", "Benutzer_nr", "Objekt_nr", "Adress_nr"]


def read_env(path: str) -> dict:
    env: dict[str, str] = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            env[key.strip()] = value.strip().strip('"').strip("'").replace("\r", "")
    return env


class OnOffice:
    def __init__(self, token: str, secret: str, url: str):
        self.token, self.secret, self.url = token, secret, url

    def read(self, resourcetype: str, parameters: dict, tries: int = 3) -> dict:
        for attempt in range(tries):
            ts = str(int(time.time()))
            sig = hmac.new(self.secret.encode(), (ts + self.token + resourcetype + READ).encode(), hashlib.sha256)
            body = {"token": self.token, "request": {"actions": [{
                "actionid": READ, "resourceid": "", "identifier": "", "resourcetype": resourcetype,
                "timestamp": ts, "hmac": base64.b64encode(sig.digest()).decode(), "hmac_version": "2",
                "parameters": parameters}]}}
            req = urllib.request.Request(self.url, data=json.dumps(body).encode(), method="POST",
                                         headers={"Content-Type": "application/json", "User-Agent": USER_AGENT})
            try:
                with urllib.request.urlopen(req, timeout=90) as r:
                    answer = json.loads(r.read())
            except (urllib.error.URLError, TimeoutError) as e:
                if attempt + 1 == tries:
                    raise SystemExit(f"FEHLER: onOffice nicht erreichbar ({type(e).__name__})")
                time.sleep(3 * (attempt + 1))
                continue
            result = (answer.get("response") or {}).get("results") or [{}]
            status = result[0].get("status") or {}
            if status.get("errorcode"):
                # the message names the problem (wrong field, no right) – it holds no customer data
                raise SystemExit(f"FEHLER onOffice {status.get('errorcode')}: {status.get('message')}")
            return result[0].get("data") or {}
        return {}


def records(data: dict) -> list[dict]:
    return [r.get("elements") or {} for r in data.get("records") or []]


def year(v: object) -> str:
    s = str(v or "")
    return s[:4] if len(s) >= 4 and s[:4].isdigit() else "ohne Datum"


def filled(v: object) -> bool:
    if isinstance(v, list):
        return any(str(x).strip() not in ("", "0") for x in v)
    return str(v or "").strip() not in ("", "0")


def main() -> int:
    ap = argparse.ArgumentParser(description="Email activities in onOffice – structure only, no customer data")
    ap.add_argument("--onoffice-env", required=True, help=".env with ONOFFICE_API_TOKEN / ONOFFICE_API_SECRET")
    args = ap.parse_args()
    env = read_env(args.onoffice_env)
    token, secret = env.get("ONOFFICE_API_TOKEN"), env.get("ONOFFICE_API_SECRET")
    if not token or not secret:
        raise SystemExit("FEHLER: ONOFFICE_API_TOKEN / ONOFFICE_API_SECRET fehlen")
    oo = OnOffice(token, secret, env.get("ONOFFICE_API_URL") or DEFAULT_URL)

    # 1. which kinds of activity exist (newest 500) – labels like "Email", "Anruf", no customer data
    newest = records(oo.read("agentslog", {"data": ["Aktionsart", "Aktionstyp"], "listlimit": PAGE,
                                           "sortby": {"Datum": "DESC"}}))
    print("1. Aktionsarten in den neuesten", len(newest), "Aktivitäten:")
    for kind, n in Counter(str(r.get("Aktionsart") or "(leer)") for r in newest).most_common():
        print(f"   {n:5}  {kind}")
    email_kind = next((k for k in Counter(str(r.get("Aktionsart") or "") for r in newest)
                       if k.replace("-", "").lower() == "email"), "Email")
    print(f'   → E-Mails heißen hier: "{email_kind}"')

    # 2. all email activities – counts only
    rows: list[dict] = []
    total = None
    for page in range(MAX_PAGES):
        data = oo.read("agentslog", {"data": FIELDS, "listlimit": PAGE, "listoffset": page * PAGE,
                                     "filter": {"Aktionsart": [{"op": "=", "val": email_kind}]},
                                     "sortby": {"Datum": "DESC"}})
        total = (data.get("meta") or {}).get("cntabsolute", total)
        batch = records(data)
        rows += batch
        if len(batch) < PAGE:
            break
    print(f"\n2. E-Mail-Aktivitäten: {total} insgesamt, {len(rows)} gelesen")
    if rows:
        print("   Felder, die zurückkommen:", ", ".join(sorted({k for r in rows for k in r})))
        print("   Nach Typ (Aktionstyp):")
        for kind, n in Counter(str(r.get("Aktionstyp") or "(leer)") for r in rows).most_common():
            print(f"   {n:5}  {kind}")
        print("   Nach Jahr:", ", ".join(f"{y}: {n}" for y, n in sorted(Counter(year(r.get("Datum")) for r in rows).items())))
        print("   Nach Benutzer-Nr. (nur die Nummer):",
              ", ".join(f"{u}: {n}" for u, n in Counter(str(r.get("Benutzer_nr") or "–") for r in rows).most_common(12)))
        with_estate = sum(1 for r in rows if filled(r.get("Objekt_nr")))
        with_address = sum(1 for r in rows if filled(r.get("Adress_nr")))
        print(f"   Mit Immobilie verknüpft: {with_estate} · mit Kontakt verknüpft: {with_address} · ohne beides: "
              f"{sum(1 for r in rows if not filled(r.get('Objekt_nr')) and not filled(r.get('Adress_nr')))}")
        dates = sorted(str(r.get("Datum"))[:10] for r in rows if r.get("Datum"))
        if dates:
            print(f"   Ältestes Datum: {dates[0]} · neuestes: {dates[-1]}")
        print("   mailDate gefüllt:", sum(1 for r in rows if filled(r.get("mailDate"))), "von", len(rows))

    # 3. five emails with their text: only which fields come back and how long the text is.
    # 11.12.: without a property, fullmail returned nothing – onOffice's own example asks per property (estateid),
    # so we ask once per property of the newest emails (3b) and print the shape of the whole answer.
    sample = oo.read("agentslog", {"data": ["Nr", "Bemerkung"], "listlimit": 5, "fullmail": True,
                                   "filter": {"Aktionsart": [{"op": "=", "val": email_kind}]},
                                   "sortby": {"Datum": "DESC"}})
    print("\n3. Fünf E-Mails mit fullmail, ohne Immobilie (nur Feldnamen und Längen, kein Inhalt):")
    show_sample(sample)
    estates: list[str] = []
    for r in rows:
        v = r.get("Objekt_nr")
        for e in (v if isinstance(v, list) else [v]):
            if filled(e) and str(e) not in estates:
                estates.append(str(e))
        if len(estates) >= 3:
            break
    for e in estates:
        data = oo.read("agentslog", {"data": ["Nr", "Aktionstyp", "Bemerkung"], "listlimit": 3, "fullmail": True,
                                     "estateid": [int(e)] if e.isdigit() else [e],
                                     "filter": {"Aktionsart": [{"op": "=", "val": email_kind}]},
                                     "sortby": {"Datum": "DESC"}})
        print(f"\n3b. Mit fullmail je Immobilie (eine Immobilie aus den neuesten E-Mails):")
        print("   Felder der Antwort:", ", ".join(sorted(data)), "· meta:", data.get("meta"))
        show_sample(data)
    print("\nNichts gespeichert, nichts geändert.")
    return 0


def show_sample(sample: dict) -> None:
    for rec in sample.get("records") or []:
        print("   Felder des Eintrags:", ", ".join(sorted(rec)))
        el = rec.get("elements") or {}
        body = el.get("mailbody", rec.get("mailbody"))
        kinds = {k: type(v).__name__ for k, v in el.items()}
        length = len(json.dumps(body, ensure_ascii=False)) if body is not None else 0
        print(f"   Felder: {kinds} · mailbody: {'ja' if body else 'nein'}, Typ {type(body).__name__}, "
              f"{length} Zeichen · Bemerkung: {len(str(el.get('Bemerkung') or ''))} Zeichen")
        if isinstance(body, dict):
            print("     mailbody enthält die Felder:", ", ".join(sorted(body)))


if __name__ == "__main__":
    sys.exit(main())
