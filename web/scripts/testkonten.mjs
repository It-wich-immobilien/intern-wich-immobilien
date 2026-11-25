// Legt Testkonten je Rolle an (nur in wich-dev!): „Test Vertrieb“, „Test Backoffice“ …
// Erfundene Namen, E-Mail-Adressen auf .test (kommen nie an), Anmeldung gesperrt –
// die Konten sind nur für „Ansicht als …“ und später als Empfänger von Testaufgaben gedacht.
// Mehrfach ausführen ist ungefährlich: vorhandene Konten werden nur aktualisiert.
//
//   npm run testkonten
import crypto from "node:crypto";
import { loadSupabaseEnv, authHeaders } from "./env.mjs";

const DEV_REF = "znfbintkkbzwzcsaqcit"; // wich-dev
const { url: URL_, key: KEY } = loadSupabaseEnv();
if (!URL_.includes(DEV_REF)) {
  console.error("✖ Abgebrochen: Testkonten nur in wich-dev anlegen. (Die Projekt-URL ist nicht wich-dev.)");
  process.exit(1);
}

const ACCOUNTS = [
  { slug: "geschaeftsfuehrung", name: "Test Geschäftsführung", roles: ["management"] },
  { slug: "marketing", name: "Test Marketing", roles: ["marketing"] },
  { slug: "akquise", name: "Test Akquise", roles: ["akquise"] },
  { slug: "vertrieb", name: "Test Vertrieb", roles: ["sales"] },
  { slug: "backoffice", name: "Test Backoffice", roles: ["office"] },
  { slug: "finanzen", name: "Test Finanzen", roles: ["finance"] },
  { slug: "personal", name: "Test Personal", roles: ["hr"] },
];

const H = { ...authHeaders(KEY), "Content-Type": "application/json" };

async function call(method, path, body, extra = {}) {
  const res = await fetch(`${URL_}${path}`, { method, headers: { ...H, ...extra }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

for (const a of ACCOUNTS) {
  const email = `test.${a.slug}@wich-intern.test`;
  // 1) Konto anlegen (Passwort zufällig, wird nirgends angezeigt; Anmeldung gesperrt)
  let id;
  const created = await call("POST", "/auth/v1/admin/users", {
    email,
    password: crypto.randomBytes(24).toString("base64url"),
    email_confirm: true,
    ban_duration: "876000h",
    user_metadata: { test_account: true },
  });
  if (created.ok) {
    id = created.data.id;
  } else {
    const found = await call("GET", `/rest/v1/profiles?select=id&email=eq.${encodeURIComponent(email)}`);
    id = found.data?.[0]?.id;
    if (!id) {
      console.error(`✖ ${a.name}: konnte nicht angelegt werden (Status ${created.status}).`);
      continue;
    }
  }
  // 2) Profil: Name + Testkonto
  const prof = await call("PATCH", `/rest/v1/profiles?id=eq.${id}`, { full_name: a.name, is_test: true }, { Prefer: "return=minimal" });
  // 3) Rollen
  const roles = await call(
    "POST",
    "/rest/v1/user_roles?on_conflict=user_id,role",
    a.roles.map((role) => ({ user_id: id, role })),
    { Prefer: "resolution=ignore-duplicates,return=minimal" },
  );
  if (!prof.ok || !roles.ok) {
    console.error(`✖ ${a.name}: Profil/Rollen nicht gespeichert (Status ${prof.status}/${roles.status}).`);
    continue;
  }
  console.log(`✓ ${a.name}  (${email})  ${created.ok ? "neu" : "aktualisiert"}`);
}
console.log("\nFertig. Zu finden unter Admin → Personen (gelb markiert: Testkonto).");
