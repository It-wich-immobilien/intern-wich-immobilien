// Reads NEXT_PUBLIC_SUPABASE_URL + secret key for the admin scripts.
// Reads web/.env itself as well (tolerates a BOM, quotes, spaces around "=", Windows line endings)
// and accepts common alternative names. On failure it shows only the variable NAMES – never values.
import fs from "node:fs";
import path from "node:path";

const URL_NAMES = ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"];
const KEY_NAMES = ["SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET", "SUPABASE_SERVICE_KEY"];

function readEnvFile(file) {
  if (!fs.existsSync(file)) return null;
  const out = {};
  const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

export function loadSupabaseEnv() {
  const file = path.resolve(process.cwd(), ".env");
  const fromFile = readEnvFile(file) ?? {};
  const pick = (names) => {
    for (const n of names) {
      const v = (process.env[n] || fromFile[n] || "").trim();
      if (v) return v;
    }
    return "";
  };
  const url = pick(URL_NAMES).replace(/\/+$/, "");
  const key = pick(KEY_NAMES);

  if (!url || !key) {
    console.error("✖ Zugangsdaten unvollständig.");
    if (!url) console.error(`   fehlt: Projekt-URL   (erwartet: ${URL_NAMES.join(" oder ")})`);
    if (!key) console.error(`   fehlt: Secret Key    (erwartet: ${KEY_NAMES.join(" oder ")})`);
    if (!fs.existsSync(file)) {
      console.error(`   Datei nicht gefunden: ${file}  → im Ordner web/ ausführen`);
    } else {
      const names = Object.keys(fromFile);
      console.error(`   Gelesen: ${file}`);
      console.error(`   Variablen darin (nur Namen): ${names.length ? names.join(", ") : "(keine)"}`);
    }
    process.exit(1);
  }
  if (key.startsWith("sb_publishable_")) {
    console.error("✖ Das ist der Publishable Key. Benötigt wird der Secret Key (sb_secret_…).");
    process.exit(1);
  }
  return { url, key };
}

// New keys (sb_secret_…) need only "apikey". Old service_role keys (eyJ…) also need "Authorization".
export function authHeaders(key) {
  return key.startsWith("eyJ") ? { apikey: key, Authorization: `Bearer ${key}` } : { apikey: key };
}

// onOffice API (WICH-3.4): token + secret of the API user – server only, never NEXT_PUBLIC_.
// Shows only variable NAMES on failure, never values.
export function loadOnOfficeEnv() {
  const fromFile = readEnvFile(path.resolve(process.cwd(), ".env")) ?? {};
  const get = (n) => (process.env[n] || fromFile[n] || "").trim();
  const token = get("ONOFFICE_API_TOKEN");
  const secret = get("ONOFFICE_API_SECRET");
  const url = get("ONOFFICE_API_URL") || "https://api.onoffice.de/api/stable/api.php";
  if (!token || !secret) {
    console.error("✖ onOffice-Zugang fehlt. Benötigt in web/.env:");
    console.error(`   ONOFFICE_API_TOKEN  ${token ? "✓ gesetzt" : "✗ fehlt"}`);
    console.error(`   ONOFFICE_API_SECRET ${secret ? "✓ gesetzt" : "✗ fehlt"}`);
    process.exit(1);
  }
  return { token, secret, url };
}
