#!/usr/bin/env python3
"""
Naming: the app is called "Akquise" (akquise.wich-immobilien.de). "Acquiza" in file, table (acq_*) and
variable names is an old spelling we keep, because those names already run in the database (Caleb 04.12.2026).

Acquiza import for Anton (KI) – WICH-7.5 (Caleb 04.12.2026).

Acquiza (Niclas's acquisition app) knows what happens after a lead: appointment, mandate, sale, commission.
This job copies that into Wich Intern (tables from 0061), so the KPI tab can follow a lead from the Meta ad to the
commission and compute the return per campaign.

Source for now: an export file of Acquiza (JSON, gzip), e.g. wich-akquise-datenexport-2026-12-03.json.gz.
Later: directly from Acquiza's Turso database with a read-only key (same tables, same rules).

NO personal data is stored: no names, e-mails, phone numbers, street addresses, notes or employee names.
Kept: source, stages, appointment result and reason, property type, motive, timing, occupancy, postcode AREA
(first 3 digits), sale price and commission. The e-mail only becomes a fingerprint: SHA-256 of
VIBETRACK_HASH_SALT + e-mail (lower case) – exactly like kennzahlen_vibetrack.py, so both match.
Each import replaces the previous one (snapshot).

The export file itself contains personal data: copy it to the server only for the import and delete it right after.

Run on the server:
  python3 deploy/acquiza_import.py --env /opt/wich-intern-dev/shared/.env --datei ~/acquiza-export.json.gz --probe
  python3 deploy/acquiza_import.py --env /opt/wich-intern-dev/shared/.env --datei ~/acquiza-export.json.gz

Keys from the .env file: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, VIBETRACK_HASH_SALT.
Python standard library only – nothing to install.
"""
from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime

USER_AGENT = "WichIntern-Acquiza-Import/1.0 (+https://intern.wich-immobilien.de)"
TABLES = ["acq_herkunft", "acq_termine", "acq_verkaeufe", "acq_objekte", "acq_kontakte", "acq_kampagne_quelle"]
# filter that matches every row of a table (PostgREST needs a filter for DELETE)
DELETE_ALL = {
    "acq_kontakte": "id=gte.-2147483648", "acq_objekte": "id=gte.-2147483648", "acq_termine": "id=gte.-2147483648",
    "acq_verkaeufe": "id=gte.-2147483648", "acq_herkunft": "kontakt_id=gte.-2147483648",
    "acq_kampagne_quelle": "kampagne_id=not.is.null",
}


def log(msg: str) -> None:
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


class Supabase:
    """Writes to the database through PostgREST with the secret key (service_role)."""

    def __init__(self, url: str, secret_key: str):
        self.rest = url.rstrip("/") + "/rest/v1/"
        self.headers = {"apikey": secret_key, "Content-Type": "application/json", "User-Agent": USER_AGENT,
                        "Prefer": "return=minimal"}

    def _send(self, method: str, path: str, body: object | None = None) -> None:
        req = urllib.request.Request(self.rest + path, method=method, headers=self.headers,
                                     data=None if body is None else json.dumps(body).encode("utf-8"))
        try:
            with urllib.request.urlopen(req, timeout=120):
                pass
        except urllib.error.HTTPError as e:
            raise SystemExit(f"FEHLER {method} {path.split('?')[0]}: HTTP {e.code} {e.read().decode('utf-8', 'replace')[:300]}")

    def delete_all(self, table: str) -> None:
        self._send("DELETE", f"{table}?{DELETE_ALL[table]}")

    def insert(self, table: str, rows: list[dict]) -> None:
        for i in range(0, len(rows), 500):
            self._send("POST", table, rows[i:i + 500])


def blank(v: object) -> str | None:
    """Empty strings become None."""
    if v is None:
        return None
    s = str(v).strip()
    return s or None


def plz3(z: object) -> str | None:
    """Postcode area: the first 3 digits only (e.g. 96317 → 963)."""
    s = blank(z)
    return s[:3] if s and s[:3].isdigit() else None


def email_hash(email: object, salt: str) -> str | None:
    """Same fingerprint as kennzahlen_vibetrack.py: SHA-256 of salt + e-mail in lower case."""
    e = blank(email)
    return hashlib.sha256((salt + e.lower()).encode("utf-8")).hexdigest() if e else None


# Same rule as public.ist_ofi() in migration 0062: the word "OFI" on its own, any case.
OFI = re.compile(r"\bofi\b", re.IGNORECASE)


def is_ofi(*texts: object) -> bool:
    return any(isinstance(t, str) and OFI.search(t) for t in texts)


def build(t: dict, salt: str) -> dict[str, list[dict]]:
    """Export tables → our tables, keeping only the allowed fields."""
    kontakte = [{
        "id": c["id"], "quelle": blank(c.get("source")), "pipeline_stage": blank(c.get("pipeline_stage")),
        "rejection_type": blank(c.get("rejection_type")), "objektart": blank(c.get("lead_property_type")),
        "verkaufshorizont": blank(c.get("lead_sale_horizon")), "plz3": plz3(c.get("zip")),
        "email_hash": email_hash(c.get("email"), salt),
        "angelegt_am": blank(c.get("created_at")), "stufe_seit": blank(c.get("stage_changed_at")),
    } for c in t.get("contacts", []) if c.get("type") != "dublette"]
    objekte = [{
        "id": p["id"], "kontakt_id": p.get("owner_contact_id"), "objektart": blank(p.get("property_type")),
        "motivation": blank(p.get("motivation")), "verkaufshorizont": blank(p.get("sale_horizon")),
        "belegung": blank(p.get("occupancy")), "plz3": plz3(p.get("zip")),
        "pipeline_stage": blank(p.get("pipeline_stage")), "angelegt_am": blank(p.get("created_at")),
    } for p in t.get("properties", [])]
    termine = [{
        "id": a["id"], "kontakt_id": a.get("kontakt_id"), "objekt_id": a.get("objekt_id"),
        "termin_am": blank(a.get("termin_am")), "status": blank(a.get("status")),
        "absagegrund": blank(a.get("absagegrund")), "leadquelle": blank(a.get("leadquelle")),
    } for a in t.get("akquise_termine", [])]
    objekt_je_verkauf = {b["sale_id"]: b["property_id"] for b in t.get("beurkundung_objekt", [])}
    verkaeufe = [{
        "id": s["id"], "objekt_id": objekt_je_verkauf.get(s["id"]), "verkaufspreis": s.get("sale_price"),
        "provision_netto": s.get("net_commission"), "notar_am": (blank(s.get("notary_date")) or "")[:10] or None,
    } for s in t.get("sales", [])]
    herkunft = [{
        "kontakt_id": h["contact_id"], "quelle": blank(h.get("quelle")), "medium": blank(h.get("medium")),
        "kampagne": blank(h.get("kampagne")), "anzeigengruppe": blank(h.get("anzeigengruppe")),
        "anzeige": blank(h.get("anzeige")), "erfasst_am": blank(h.get("erfasst_am")),
    } for h in t.get("lead_herkunft", [])]
    kampagne_quelle = [{"kampagne_id": k["kampagne_id"], "quelle": blank(k.get("quelle"))}
                       for k in t.get("kampagne_quelle", []) if blank(k.get("kampagne_id"))]
    # OFI is a different company (Caleb 04.12.2026): drop its contacts and everything that hangs on them.
    ofi = {k["id"] for k in kontakte if is_ofi(k["quelle"])}
    ofi |= {h["kontakt_id"] for h in herkunft
            if is_ofi(h["quelle"], h["kampagne"], h["anzeigengruppe"], h["anzeige"])}
    ofi |= {a["kontakt_id"] for a in termine if is_ofi(a["leadquelle"]) and a["kontakt_id"] is not None}
    objekte = [p for p in objekte if p["kontakt_id"] not in ofi]
    objekt_ids = {p["id"] for p in objekte}
    kontakte = [k for k in kontakte if k["id"] not in ofi]
    termine = [a for a in termine if a["kontakt_id"] not in ofi and not is_ofi(a["leadquelle"])]
    verkaeufe = [v for v in verkaeufe if v["objekt_id"] is None or v["objekt_id"] in objekt_ids]
    herkunft = [h for h in herkunft if h["kontakt_id"] not in ofi]
    kampagne_quelle = [k for k in kampagne_quelle if not is_ofi(k["quelle"])]
    return {"acq_kontakte": kontakte, "acq_objekte": objekte, "acq_termine": termine, "acq_verkaeufe": verkaeufe,
            "acq_herkunft": herkunft, "acq_kampagne_quelle": kampagne_quelle}


def main() -> int:
    parser = argparse.ArgumentParser(description="Acquiza import for Anton (WICH-7.5).")
    parser.add_argument("--env", required=True, help="path to the .env file with the keys")
    parser.add_argument("--datei", required=True, help="Acquiza export (.json or .json.gz)")
    parser.add_argument("--probe", action="store_true", help="only count what would be imported, save nothing")
    args = parser.parse_args()

    env = read_env(args.env)
    salt = env.get("VIBETRACK_HASH_SALT")
    if not salt:
        print("FEHLER: VIBETRACK_HASH_SALT fehlt in der .env (gleicher Wert wie für VibeTrack nötig)")
        return 1
    opener = gzip.open if args.datei.endswith(".gz") else open
    with opener(args.datei, "rt", encoding="utf-8") as f:
        export = json.load(f)
    tabellen = export.get("tabellen") or {}
    rows = build(tabellen, salt)
    anzahl = {k: len(v) for k, v in rows.items()}
    anzahl["mit_email_fingerabdruck"] = sum(1 for k in rows["acq_kontakte"] if k["email_hash"])
    anzahl["verkaeufe_mit_objekt"] = sum(1 for v in rows["acq_verkaeufe"] if v["objekt_id"])
    log(f"Export vom {export.get('erstellt', '?')}: " + ", ".join(f"{k} {v}" for k, v in anzahl.items()))
    if args.probe:
        return 0

    url, secret = env.get("NEXT_PUBLIC_SUPABASE_URL"), env.get("SUPABASE_SECRET_KEY")
    if not url or not secret:
        print("FEHLER: NEXT_PUBLIC_SUPABASE_URL oder SUPABASE_SECRET_KEY fehlt in der .env")
        return 1
    db = Supabase(url, secret)
    for table in TABLES:  # children first, so nothing points to a deleted row in between
        db.delete_all(table)
    for table in reversed(TABLES):
        db.insert(table, rows[table])
        log(f"  {table}: {len(rows[table])}")
    db.insert("acq_importe", [{"stand": export.get("erstellt"), "art": "datei", "anzahl": anzahl}])
    log("fertig – bitte die Exportdatei jetzt vom Server löschen (enthält Personendaten)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
