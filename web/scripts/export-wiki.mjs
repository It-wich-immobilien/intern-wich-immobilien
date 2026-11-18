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
// Confidential pages (not visible to "everyone" or "admin", e.g. Finanzen, Personal,
// Geschäftsführung) are NOT exported.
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
  return md.replace(/\]\(\/wiki\/([^)\s#]+)(#[^)\s]*)?\)/g, (_, target, anchor = "") => {
    let rel = path.posix.relative(fromDir, `${target}.md`);
    if (!rel.startsWith(".")) rel = `./${rel}`;
    return `](${rel}${anchor})`;
  });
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
  get("pages", "select=id,parent_id,path,title,content_md,status,position,created_by,page_access(role,user_id),page_editors(role)&order=path"),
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

const isExportable = (p) => p.page_access.some((a) => a.role === "everyone" || a.role === "admin");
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
  fs.writeFileSync(file, front + rewriteLinks(p.content_md, p.path) + "\n");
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
if (skipped.length) console.log(`  ${skipped.length} ausgelassen (vertraulich oder Entwurf): ${skipped.map((p) => p.path).join(", ")}`);
console.log("  Jetzt: Änderungen in VS Code prüfen → committen → pushen.");
