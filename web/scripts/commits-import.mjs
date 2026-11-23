// Einmalig (oder bei Bedarf): alte Commits aus dem lokalen Git-Verlauf an die Tickets hängen.
// Liest `git log` aller Branches, sucht Ticketnummern (WICH-3, WICH-3.6, IT-12, AUF-4, IDEE-2) in der ERSTEN ZEILE
// der Nachricht und speichert sie in it_ticket_commits (wie /api/github). Doppelte werden übersprungen.
//   npm run commits:import              neue dazu (mehrfach ausführen ist ok)
//   npm run commits:import -- --neu     alle Verknüpfungen löschen und neu einlesen (nach einer Regeländerung)
import { execFileSync } from "node:child_process";
import { loadSupabaseEnv, authHeaders } from "./env.mjs";

const { url: URL_, key: KEY } = loadSupabaseEnv();
const H = { ...authHeaders(KEY), "Content-Type": "application/json" };
const KEYRE = /(?<![A-Za-z0-9])(?:WICH|IT|AUF|IDEE)-\d+(?:\.\d+)?(?!\d)/g;

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

// GitHub-Adresse des Repos (für Links), z. B. https://github.com/firma/repo
let repo = null;
try {
  const remote = git("remote", "get-url", "origin").trim();
  const m = remote.match(/github\.com[:/](.+?)(?:\.git)?$/);
  if (m) repo = m[1];
} catch { /* kein origin – dann ohne Links */ }

const raw = git("log", "--all", "--format=%H%x1f%an%x1f%aI%x1f%B%x1e");
const commits = raw.split("\x1e").map((s) => s.trim()).filter(Boolean).map((s) => {
  const [sha, author, date, ...msg] = s.split("\x1f");
  return { sha, author, date, message: msg.join("\x1f").trim() };
});

const res = await fetch(`${URL_}/rest/v1/it_tickets?select=id,key&deleted_at=is.null`, { headers: H });
if (!res.ok) { console.error("✖ Tickets lesen:", res.status, await res.text()); process.exit(1); }
const idByKey = new Map((await res.json()).map((t) => [t.key, t.id]));

const rows = [];
for (const c of commits) {
  const subject = c.message.split("\n")[0]; // nur die erste Zeile zählt
  for (const k of new Set(subject.match(KEYRE) ?? [])) {
    if (!idByKey.has(k)) continue;
    rows.push({
      ticket_id: idByKey.get(k),
      sha: c.sha,
      message: c.message.slice(0, 2000),
      author: c.author || null,
      url: repo ? `https://github.com/${repo}/commit/${c.sha}` : null,
      repo,
      branch: null,
      committed_at: c.date || null,
    });
  }
}
console.log(`Commits gelesen: ${commits.length} · Verknüpfungen mit Tickets: ${rows.length}`);

if (process.argv.includes("--neu")) {
  const d = await fetch(`${URL_}/rest/v1/it_ticket_commits?id=not.is.null`, { method: "DELETE", headers: { ...H, Prefer: "return=minimal" } });
  if (!d.ok) { console.error("✖ Löschen:", d.status, await d.text()); process.exit(1); }
  console.log("Alte Verknüpfungen gelöscht.");
}
for (let i = 0; i < rows.length; i += 200) {
  const r = await fetch(`${URL_}/rest/v1/it_ticket_commits?on_conflict=ticket_id,sha`, {
    method: "POST",
    headers: { ...H, Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify(rows.slice(i, i + 200)),
  });
  if (!r.ok) { console.error("✖ Speichern:", r.status, await r.text()); process.exit(1); }
}
console.log("Fertig. Die Commits stehen jetzt im Verlauf der Tickets.");
