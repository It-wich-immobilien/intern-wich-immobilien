// Refresh wich-dev: copy of wich-prod → wich-dev, ANONYMISED (every night, see below).
// The direction is fixed: source = wich-prod (only read), target = wich-dev (overwritten).
//
// What is copied (decision Caleb, 25.11.2026):
//  - Wiki: pages, versions, access, editors, redirects, suggestions + files "wiki-files" – unchanged
//    (company docs, no personal data).
//  - Tickets: WICH and IDEE unchanged (our development work). IT, AUF and BUG: structure, status, people, dates,
//    history stay; title, description, answers, comments and free text in the history are replaced.
//    Confidential tickets: all text replaced. Commits on the ticket: unchanged.
//  - NOT copied: ticket files, versions of AI tasks (it_ticket_versions), My notes, AI chats, notifications, log,
//    onOffice copy (wich-dev fetches that itself), accounts/roles (wich-dev keeps its own).
//  - People are matched by e-mail; anyone missing in wich-dev is rewritten to ERSATZ_EMAIL.
//  - What was in wich-dev in these tables (including test tickets) is replaced.
//  - Since 03.12.2026: a table that does not exist on wich-prod yet (e.g. page_translations before the go-live of
//    0051) is left alone in wich-dev. Before, it was emptied every night – the English wiki was gone each morning.
//
// Safety: checks both project IDs; one transaction in wich-dev (unchanged on error); no triggers while copying;
// wich-prod is only read. Without --ja only a preview.
//
// Secrets: /opt/wich-intern/shared/dev-auffrischen.env (chmod 600) with
//   DEV_DB_PW=…   PROD_DB_PW=…   DEV_SECRET_KEY=sb_secret_… (wich-dev, for the wiki files)
// The secret key of wich-prod comes from /opt/wich-intern/shared/.env.
//
// Run (as wich):  cd ~/umzug && node dev-auffrischen.mjs        → preview
//                 cd ~/umzug && node dev-auffrischen.mjs --ja   → run
// Every night (crontab of wich):
//   15 3 * * * cd /home/wich/umzug && /usr/bin/node dev-auffrischen.mjs --ja >> /opt/wich-intern/shared/dev-auffrischen.log 2>&1
import fs from "node:fs";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

pg.types.setTypeParser(1082, (v) => v); // date fields as text (no time zone shift)

const DEV_REF = "znfbintkkbzwzcsaqcit";
const PROD_REF = "vjambrgvikpsfcamxnrc";
const POOLER = "aws-0-eu-central-1.pooler.supabase.com:5432/postgres";
const ERSATZ_EMAIL = "james@wich-immobilien.de";
const RUN = process.argv.includes("--ja");
const KEEP_SERIES = new Set(["WICH", "IDEE"]); // these tickets stay unchanged
const KEEP_EVENT_KINDS = new Set(["created", "status", "priority", "deleted", "restored", "converted"]);

const TABLES = [
  "pages", "page_translations", "page_versions", "page_access", "page_editors", "page_redirects", "page_change_requests",
  "it_tickets", "it_ticket_participants", "it_ticket_comments", "it_ticket_events", "it_ticket_commits",
];
const CLEAR_ONLY = ["it_ticket_files", "notifications"]; // empty in wich-dev (files are not copied; notifications would otherwise point to old test tickets)
const BUCKET = "wiki-files";

const log = (m) => console.log(`[${new Date().toLocaleString("de-DE", { timeZone: "Europe/Berlin" })}] ${m}`);
function fail(msg) { console.error(`✖ ${msg}`); process.exit(1); }
function readEnv(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}

// ---------- Settings ----------
const appEnv = readEnv("/opt/wich-intern/shared/.env");
const secrets = { ...readEnv("/opt/wich-intern/shared/dev-auffrischen.env"), ...process.env };
const prodUrl = appEnv.NEXT_PUBLIC_SUPABASE_URL;
const prodSecret = appEnv.SUPABASE_SECRET_KEY;
if (!prodUrl?.includes(PROD_REF) || !prodSecret) fail("/opt/wich-intern/shared/.env zeigt nicht auf wich-prod.");
const missing = ["DEV_DB_PW", "PROD_DB_PW", "DEV_SECRET_KEY"].filter((k) => !secrets[k]);
if (missing.length) fail(`Es fehlt in /opt/wich-intern/shared/dev-auffrischen.env: ${missing.join(", ")}`);

const uri = (ref, pw) => `postgresql://postgres.${ref}:${encodeURIComponent(pw)}@${POOLER}`;
const ssl = { rejectUnauthorized: false };
const prod = new pg.Client({ connectionString: uri(PROD_REF, secrets.PROD_DB_PW), ssl }); // source (read only)
const dev = new pg.Client({ connectionString: uri(DEV_REF, secrets.DEV_DB_PW), ssl });    // target

log(RUN ? "wich-dev auffrischen (prod → dev, anonymisiert) – AUSFÜHREN" : "wich-dev auffrischen – VORSCHAU (nichts wird geändert, ausführen mit --ja)");
try { await prod.connect(); } catch (e) { fail(`wich-prod: Verbindung fehlgeschlagen – ${e.message}`); }
try { await dev.connect(); } catch (e) { fail(`wich-dev: Verbindung fehlgeschlagen – ${e.message}`); }
await prod.query("set default_transaction_read_only = on"); // the source is guaranteed not to change

// ---------- Map people (prod ID → dev ID via e-mail) ----------
const prodPeople = (await prod.query("select id::text, lower(email) as email from public.profiles")).rows;
const devPeople = (await dev.query("select id::text, lower(email) as email from public.profiles")).rows;
const devByEmail = new Map(devPeople.map((p) => [p.email, p.id]));
const ersatzId = devByEmail.get(ERSATZ_EMAIL);
if (!ersatzId) fail(`${ERSATZ_EMAIL} hat in wich-dev kein Konto.`);
const idMap = new Map();
const notInDev = [];
for (const p of prodPeople) {
  const t = devByEmail.get(p.email);
  if (t) idMap.set(p.id, t);
  else { idMap.set(p.id, ersatzId); notInDev.push(p.email); }
}
const idRegex = prodPeople.length ? new RegExp(prodPeople.map((p) => p.id).join("|"), "g") : null;
const mapIds = (v) => {
  if (v === null || v === undefined || !idRegex) return v;
  if (typeof v === "string") return v.replace(idRegex, (id) => idMap.get(id));
  if (Array.isArray(v)) return v.map(mapIds);
  return v;
};

// ---------- Read ----------
async function columnsOf(client, table) {
  const r = await client.query(
    `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, a.attgenerated <> '' as generated
       from pg_attribute a
      where a.attrelid = ('public.' || $1)::regclass and a.attnum > 0 and not a.attisdropped
      order by a.attnum`, [table]);
  return r.rows;
}
const exists = async (client, t) => (await client.query("select to_regclass($1) as r", [`public.${t}`])).rows[0].r !== null;

const data = {};
for (const t of TABLES) {
  if (!(await exists(prod, t)) || !(await exists(dev, t))) { data[t] = null; continue; }
  const rows = (await prod.query(`select * from public.${t}`)).rows;
  const devCols = (await columnsOf(dev, t)).filter((c) => !c.generated);
  data[t] = { rows, cols: devCols };
}

// ---------- Anonymise ----------
const tickets = data.it_tickets?.rows ?? [];
const keepTicket = new Map(tickets.map((t) => [t.id, KEEP_SERIES.has(t.series) && !t.confidential]));
const label = (t) => `${t.key ?? t.series} (anonymisiert)`;
let anonTickets = 0, anonComments = 0, anonEvents = 0;
for (const t of tickets) {
  if (keepTicket.get(t.id)) continue;
  anonTickets++;
  t.title = label(t);
  if ("description" in t) t.description = t.description ? "Text entfernt (anonymisierte Kopie aus wich-prod)." : t.description;
  if ("answers" in t && t.answers) t.answers = Array.isArray(t.answers) ? [] : {};
  // solution memory (0041): cause/solution can contain names or details
  if ("cause" in t && t.cause) t.cause = "Text entfernt (anonymisierte Kopie aus wich-prod).";
  if ("solution" in t && t.solution) t.solution = "Lösung entfernt (anonymisierte Kopie aus wich-prod).";
  // AI team (0049): details and questions of a marketing task can contain customer data; versions are not copied
  if ("route_details" in t && t.route_details) t.route_details = {};
  if ("route_question" in t && t.route_question) t.route_question = "Text entfernt (anonymisierte Kopie aus wich-prod).";
}
for (const c of data.it_ticket_comments?.rows ?? []) {
  if (keepTicket.get(c.ticket_id)) continue;
  anonComments++;
  c.body = "Kommentar entfernt (anonymisierte Kopie aus wich-prod).";
}
for (const e of data.it_ticket_events?.rows ?? []) {
  if (keepTicket.get(e.ticket_id) || KEEP_EVENT_KINDS.has(e.kind)) continue;
  // assignee/reviewer changes contain person IDs – those are mapped; other free text is removed
  const isId = (v) => typeof v === "string" && /^[0-9a-f-]{36}$/.test(v);
  if (e.old_value && !isId(e.old_value)) { e.old_value = "–"; anonEvents++; }
  if (e.new_value && !isId(e.new_value)) { e.new_value = "–"; anonEvents++; }
}

// ---------- Overview ----------
const prodFiles = (await prod.query("select name, metadata->>'mimetype' as mime, (metadata->>'size')::bigint as size from storage.objects where bucket_id = $1", [BUCKET])).rows;
for (const t of TABLES) log(`${t.padEnd(24)} ${data[t] ? String(data[t].rows.length).padStart(6) : "  fehlt in prod – bleibt in dev"}`);
log(`Wiki-Dateien: ${prodFiles.length} · anonymisiert: ${anonTickets} Tickets, ${anonComments} Kommentare, ${anonEvents} Verlaufs-Texte`);
if (notInDev.length) log(`In wich-dev ohne Konto (→ ${ERSATZ_EMAIL}): ${notInDev.join(", ")}`);
if (!RUN) { await prod.end(); await dev.end(); log("Vorschau fertig."); process.exit(0); }

// ---------- Write to wich-dev (one transaction) ----------
try {
  await dev.query("begin");
  await dev.query("set local session_replication_role = replica");
  // Only empty what gets replaced: tables missing on wich-prod (data[t] === null) keep their wich-dev rows
  const replaced = TABLES.filter((t) => data[t] !== null);
  for (const t of [...replaced, ...CLEAR_ONLY].reverse()) if (await exists(dev, t)) await dev.query(`delete from public.${t}`);
  for (const t of TABLES) {
    const d = data[t];
    if (!d || !d.rows.length) continue;
    const names = d.cols.map((c) => c.name).filter((n) => n in d.rows[0]);
    const isJson = new Set(d.cols.filter((c) => c.type === "json" || c.type === "jsonb").map((c) => c.name));
    for (let i = 0; i < d.rows.length; i += 200) {
      const chunk = d.rows.slice(i, i + 200);
      const values = [];
      const tuples = chunk.map((row) => `(${names.map((n) => {
        let v = row[n];
        v = isJson.has(n) && v !== null && v !== undefined ? mapIds(JSON.stringify(v)) : mapIds(v);
        values.push(v);
        return `$${values.length}`;
      }).join(", ")})`);
      await dev.query(`insert into public.${t} (${names.map((n) => `"${n}"`).join(", ")}) overriding system value values ${tuples.join(", ")}`, values);
    }
  }
  const seqs = (await dev.query(
    `select c.relname as tbl, a.attname as col, pg_get_serial_sequence('public.' || c.relname, a.attname) as seq
       from pg_class c join pg_attribute a on a.attrelid = c.oid
      where c.relnamespace = 'public'::regnamespace and c.relname = any($1) and a.attnum > 0 and not a.attisdropped
        and pg_get_serial_sequence('public.' || c.relname, a.attname) is not null`, [TABLES])).rows;
  for (const s of seqs) await dev.query(`select setval($1, greatest(coalesce((select max("${s.col}") from public.${s.tbl}), 0), 1))`, [s.seq]);
  await dev.query("commit");
  log("✓ Datenbank wich-dev aufgefrischt.");
} catch (e) {
  await dev.query("rollback").catch(() => {});
  fail(`Fehler – wich-dev ist UNVERÄNDERT. (${e.message})`);
}

// ---------- Wiki files (only new or changed) ----------
const devFiles = new Map((await dev.query("select name, (metadata->>'size')::bigint as size from storage.objects where bucket_id = $1", [BUCKET])).rows.map((f) => [f.name, Number(f.size)]));
const prodStore = createClient(prodUrl, prodSecret, { auth: { persistSession: false } });
const devStore = createClient(`https://${DEV_REF}.supabase.co`, secrets.DEV_SECRET_KEY, { auth: { persistSession: false } });
let copied = 0;
const failed = [];
for (const f of prodFiles) {
  const target = mapIds(f.name);
  if (devFiles.get(target) === Number(f.size)) continue;
  const { data: blob, error: e1 } = await prodStore.storage.from(BUCKET).download(f.name);
  if (e1) { failed.push(`${f.name}: ${e1.message}`); continue; }
  const { error: e2 } = await devStore.storage.from(BUCKET).upload(target, blob, { upsert: true, contentType: f.mime || undefined });
  if (e2) { failed.push(`${f.name}: ${e2.message}`); continue; }
  copied++;
}
log(`✓ Wiki-Dateien: ${copied} neu/geändert kopiert${failed.length ? `, ${failed.length} fehlgeschlagen: ${failed.join("; ")}` : ""}.`);
await prod.end(); await dev.end();
log("Fertig. wich-prod wurde nur gelesen.");
