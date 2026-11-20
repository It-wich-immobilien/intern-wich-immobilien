// onOffice-Verbindungstest (WICH-3.4) – liest NUR, ändert nichts in onOffice.
// Zeigt: ob der Schlüssel funktioniert, welche Felder es gibt, wie viele Termine/Objekte es gibt
// und wie die Terminarten heißen. Es werden KEINE Kundendaten ausgegeben (keine Namen, Adressen,
// Betreffs, Preise) – nur Feldnamen, Anzahlen und die onOffice-Benutzer (Mitarbeitende) für die Zuordnung.
//
//   npm run onoffice:test
import crypto from "node:crypto";
import { loadOnOfficeEnv } from "./env.mjs";

const { token, secret, url } = loadOnOfficeEnv();

function action(actionid, resourcetype, parameters = {}) {
  const timestamp = String(Math.floor(Date.now() / 1000));
  // HMAC Version 2: timestamp + token + resourcetype + actionid, SHA-256 mit dem Secret, Base64
  const hmac = crypto.createHmac("sha256", secret).update(timestamp + token + resourcetype + actionid).digest("base64");
  return { actionid, resourceid: "", identifier: "", resourcetype, timestamp, hmac, hmac_version: "2", parameters };
}
const GET = "urn:onoffice-de-ns:smart:2.5:smartml:action:get";
const READ = "urn:onoffice-de-ns:smart:2.5:smartml:action:read";

async function call(act) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, request: { actions: [act] } }),
    signal: AbortSignal.timeout(30000),
  });
  const json = await res.json().catch(() => null);
  if (!json) throw new Error(`HTTP ${res.status}`);
  if (json.status?.errorcode) throw new Error(`onOffice ${json.status.errorcode}: ${json.status.message}`);
  const r = json.response?.results?.[0];
  if (!r) throw new Error("leere Antwort");
  if (r.status?.errorcode) throw new Error(`onOffice ${r.status.errorcode}: ${r.status.message}`);
  return r.data ?? {};
}

const ok = (t) => console.log(`✓ ${t}`);
const fail = (t, e) => console.log(`✖ ${t}: ${e.message}`);
const iso = (d) => d.toISOString().slice(0, 10);

console.log(`onOffice-Verbindungstest (${url.includes("stable") ? "stable" : "latest"})\n`);

// 1. Mitarbeitende (für die Zuordnung „onOffice-Benutzer“ im Profil)
try {
  const d = await call(action(GET, "users"));
  const users = (d.records ?? []).map((r) => r.elements ?? {});
  ok(`Verbindung funktioniert. ${users.length} onOffice-Benutzer:`);
  for (const u of users) console.log(`   ID ${String(u.id).padEnd(5)} ${String(u.username ?? "").padEnd(14)} ${u.firstname ?? ""} ${u.lastname ?? ""}  (${u.online ?? ""})`);
} catch (e) {
  fail("Benutzer lesen", e);
  console.log("\n   → Stimmen Token/Secret? Hat der API-Benutzer das Recht, Benutzer zu lesen?");
  process.exit(1);
}

// 2. Objekt-Felder (nur Namen – keine Daten)
try {
  const d = await call(action(GET, "fields", { labels: true, language: "DEU", modules: ["estate"], realDataTypes: true }));
  const fields = d.records?.[0]?.elements ?? {};
  const names = Object.keys(fields);
  ok(`${names.length} Objekt-Felder. Wichtige für uns:`);
  const want = /^(Id|objektnr_extern|objekttitel|objektart|vermarktungsart|status|status2|verkauft|reserviert|benutzer|betreuer|strasse|hausnummer|plz|ort|kaufpreis|kaltmiete|erstellt_am|geaendert_am)$/i;
  for (const n of names.filter((n) => want.test(n))) {
    const f = fields[n];
    const values = f.permittedvalues && Object.keys(f.permittedvalues).length ? ` – Werte: ${Object.values(f.permittedvalues).slice(0, 12).join(", ")}` : "";
    console.log(`   ${n.padEnd(18)} ${String(f.label ?? "").padEnd(28)} ${f.type}${values}`);
  }
  const userFields = names.filter((n) => fields[n].type === "user");
  if (userFields.length) console.log(`   Benutzer-Felder (für „verantwortlich“): ${userFields.join(", ")}`);
} catch (e) {
  fail("Objekt-Felder lesen", e);
}

// 3. Anzahl Objekte (keine Inhalte)
try {
  const d = await call(action(READ, "estate", { data: ["Id"], listlimit: 1 }));
  ok(`Objekte lesbar. Anzahl: ${d.meta?.cntabsolute ?? "?"}`);
  const a = await call(action(READ, "estate", { data: ["Id"], listlimit: 1, filter: { status: [{ op: "=", val: 1 }] } }));
  console.log(`   davon aktiv: ${a.meta?.cntabsolute ?? "?"}`);
} catch (e) {
  fail("Objekte lesen", e);
}

// 4. Termine der nächsten 14 Tage: Anzahl und Terminarten (keine Betreffs)
try {
  const start = new Date();
  const end = new Date(Date.now() + 14 * 86400000);
  const d = await call(
    action(GET, "appointmentList", { data: ["id", "type", "status", "users", "private"], filter: { startDate: iso(start), endDate: iso(end) } }),
  );
  const recs = (d.records ?? []).map((r) => r.elements ?? {});
  ok(`Termine lesbar. Nächste 14 Tage: ${recs.length}`);
  const types = new Map();
  for (const r of recs) {
    const label = r.type?.label || r.type?.value || "(ohne Art)";
    types.set(label, (types.get(label) ?? 0) + 1);
  }
  for (const [label, n] of [...types].sort((a, b) => b[1] - a[1])) console.log(`   ${String(n).padStart(4)} × ${label}`);
  console.log(`   privat: ${recs.filter((r) => r.private).length}`);
} catch (e) {
  fail("Termine lesen", e);
  console.log("   → Hat der API-Benutzer Leserechte für den Kalender (auch für die Termine der anderen)?");
}

console.log("\nFertig. Es wurde nichts in onOffice geändert. Schick mir diese Ausgabe (sie enthält keine Kundendaten).");
