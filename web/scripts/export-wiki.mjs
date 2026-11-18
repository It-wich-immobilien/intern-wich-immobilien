// Wiki → Git backup.
// Writes every wiki page as a Markdown file into ../docs (one file per page, folders = page tree),
// so GitHub keeps a readable copy with full history.
//
//   npm run wiki:export        (from the web/ folder)
//
// Needs in web/.env:  NEXT_PUBLIC_SUPABASE_URL  and  SUPABASE_SECRET_KEY  (sb_secret_…)
// The secret key bypasses all access rules – it stays ONLY on the admin's laptop and in the
// password manager, never in the app code and never with NEXT_PUBLIC_.
//
// Confidential pages (🔒 areas, or not visible to "everyone"/"admin", e.g. Finanzen, Personal,
// Geschäftsführung) are NOT exported – and their names are never printed.
// Images / PDFs used in exported pages are copied to docs/bilder/wiki/.
import fs from "node:fs";
import path from "node:path";
import { loadSupabaseEnv, authHeaders } from "./env.mjs";

const { url: URL_, key: KEY } = loadSupabaseEnv();
const OUT = path.resolve(process.cwd(), "..", "docs");


async function get(table, query) {
  const res = await fetch(`${URL_}/rest/v1/${table}?${query}`, { headers: authHeaders(KEY) });
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status} ${await res.text()}`);
  return res.json();
}

function yaml(value) {
  return JSON.stringify(value ?? "");
}

// /wiki/a/b → relative link to a/b.md from the current file
function rewriteLinks(md, fromPath) {
  const fromDir = path.posix.dirname(fromPath);
  return md.replace(/\]\(\/wiki\/(?!datei\/)([^)\s#]+)(#[^)\s]*)?\)/g, (_, target, anchor = "") => {
    let rel = path.posix.relative(fromDir, `${target}.md`);
    if (!rel.startsWith(".")) rel = `./${rel}`;
    return `](${rel}${anchor})`;
  });
}

// Uploaded images / PDFs (/wiki/datei/<page>/<file>) → downloaded to docs/bilder/wiki/<page>/<file>,
// links point to the local copy. Files never change, so existing copies are kept.
const fileProblems = [];
async function downloadFile(name, target) {
  if (fs.existsSync(target)) return true;
  const u = `${URL_}/storage/v1/object/wiki-files/${name}`;
  let res = await fetch(u, { headers: { apikey: KEY } });
  if (!res.ok) res = await fetch(u, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!res.ok) return false;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
  return true;
}
async function exportFiles(md, fromPath) {
  const names = [...new Set((md.match(/\/wiki\/datei\/[0-9a-f-]{36}\/[0-9a-f-]{36}(?:\.drawing)?\.[a-z]+/g) ?? []))];
  for (const link of names) {
    const name = link.slice("/wiki/datei/".length);
    const target = path.join(OUT, "bilder", "wiki", name);
    if (!(await downloadFile(name, target))) {
      fileProblems.push(`${fromPath}: ${name}`);
      continue;
    }
    let rel = path.posix.relative(path.posix.dirname(fromPath), `bilder/wiki/${name}`);
    if (!rel.startsWith(".")) rel = `./${rel}`;
    md = md.split(link).join(rel);
  }
  return md;
}

function removeMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "bilder") continue; // images are kept
      removeMarkdownFiles(full);
      if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
    } else if (entry.name.endsWith(".md")) {
      fs.unlinkSync(full);
    }
  }
}

const [pages, versions, profiles] = await Promise.all([
  get("pages", "select=id,parent_id,path,title,content_md,status,position,created_by,confidential,page_access(role,user_id),page_editors(role)&order=path"),
  get("page_versions", "select=page_id,version,created_by,created_at&order=page_id,version"),
  get("profiles", "select=id,full_name,email"),
]);

const nameOf = new Map(profiles.map((p) => [p.id, p.full_name || p.email]));
const who = (id) => (id ? nameOf.get(id) ?? id : "System / Doku-Update");
const byPage = new Map();
for (const v of versions) {
  if (!byPage.has(v.page_id)) byPage.set(v.page_id, []);
  byPage.get(v.page_id).push(v);
}

// Vertrauliche Bereiche (Seite oder eine Seite darüber ist vertraulich) werden NIE exportiert.
const pageById = new Map(pages.map((p) => [p.id, p]));
const inVault = (p) => {
  for (let cur = p, depth = 0; cur && depth < 50; cur = pageById.get(cur.parent_id), depth++) {
    if (cur.confidential) return true;
  }
  return false;
};
const isExportable = (p) =>
  !inVault(p) && p.page_access.some((a) => a.role === "everyone" || a.role === "admin");
const exported = pages.filter((p) => p.status === "published" && isExportable(p));
const skipped = pages.filter((p) => !exported.includes(p));
const exportedIds = new Set(exported.map((p) => p.id));

removeMarkdownFiles(OUT);
fs.mkdirSync(OUT, { recursive: true });
const today = new Date().toISOString().slice(0, 10);

for (const p of exported) {
  const vs = byPage.get(p.id) ?? [];
  const first = vs[0];
  const last = vs[vs.length - 1];
  const front = [
    "---",
    `titel: ${yaml(p.title)}`,
    `pfad: ${yaml("/wiki/" + p.path)}`,
    `sichtbar_fuer: ${yaml(p.page_access.map((a) => a.role ?? "einzelne Person").join(", "))}`,
    `bearbeiter_rollen: ${yaml(p.page_editors.map((e) => e.role).join(", "))}`,
    `erstellt_von: ${yaml(who(p.created_by ?? first?.created_by))}`,
    `erstellt_am: ${yaml(first?.created_at?.slice(0, 10))}`,
    `zuletzt_geaendert_von: ${yaml(who(last?.created_by))}`,
    `zuletzt_geaendert_am: ${yaml(last?.created_at?.slice(0, 10))}`,
    `version: ${last?.version ?? 1}`,
    `exportiert_am: ${yaml(today)}`,
    "---",
    "",
    `> Automatischer Export aus dem Wiki (Wich Intern). **Nicht hier bearbeiten** – Änderungen bitte im Wiki.`,
    "",
    `# ${p.title}`,
    "",
  ].join("\n");
  const file = path.join(OUT, `${p.path}.md`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, front + rewriteLinks(await exportFiles(p.content_md, p.path), p.path) + "\n");
}

// Index: page tree as nested list
const children = new Map();
for (const p of exported) {
  const parent = p.parent_id && exportedIds.has(p.parent_id) ? p.parent_id : null;
  if (!children.has(parent)) children.set(parent, []);
  children.get(parent).push(p);
}
const lines = [];
const walk = (parent, depth) => {
  for (const p of (children.get(parent) ?? []).sort((a, b) => a.position - b.position || a.title.localeCompare(b.title, "de"))) {
    lines.push(`${"  ".repeat(depth)}- [${p.title}](./${p.path}.md)`);
    walk(p.id, depth + 1);
  }
};
walk(null, 0);
fs.writeFileSync(
  path.join(OUT, "README.md"),
  [
    "# Wich Intern – Wiki-Export",
    "",
    `Automatischer Export aus dem Wiki am ${today}. **Quelle ist das Wiki in der App** – hier nichts bearbeiten.`,
    "Vertrauliche Bereiche (Geschäftsführung, Finanzen, Personal) werden nicht exportiert.",
    "",
    "## Seitenbaum",
    "",
    ...lines,
    "",
  ].join("\n")
);

console.log(`✔ ${exported.length} Seiten nach docs/ exportiert`);
// Names of pages in confidential areas are never printed – only how many there are.
const skippedVault = skipped.filter(inVault);
const skippedOther = skipped.filter((p) => !inVault(p));
if (skippedOther.length) console.log(`  ${skippedOther.length} ausgelassen (nur bestimmte Rollen oder Entwurf): ${skippedOther.map((p) => p.path).join(", ")}`);
if (skippedVault.length) console.log(`  ${skippedVault.length} in vertraulichen Bereichen 🔒 ausgelassen`);
if (fileProblems.length) console.log(`⚠ ${fileProblems.length} Datei(en) nicht heruntergeladen (Link bleibt): ${fileProblems.join(", ")}`);
console.log("  Jetzt: Änderungen in VS Code prüfen → committen → pushen.");
