// Daten-Umzug wich-dev → wich-prod (einmalig, 25.11.2026).
// Kopiert: Wiki (Seiten, Versionen, Zugriff, Bearbeiter, Weiterleitungen, Vorschläge), IT-Tickets mit allem
// (WICH/IT/IDEE/AUF: Kommentare, Verlauf, Dateien, Beteiligte, Commits), Meine Notizen – und die Dateien
// aus den Speichern "wiki-files" und "ticket-files".
//
// Personen haben in jeder Datenbank eine andere ID. Das Skript übersetzt sie über die E-Mail-Adresse
// (profiles.email). Wer in wich-prod (noch) kein Konto hat, wird angezeigt; dann erst `npm run team:anlegen`.
//
// Sicherheit:
//  - Ohne --ja wird NUR gelesen und angezeigt, was passieren würde.
//  - Prüft, dass "dev" wirklich wich-dev und "prod" wirklich wich-prod ist (Projekt-ID), sonst Abbruch.
//  - Alles in EINER Transaktion: Geht etwas schief, bleibt wich-prod unverändert.
//  - Während des Kopierens laufen keine Trigger (keine Benachrichtigungen, keine neuen Nummern, kein Protokoll).
//  - In wich-dev wird nichts geändert (nur gelesen).
//  - Passwörter werden verdeckt abgefragt, nirgends gespeichert.
//
// Aufruf auf dem Server (als wich) – erst die drei Geheimnisse verdeckt eingeben (bleiben nur in diesem Fenster):
//   read -s -p "wich-dev Datenbank-Passwort: " DEV_DB_PW; echo
//   read -s -p "wich-prod Datenbank-Passwort: " PROD_DB_PW; echo
//   read -s -p "wich-dev Secret key: " DEV_SECRET_KEY; echo
//   export DEV_DB_PW PROD_DB_PW DEV_SECRET_KEY
//   cd ~/umzug && node daten-umzug.mjs            → Vorschau
//   cd ~/umzug && node daten-umzug.mjs --ja       → ausführen
//   unset DEV_DB_PW PROD_DB_PW DEV_SECRET_KEY     → danach wieder löschen
//   … --ersatz=james@wich-immobilien.de           → wer in wich-prod fehlt (z. B. Testkonten), wird auf diese Person umgeschrieben
//                                                    (ihre Notizen werden nicht kopiert)
import fs from "node:fs";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const DEV_REF = "znfbintkkbzwzcsaqcit";
const PROD_REF = "vjambrgvikpsfcamxnrc";
const RUN = process.argv.includes("--ja");
// Datumsfelder (z. B. Fristen) als Text lassen – sonst könnte die Zeitzone einen Tag verschieben
pg.types.setTypeParser(1082, (v) => v);
const ERSATZ = (process.argv.find((a) => a.startsWith("--ersatz=")) ?? "").split("=")[1]?.toLowerCase() || null;

// Reihenfolge = Einfüge-Reihenfolge (Löschen umgekehrt). Fremdschlüssel werden während der Transaktion
// ohnehin nicht geprüft (replica), die Reihenfolge ist trotzdem sinnvoll.
const TABLES = [
  "pages", "page_versions", "page_access", "page_editors", "page_redirects", "page_change_requests",
  "it_tickets", "it_ticket_participants", "it_ticket_comments", "it_ticket_events", "it_ticket_files", "it_ticket_commits",
  "user_notes",
];
const BUCKETS = ["wiki-files", "ticket-files"];

// ---------- Eingaben ----------
// Passwörter kommen NICHT über eine Abfrage im Skript (die hat eingefügte Passwörter verfälscht),
// sondern über Linux' eigene verdeckte Eingabe `read -s` als Umgebungsvariablen – nur für dieses Fenster,
// nicht im Verlauf gespeichert. Siehe Anleitung oben bzw. README.
function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}
function refOf(uri) {
  const m = uri.match(/postgres(?:ql)?:\/\/postgres\.([a-z0-9]+)[:@]/) || uri.match(/@db\.([a-z0-9]+)\.supabase\.co/);
  return m?.[1] ?? null;
}
function fail(msg) { console.error(`\n✖ ${msg}`); process.exit(1); }

const env = readEnv("/opt/wich-intern/shared/.env");
const prodUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const prodSecret = env.SUPABASE_SECRET_KEY;
if (!prodUrl?.includes(PROD_REF) || !prodSecret) fail("In /opt/wich-intern/shared/.env steht nicht wich-prod (oder der geheime Schlüssel fehlt).");

const POOLER = "aws-0-eu-central-1.pooler.supabase.com:5432/postgres";
const devUri = process.env.DEV_DB_URI || `postgresql://postgres.${DEV_REF}@${POOLER}`;
const prodUri = process.env.PROD_DB_URI || `postgresql://postgres.${PROD_REF}@${POOLER}`;
const devPw = process.env.DEV_DB_PW;
const prodPw = process.env.PROD_DB_PW;
const devSecret = process.env.DEV_SECRET_KEY;
const missingVars = [["DEV_DB_PW", devPw], ["PROD_DB_PW", prodPw], ["DEV_SECRET_KEY", devSecret]].filter(([, v]) => !v).map(([k]) => k);
if (missingVars.length) {
  fail(`Es fehlen: ${missingVars.join(", ")}. Vorher im selben Fenster eingeben (unsichtbar):
   read -s -p "wich-dev Datenbank-Passwort: " DEV_DB_PW; echo
   read -s -p "wich-prod Datenbank-Passwort: " PROD_DB_PW; echo
   read -s -p "wich-dev Secret key: " DEV_SECRET_KEY; echo
   export DEV_DB_PW PROD_DB_PW DEV_SECRET_KEY`);
}
console.log(RUN ? "AUSFÜHREN – wich-prod wird geändert.\n" : "VORSCHAU – es wird nichts geändert (zum Ausführen: --ja).\n");
console.log(`Passwort-Längen (zur Kontrolle, nicht die Passwörter): wich-dev ${devPw.length}, wich-prod ${prodPw.length}, Secret key ${devSecret.length} Zeichen.`);

if (refOf(devUri) !== DEV_REF) fail(`Die wich-dev-Adresse gehört nicht zu wich-dev (${DEV_REF}).`);
if (refOf(prodUri) !== PROD_REF) fail(`Die wich-prod-Adresse gehört nicht zu wich-prod (${PROD_REF}).`);

const ssl = { rejectUnauthorized: false };
// Passwort sicher in die Adresse einsetzen (Sonderzeichen werden kodiert)
const withPw = (uri, pw) => uri.replace(/^(postgres(?:ql)?:\/\/[^:@/]+)(?::[^@]*)?@/, (_, user) => `${user}:${encodeURIComponent(pw)}@`);
const dev = new pg.Client({ connectionString: withPw(devUri, devPw), ssl });
const prod = new pg.Client({ connectionString: withPw(prodUri, prodPw), ssl });
try { await dev.connect(); } catch (e) { fail(`wich-dev: Verbindung fehlgeschlagen – ${e.message}`); }
try { await prod.connect(); } catch (e) { fail(`wich-prod: Verbindung fehlgeschlagen – ${e.message}`); }
console.log("\n✓ Verbunden mit wich-dev und wich-prod.\n");

// ---------- Personen übersetzen ----------
const devPeople = (await dev.query("select id::text, lower(email) as email, coalesce(full_name, email) as name from public.profiles")).rows;
const prodPeople = (await prod.query("select id::text, lower(email) as email from public.profiles")).rows;
const prodByEmail = new Map(prodPeople.map((p) => [p.email, p.id]));
const ersatzId = ERSATZ ? prodByEmail.get(ERSATZ) : null;
if (ERSATZ && !ersatzId) fail(`--ersatz: ${ERSATZ} hat in wich-prod kein Konto.`);

const idMap = new Map(); // dev-ID → prod-ID
const missing = new Map(); // dev-ID → Person ohne Konto in prod
for (const p of devPeople) {
  const target = prodByEmail.get(p.email);
  if (target) idMap.set(p.id, target);
  else missing.set(p.id, p);
}

// ---------- Daten lesen ----------
async function columnsOf(table) {
  const r = await prod.query(
    `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attgenerated <> '' as generated
       from pg_attribute a
      where a.attrelid = ('public.' || $1)::regclass and a.attnum > 0 and not a.attisdropped
      order by a.attnum`, [table]);
  return r.rows;
}
const data = {};
const usedMissing = new Set();
const idRegex = devPeople.length ? new RegExp(devPeople.map((p) => p.id).join("|"), "g") : null;

for (const t of TABLES) {
  const exists = (await prod.query("select to_regclass($1) as r", [`public.${t}`])).rows[0].r;
  const existsDev = (await dev.query("select to_regclass($1) as r", [`public.${t}`])).rows[0].r;
  if (!exists || !existsDev) { data[t] = null; continue; }
  const rows = (await dev.query(`select * from public.${t}`)).rows;
  const cols = (await columnsOf(t)).filter((c) => !c.generated);
  const prodCount = Number((await prod.query(`select count(*) from public.${t}`)).rows[0].count);
  data[t] = { rows, cols, prodCount };
  const text = JSON.stringify(rows);
  for (const id of text.match(idRegex) ?? []) if (missing.has(id)) usedMissing.add(id);
}

// Dateien
const devFiles = (await dev.query("select bucket_id, name, metadata->>'mimetype' as mime from storage.objects where bucket_id = any($1)", [BUCKETS])).rows;

// ---------- Übersicht ----------
console.log("Tabelle                     wich-dev   wich-prod jetzt");
for (const t of TABLES) {
  const d = data[t];
  console.log(`${t.padEnd(26)} ${d ? String(d.rows.length).padStart(8) : "    fehlt"}   ${d ? String(d.prodCount).padStart(8) : ""}`);
}
console.log(`${"Dateien (Speicher)".padEnd(26)} ${String(devFiles.length).padStart(8)}`);
console.log(`\nPersonen: ${idMap.size} in beiden Datenbanken gefunden (über die E-Mail).`);

if (usedMissing.size) {
  console.log(`\nIn den Daten kommen ${usedMissing.size} Person(en) vor, die in wich-prod KEIN Konto haben:`);
  for (const id of usedMissing) console.log(`   – ${missing.get(id).name} <${missing.get(id).email}>`);
  if (!ersatzId) {
    console.log("\nLösung: erst die Konten anlegen (npm run team:anlegen), oder mit --ersatz=<E-Mail> auf eine Person umschreiben.");
    if (RUN) fail("Abbruch – nichts geändert.");
  } else {
    console.log(`→ werden auf ${ERSATZ} umgeschrieben (ihre Notizen werden nicht kopiert).`);
  }
}

if (!RUN) {
  console.log("\nVorschau fertig. In wich-prod werden beim Ausführen die Tabellen oben erst geleert und dann mit den wich-dev-Daten gefüllt.");
  await dev.end(); await prod.end(); process.exit(0);
}

// ---------- Schreiben (eine Transaktion) ----------
const mapId = (id) => idMap.get(id) ?? (missing.has(id) ? ersatzId : id);
// Texte und Listen: Personen-IDs ersetzen. JSON-Felder werden unten als Ganzes behandelt.
const translate = (v) => {
  if (v === null || v === undefined || !idRegex) return v;
  if (typeof v === "string") return v.replace(idRegex, mapId);
  if (Array.isArray(v)) return v.map(translate);
  return v;
};

console.log("\nSchreibe in wich-prod …");
try {
  await prod.query("begin");
  await prod.query("set local session_replication_role = replica"); // keine Trigger, keine Fremdschlüssel-Prüfung während des Kopierens
  for (const t of [...TABLES].reverse()) if (data[t]) await prod.query(`delete from public.${t}`);

  for (const t of TABLES) {
    const d = data[t];
    if (!d || !d.rows.length) continue;
    let rows = d.rows;
    if (t === "user_notes") rows = rows.filter((r) => !missing.has(String(r.user_id)));
    const names = d.cols.map((c) => c.name).filter((n) => n in rows[0]);
    const isJson = new Set(d.cols.filter((c) => c.type === "json" || c.type === "jsonb").map((c) => c.name));
    const BATCH = 200;
    for (let i = 0; i < rows.length; i += BATCH) {
      const chunk = rows.slice(i, i + BATCH);
      const values = [];
      const tuples = chunk.map((row) => {
        const ph = names.map((n) => {
          let v = row[n];
          if (isJson.has(n) && v !== null && v !== undefined) v = translate(JSON.stringify(v));
          else v = translate(v);
          values.push(v);
          return `$${values.length}`;
        });
        return `(${ph.join(", ")})`;
      });
      await prod.query(
        `insert into public.${t} (${names.map((n) => `"${n}"`).join(", ")}) overriding system value values ${tuples.join(", ")}`,
        values,
      );
    }
    console.log(`   ✓ ${t}: ${rows.length}`);
  }

  // Zähler (automatische Nummern) hinter die höchste kopierte Nummer setzen
  const seqs = (await prod.query(
    `select c.relname as tbl, a.attname as col, pg_get_serial_sequence('public.' || c.relname, a.attname) as seq
       from pg_class c join pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace and c.relname = any($1) and a.attnum > 0
        and pg_get_serial_sequence('public.' || c.relname, a.attname) is not null`, [TABLES])).rows;
  for (const s of seqs) {
    await prod.query(`select setval($1, greatest(coalesce((select max("${s.col}") from public.${s.tbl}), 0), 1))`, [s.seq]);
  }
  await prod.query("commit");
  console.log("✓ Datenbank fertig (eine Transaktion).");
} catch (e) {
  await prod.query("rollback").catch(() => {});
  fail(`Fehler beim Schreiben – wich-prod ist UNVERÄNDERT. (${e.message})`);
}

// ---------- Dateien kopieren ----------
const devStore = createClient(`https://${DEV_REF}.supabase.co`, devSecret, { auth: { persistSession: false } });
const prodStore = createClient(prodUrl, prodSecret, { auth: { persistSession: false } });
let ok = 0;
const failed = [];
for (const f of devFiles) {
  const target = translate(f.name);
  const { data: blob, error: e1 } = await devStore.storage.from(f.bucket_id).download(f.name);
  if (e1) { failed.push(`${f.bucket_id}/${f.name}: ${e1.message}`); continue; }
  const { error: e2 } = await prodStore.storage.from(f.bucket_id).upload(target, blob, { upsert: true, contentType: f.mime || undefined });
  if (e2) { failed.push(`${f.bucket_id}/${f.name}: ${e2.message}`); continue; }
  ok++;
}
console.log(`✓ Dateien: ${ok} von ${devFiles.length} kopiert.`);
if (failed.length) { console.log("Nicht kopiert:"); for (const x of failed) console.log(`   – ${x}`); }

await dev.end(); await prod.end();
console.log("\nFertig. wich-dev wurde nicht verändert.");
