// Legt für die echten Kolleg:innen Platzhalter-Konten an – Name + E-Mail aus onOffice,
// verknüpft mit ihrem onOffice-Benutzer. Anmelden ist gesperrt, bis ein Admin in
// Admin → Personen „Zugang freischalten“ klickt (dann setzen sie ihr Passwort über „Passwort vergessen“).
// Wer schon ein Konto hat (gleiche E-Mail), wird nur mit seinem onOffice-Benutzer verknüpft.
// Es werden KEINE E-Mails verschickt.
//
//   npm run team:anlegen          → zeigt nur, was passieren würde
//   npm run team:anlegen -- --ja  → führt es aus
import crypto from "node:crypto";
import { loadSupabaseEnv, authHeaders } from "./env.mjs";
import { GET, onoffice } from "./onoffice.mjs";

const run = process.argv.includes("--ja");
const { url: URL_, key: KEY } = loadSupabaseEnv();
const H = { ...authHeaders(KEY), "Content-Type": "application/json" };
async function call(method, path, body, extra = {}) {
  const res = await fetch(`${URL_}${path}`, { method, headers: { ...H, ...extra }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

const d = await onoffice(GET, "users");
const users = (d.records ?? [])
  .map((r) => r.elements ?? {})
  .filter((u) => !/deaktiviert|gesperrt/i.test(String(u.online ?? "")));
const { data: profiles } = await call("GET", "/rest/v1/profiles?select=id,email,full_name,onoffice_user_id");
const byEmail = new Map((profiles ?? []).map((p) => [String(p.email).toLowerCase(), p]));

console.log(run ? "Führe aus …\n" : "Vorschau (nichts wird geändert – zum Ausführen: npm run team:anlegen -- --ja)\n");
for (const u of users) {
  const name = [u.firstname, u.lastname].filter(Boolean).join(" ") || u.username;
  const email = String(u.email ?? "").trim().toLowerCase();
  const ooId = String(u.id);
  if (!email) {
    console.log(`–  ${name}: keine E-Mail in onOffice – übersprungen`);
    continue;
  }
  const existing = byEmail.get(email);
  if (existing) {
    if (existing.onoffice_user_id === ooId) {
      console.log(`✓  ${name}: hat schon ein Konto, ist verknüpft`);
      continue;
    }
    console.log(`↔  ${name}: hat schon ein Konto → mit onOffice-Benutzer ${ooId} verknüpfen`);
    if (run) await call("PATCH", `/rest/v1/profiles?id=eq.${existing.id}`, { onoffice_user_id: ooId }, { Prefer: "return=minimal" });
    continue;
  }
  console.log(`＋ ${name} (${email}): Platzhalter-Konto anlegen, onOffice ${ooId}, Anmeldung gesperrt`);
  if (!run) continue;
  const created = await call("POST", "/auth/v1/admin/users", {
    email,
    password: crypto.randomBytes(24).toString("base64url"), // nirgends angezeigt; die Person setzt später ihr eigenes
    email_confirm: true,
    ban_duration: "876000h",
    user_metadata: { full_name: name },
  });
  if (!created.ok) {
    console.log(`   ✖ konnte nicht angelegt werden (Status ${created.status})`);
    continue;
  }
  const r = await call(
    "PATCH",
    `/rest/v1/profiles?id=eq.${created.data.id}`,
    { full_name: name, is_placeholder: true, onoffice_user_id: ooId },
    { Prefer: "return=minimal" },
  );
  console.log(r.ok ? "   ✓ angelegt" : `   ✖ Profil nicht gespeichert (Status ${r.status})`);
}
console.log(run ? "\nFertig. Rollen vergeben: Admin → Personen." : "");
