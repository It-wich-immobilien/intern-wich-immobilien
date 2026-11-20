// Löscht alle Testkonten („Test Vertrieb“ …) – und die Tickets/Aufgaben, an denen NUR Testkonten
// beteiligt waren. Tickets mit echten Personen bleiben (dort steht dann „–“ statt der Testperson).
// Das Admin-Protokoll bleibt unverändert.
//
//   npm run testkonten:loeschen          → zeigt nur, was gelöscht würde
//   npm run testkonten:loeschen -- --ja  → löscht
import { loadSupabaseEnv, authHeaders } from "./env.mjs";

const run = process.argv.includes("--ja");
const { url: URL_, key: KEY } = loadSupabaseEnv();
const H = { ...authHeaders(KEY), "Content-Type": "application/json" };
async function call(method, path, extra = {}) {
  const res = await fetch(`${URL_}${path}`, { method, headers: { ...H, ...extra } });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

const { data: tests } = await call("GET", "/rest/v1/profiles?select=id,full_name,email&is_test=eq.true");
const testIds = new Set((tests ?? []).map((t) => t.id));
if (!testIds.size) {
  console.log("Keine Testkonten vorhanden.");
  process.exit(0);
}
const { data: tickets } = await call("GET", "/rest/v1/it_tickets?select=id,key,title,parent_id,reporter,assignee,reviewer");
const { data: parts } = await call("GET", "/rest/v1/it_ticket_participants?select=ticket_id,user_id");
const people = new Map();
for (const t of tickets ?? []) people.set(t.id, [t.reporter, t.assignee, t.reviewer].filter(Boolean));
for (const p of parts ?? []) people.get(p.ticket_id)?.push(p.user_id);
// only test accounts involved
const del = new Set((tickets ?? []).filter((t) => { const ps = people.get(t.id) ?? []; return ps.length > 0 && ps.every((id) => testIds.has(id)); }).map((t) => t.id));
// a main ticket can only go if all its sub-tickets go too
for (const t of tickets ?? []) if (t.parent_id && !del.has(t.id)) del.delete(t.parent_id);

console.log(run ? "Lösche …\n" : "Vorschau (nichts wird gelöscht – zum Ausführen: npm run testkonten:loeschen -- --ja)\n");
console.log(`Testkonten (${testIds.size}):`);
for (const t of tests) console.log(`   ${t.full_name ?? t.email}`);
console.log(`Tickets/Aufgaben nur mit Testkonten (${del.size}):`);
for (const t of (tickets ?? []).filter((x) => del.has(x.id))) console.log(`   ${t.key} ${t.title}`);
if (!run) process.exit(0);

const ordered = [...(tickets ?? []).filter((t) => del.has(t.id) && t.parent_id), ...(tickets ?? []).filter((t) => del.has(t.id) && !t.parent_id)];
for (const t of ordered) {
  const r = await call("DELETE", `/rest/v1/it_tickets?id=eq.${t.id}`, { Prefer: "return=minimal" });
  if (!r.ok) console.log(`   ✖ ${t.key} nicht gelöscht (Status ${r.status})`);
}
for (const t of tests) {
  const r = await call("DELETE", `/auth/v1/admin/users/${t.id}`);
  console.log(r.ok ? `   ✓ ${t.full_name ?? t.email} gelöscht` : `   ✖ ${t.full_name ?? t.email} (Status ${r.status})`);
}
console.log("\nFertig.");
