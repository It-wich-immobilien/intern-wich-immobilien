// Documentation updates from development → wiki, without the SQL Editor.
//
//   npm run doku:sync                 (newest file in ../doku-updates/)
//   npm run doku:sync -- 2026-11-18   (a specific update)
//
// Every page goes through the database function wiki_doc_sync():
//   aktualisiert / unverändert / neu angelegt  → done
//   KONFLIKT                                   → page was edited in the wiki; NOT overwritten,
//                                                 the update waits as a flagged suggestion in "Freigaben"
// Needs in web/.env: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY (admin laptop only).
import fs from "node:fs";
import path from "node:path";
import { loadSupabaseEnv, authHeaders } from "./env.mjs";

const { url: URL_, key: KEY } = loadSupabaseEnv();
const DIR = path.resolve(process.cwd(), "..", "doku-updates");

if (!fs.existsSync(DIR)) {
  console.error(`✖ Ordner fehlt: ${DIR}`);
  process.exit(1);
}

const wanted = process.argv[2];
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".json")).sort();
const file = wanted ? files.find((f) => f.startsWith(wanted)) : files[files.length - 1];
if (!file) {
  console.error(`✖ Kein Doku-Update gefunden${wanted ? ` für „${wanted}“` : ""} in doku-updates/`);
  process.exit(1);
}

const pages = JSON.parse(fs.readFileSync(path.join(DIR, file), "utf8"));
console.log(`Doku-Update ${file} – ${pages.length} Seiten\n`);

let conflicts = 0;
let errors = 0;
for (const p of pages) {
  const res = await fetch(`${URL_}/rest/v1/rpc/wiki_doc_sync`, {
    method: "POST",
    headers: { ...authHeaders(KEY), "Content-Type": "application/json" },
    body: JSON.stringify({
      p_path: p.path,
      p_title: p.title,
      p_md: p.content_md,
      p_parent_path: p.parent_path ?? null,
      p_view_roles: p.view_roles ?? ["everyone"],
    }),
  });
  if (!res.ok) {
    errors++;
    console.log(`  ✖ FEHLER ${p.path}: HTTP ${res.status} ${await res.text()}`);
    continue;
  }
  const result = await res.json();
  if (result.startsWith("KONFLIKT")) conflicts++;
  const icon = result.startsWith("KONFLIKT") ? "⚠" : result.startsWith("FEHLER") ? "✖" : "✔";
  console.log(`  ${icon} ${result}`);
}

console.log("");
if (conflicts) console.log(`⚠ ${conflicts} Konflikt(e): Wiki → Freigaben öffnen, beide Versionen vergleichen, entscheiden.`);
if (errors) console.log(`✖ ${errors} Fehler – Meldung oben prüfen.`);
if (!conflicts && !errors) console.log("✔ Alles übernommen.");
