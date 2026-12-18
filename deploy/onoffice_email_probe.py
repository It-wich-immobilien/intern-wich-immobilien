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
GET = "urn:onoffice-de-ns:smart:2.5:smartml:action:get"
ATTACHMENT_RELATION = "urn:onoffice-de-ns:smart:2.5:relationTypes:agentsLog:file:attachment"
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
        data, error = self.call(READ, resourcetype, parameters, tries=tries)
        if error:
            raise SystemExit(f"FEHLER onOffice {error}")
        return data

    def call(self, actionid: str, resourcetype: str, parameters: dict, resourceid: str = "", tries: int = 3) -> tuple[dict, str | None]:
        """One onOffice call → (data, None) or ({}, "code: message"). The message names the problem, no customer data."""
        for attempt in range(tries):
            ts = str(int(time.time()))
            sig = hmac.new(self.secret.encode(), (ts + self.token + resourcetype + actionid).encode(), hashlib.sha256)
            body = {"token": self.token, "request": {"actions": [{
                "actionid": actionid, "resourceid": resourceid, "identifier": "", "resourcetype": resourcetype,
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
                return {}, f"{status.get('errorcode')}: {status.get('message')}"
            top = answer.get("status") or {}
            if top.get("errorcode"):
                return {}, f"{top.get('errorcode')}: {top.get('message')}"
            return result[0].get("data") or {}, None
        return {}, "keine Antwort"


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
    ap.add_argument("--attachments", action="store_true",
                    help="only the attachment check: 10 newest incoming emails, file type and size only")
    ap.add_argument("--entry", type=int, help="with --attachments: check exactly this email (number after /emails/ in the address)")
    ap.add_argument("--estate", type=int, help="with --entry: the e= number from the address (property), if any")
    ap.add_argument("--address", type=int, help="with --entry: the a= number from the address (contact), if any")
    args = ap.parse_args()
    env = read_env(args.onoffice_env)
    token, secret = env.get("ONOFFICE_API_TOKEN"), env.get("ONOFFICE_API_SECRET")
    if not token or not secret:
        raise SystemExit("FEHLER: ONOFFICE_API_TOKEN / ONOFFICE_API_SECRET fehlen")
    oo = OnOffice(token, secret, env.get("ONOFFICE_API_URL") or DEFAULT_URL)
    if args.attachments:
        return attachment_check(oo, args.entry, args.estate, args.address)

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


def ids_in(value: object) -> list[int]:
    found: list[int] = []
    def walk(x: object) -> None:
        if isinstance(x, list):
            for v in x:
                walk(v)
        elif isinstance(x, dict):
            for v in x.values():
                walk(v)
        elif str(x).strip().isdigit() and int(str(x).strip()) > 0:
            found.append(int(str(x).strip()))
    walk(value)
    return found


def attachment_check(oo: "OnOffice", entry_nr: int | None = None, estate_nr: int | None = None,
                     address_nr: int | None = None) -> int:
    """WICH-24 (11.12.2026): can we see attachments of emails? Prints only file type (extension) and size – no names,
    no content. Tries the download three ways: through the property, through the contact, through the entry itself."""
    if entry_nr:
        # one email chosen by Caleb (11.12.2026: an email to a DATEV upload address – surely with an attachment)
        entries = [{"id": entry_nr, "elements": {"Objekt_nr": [estate_nr] if estate_nr else [],
                                                 "Adress_nr": [address_nr] if address_nr else []}}]
        print(f"Anhang-Prüfung: eine E-Mail (Eintrag {entry_nr}) – nur Dateityp und Größe, kein Inhalt\n")
    else:
        data = oo.read("agentslog", {"data": ["Nr", "Objekt_nr", "Adress_nr"], "listlimit": 10,
                                     "filter": {"Aktionsart": [{"op": "=", "val": "Email"}],
                                                "Aktionstyp": [{"op": "=", "val": "Eingang"}]},
                                     "sortby": {"Datum": "DESC"}})
        entries = data.get("records") or []
        print(f"Anhang-Prüfung: {len(entries)} neueste eingehende E-Mails (nur Dateityp und Größe, kein Inhalt)\n")
    total_files = 0
    ways = Counter()
    for n, rec in enumerate(entries, 1):
        el = rec.get("elements") or {}
        entry = int(str(rec.get("id") or el.get("Nr") or 0))
        estates = ids_in(el.get("Objekt_nr"))
        addresses = ids_in(el.get("Adress_nr"))
        rel, err = oo.call(GET, "idsfromrelation", {"relationtype": ATTACHMENT_RELATION, "parentids": [entry]})
        if err:
            print(f"E-Mail {n}: Anhänge nicht abfragbar – {err}")
            continue
        files = [f for f in dict.fromkeys(ids_in([r.get("elements") for r in rel.get("records") or []])) if f != entry]
        if entry_nr:
            shape = [{k: type(v).__name__ for k, v in (r.get("elements") or {}).items()} if isinstance(r.get("elements"), dict)
                     else type(r.get("elements")).__name__ for r in rel.get("records") or []]
            print(f"   Antwort der Anhang-Abfrage (nur Form): {len(rel.get('records') or [])} Einträge {shape}")
        print(f"E-Mail {n}: {'mit' if estates else 'ohne'} Immobilie, {len(files)} Anhang/Anhänge")
        for f in files[:3]:
            total_files += 1
            tries = []
            if estates:
                tries.append(("über die Immobilie", "estate", {"estateid": estates[0], "fileid": f}))
            if addresses:
                tries.append(("über den Kontakt", "address", {"addressid": addresses[0], "fileid": f}))
            tries.append(("über den Eintrag", "agentslog", {"agentslogid": entry, "fileid": f}))
            for label, resourceid, params in tries:
                got, err = oo.call(GET, "file", params, resourceid=resourceid)
                if err:
                    print(f"   Datei: {label} – nein ({err})")
                    continue
                e = ((got.get("records") or [{}])[0].get("elements") or {})
                content = str(e.get("content") or "")
                name = str(e.get("originalname") or e.get("filename") or "")
                ext = name.rsplit(".", 1)[-1].lower() if "." in name else "?"
                size = len(base64.b64decode(content)) if content else 0
                print(f"   Datei: {label} – {'ja' if content else 'Antwort ohne Inhalt'}, Typ .{ext}, {size} Bytes")
                if content:
                    ways[label] += 1
                    break
        time.sleep(0.3)
    print(f"\nAnhänge gefunden: {total_files} · geladen: " + (", ".join(f"{w}: {c}" for w, c in ways.items()) or "keiner"))
    print("Nichts gespeichert, nichts geändert.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
