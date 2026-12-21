#!/usr/bin/env python3
"""Copy the district assignment of Meta campaigns (table meta_kampagnen_kreis) from wich-dev to wich-prod.

Niclas assigned the campaigns to districts in the test version (21.12.2026). This carries his work over once.
Campaign ids come from Meta and are the same in both databases. Standard library only.

  python3 kreise_nach_prod.py --dev-env /opt/wich-intern-dev/shared/.env --prod-env /opt/wich-intern/shared/.env
      shows only what would happen (nothing is written)
  ... --schreiben
      writes new rows to wich-prod; rows that already exist in wich-prod with other districts are left alone
  ... --schreiben --ueberschreiben
      also replaces those rows with the version from wich-dev

wich-dev is only read. Keys are read from the .env files and never printed.
"""
import argparse
import json
import sys
import urllib.error
import urllib.request

TABLE = "meta_kampagnen_kreis"


def read_env(path):
    vals = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            vals[k.strip()] = v.strip().strip('"').strip("'")
    url = vals.get("NEXT_PUBLIC_SUPABASE_URL") or vals.get("SUPABASE_URL")
    key = vals.get("SUPABASE_SECRET_KEY") or vals.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        sys.exit(f"In {path} fehlt die Supabase-Adresse oder SUPABASE_SECRET_KEY.")
    return url.rstrip("/"), key


def call(base, key, method, path, body=None, prefer=None):
    headers = {"apikey": key, "Content-Type": "application/json"}
    if key.startswith("eyJ"):  # old JWT-style key
        headers["Authorization"] = "Bearer " + key
    if prefer:
        headers["Prefer"] = prefer
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(f"{base}/rest/v1/{path}", data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = r.read().decode()
            return json.loads(txt) if txt else None
    except urllib.error.HTTPError as e:
        sys.exit(f"Fehler {e.code} bei {method} {path.split('?')[0]}: {e.read().decode()[:300]}")


def rows(base, key):
    return call(base, key, "GET", f"{TABLE}?select=campaign_id,kreise,gesetzt_am&order=campaign_id")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dev-env", required=True)
    ap.add_argument("--prod-env", required=True)
    ap.add_argument("--schreiben", action="store_true")
    ap.add_argument("--ueberschreiben", action="store_true")
    a = ap.parse_args()

    dev_url, dev_key = read_env(a.dev_env)
    prod_url, prod_key = read_env(a.prod_env)
    if dev_url == prod_url:
        sys.exit("Beide .env-Dateien zeigen auf dieselbe Datenbank. Abbruch.")

    dev = rows(dev_url, dev_key)
    prod = {r["campaign_id"]: r for r in rows(prod_url, prod_key)}

    neu, gleich, anders = [], 0, []
    for r in dev:
        p = prod.get(r["campaign_id"])
        if p is None:
            neu.append(r)
        elif sorted(p["kreise"]) == sorted(r["kreise"]):
            gleich += 1
        else:
            anders.append(r)

    print(f"wich-dev:  {len(dev)} Kampagnen mit Landkreis")
    print(f"wich-prod: {len(prod)} Kampagnen mit Landkreis")
    print(f"  neu für prod:         {len(neu)}")
    print(f"  schon gleich in prod: {gleich}")
    print(f"  in prod anders:       {len(anders)}" + ("  (bleiben, außer mit --ueberschreiben)" if anders else ""))

    todo = neu + (anders if a.ueberschreiben else [])
    if not a.schreiben:
        print("Nur angezeigt, nichts geschrieben. Zum Übernehmen: --schreiben")
        return
    if not todo:
        print("Nichts zu schreiben.")
        return
    body = [{"campaign_id": r["campaign_id"], "kreise": r["kreise"], "gesetzt_am": r["gesetzt_am"], "gesetzt_von": None} for r in todo]
    call(prod_url, prod_key, "POST", f"{TABLE}?on_conflict=campaign_id", body, prefer="resolution=merge-duplicates,return=minimal")
    after = rows(prod_url, prod_key)
    print(f"Geschrieben: {len(todo)}. wich-prod hat jetzt {len(after)} Kampagnen mit Landkreis. wich-dev wurde nur gelesen.")


if __name__ == "__main__":
    main()
