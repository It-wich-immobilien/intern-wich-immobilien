// Daily Stand-up der KI-Assistenten (WICH-6.7): jeder Agent berichtet kurz in der Ich-Form –
//   erledigt (seit dem letzten automatischen Stand-up) · offen · als Nächstes.
// Automatisch jeden Tag ab 9:00 deutscher Zeit (aus /api/cron), dazwischen per „Status abrufen“ (Admins).
// Grundlage: nur agentFacts() – Protokoll + Ticket-Status, keine Gesprächsinhalte. Die KI formuliert nur;
// klappt das nicht, entsteht ein einfacher Bericht direkt aus den Zahlen.
// Läuft mit dem Secret Key: Aufrufer prüfen vorher die Rechte (Cron-Secret bzw. Admin + Authenticator).
import { serviceClient } from "@/lib/supabase/service";
import { AGENT_IDS, AGENTS, type AgentId } from "@/lib/ai/agents";
import { agentFacts, type AgentFacts } from "@/lib/ai/agentFacts";
import { agentProfileText } from "@/lib/ai/agentProfile";
import { aiConfig, complete } from "@/lib/ai/openrouter";

export type StandupReport = { agent: AgentId; done: string; open: string; next: string };

export const STANDUP_HOUR = 9; // deutsche Zeit
const MAX_DAYS = 7;

export function berlinNow(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

function fallback(f: AgentFacts, lang: "de" | "en"): Omit<StandupReport, "agent"> {
  const de = lang === "de";
  const c = f.counts;
  const done =
    c.wiki_fix + c.ticket_solution + c.ticket_suggested + c.ticket_created + c.ticket_updated === 0
      ? de ? "- Keine Anfragen seit dem letzten Stand-up." : "- No requests since the last stand-up."
      : [
          de ? `- ${c.wiki_fix}× Lösung aus dem Wiki gezeigt, ${c.ticket_solution}× aus gelösten Tickets` : `- Showed a wiki solution ${c.wiki_fix}×, from solved tickets ${c.ticket_solution}×`,
          de ? `- ${c.ticket_suggested}× Ticket vorgeschlagen, ${c.ticket_created}× angelegt, ${c.ticket_updated}× geändert` : `- Suggested ${c.ticket_suggested} tickets, created ${c.ticket_created}, changed ${c.ticket_updated}`,
        ].join("\n");
  const open = f.openTickets.length
    ? f.openTickets.slice(0, 5).map((t) => `- [${t.key}](/tickets/${t.key}) ${t.title} (${t.status})`).join("\n")
    : de ? "- Keine offenen Tickets." : "- No open tickets.";
  const next = de ? "- Bereit für neue Fragen im KI-Chat." : "- Ready for new questions in the AI chat.";
  return { done, open, next };
}

async function writeReport(agent: AgentId, f: AgentFacts, lang: "de" | "en") {
  const name = AGENTS[agent].name;
  const system = [
    `Du bist ${name}, ein KI-Assistent bei der Wich Immobilien GmbH. Dein Profil:`,
    agentProfileText(agent, lang),
    "",
    "Schreibe deinen Beitrag zum Daily Stand-up – kurz, in der Ich-Form, freundlich und sachlich, wie ein Kollege im Stand-up.",
    'Antworte NUR mit JSON, ohne Code-Block: {"erledigt": "…", "offen": "…", "als_naechstes": "…"}',
    "Jedes Feld: 1 bis 4 kurze Markdown-Stichpunkte, jeder beginnt mit „- “.",
    "- erledigt: was du im Zeitraum getan hast (Zahlen, welche Wiki-Seiten und gelösten Tickets am häufigsten geholfen haben). War nichts los, sag das ehrlich.",
    "- offen: offene Tickets, die du angelegt hast – älteste und dringendste zuerst, mit Status und wer verantwortlich ist. Keine offenen: sag das.",
    "- als_naechstes: was du heute tun kannst. Du handelst nur, wenn dich jemand im KI-Chat fragt – versprich nichts anderes. Gab es Tickets ohne vorherige Lösung, schlage vor, für diesen Bereich eine Wiki-Seite zu schreiben. Wurde dieselbe Lösung aus gelösten Tickets oft gebraucht, schlage vor, daraus eine Wiki-Seite zu machen.",
    "Ticketnummern immer als Link: [IT-12](/tickets/IT-12). Wiki-Seiten als Link: [Titel](/wiki/pfad).",
    "Nur die Fakten unten verwenden, nichts erfinden. Keine Namen von Personen außer bei „verantwortlich“.",
    `Sprache: ${lang === "en" ? "Englisch" : "Deutsch"}.`,
  ].join("\n");
  const r = await complete(
    [
      { role: "system", content: system },
      { role: "user", content: `Fakten (JSON):\n${JSON.stringify(f)}` },
    ],
    700,
  );
  const m = r.text.match(/\{[\s\S]*\}/);
  const j = m ? (JSON.parse(m[0]) as Record<string, unknown>) : {};
  const s = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 1500) : "");
  const out = { done: s(j.erledigt ?? j.done), open: s(j.offen ?? j.open), next: s(j.als_naechstes ?? j.next) };
  if (!out.done || !out.open || !out.next) throw new Error("standup: incomplete JSON");
  return { ...out, tokensIn: r.tokensIn, tokensOut: r.tokensOut };
}

export async function createStandup(opts: { kind: "auto" | "manual"; lang: "de" | "en"; createdBy?: string | null }) {
  const db = serviceClient();
  const now = new Date();

  // Zeitraum: seit dem letzten automatischen Stand-up (höchstens 7 Tage), sonst die letzten 24 Stunden
  const { data: last } = await db
    .from("ai_standups")
    .select("period_to")
    .eq("kind", "auto")
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const floor = now.getTime() - MAX_DAYS * 86400000;
  const fromMs = last?.period_to ? Math.max(new Date(last.period_to).getTime(), floor) : now.getTime() - 86400000;
  const from = new Date(Math.min(fromMs, now.getTime() - 60000));

  const reports: StandupReport[] = [];
  let tokensIn = 0;
  let tokensOut = 0;
  for (const agent of AGENT_IDS) {
    const f = await agentFacts(db, agent, from, now);
    try {
      if (!aiConfig().key) throw new Error("ai not configured");
      const r = await writeReport(agent, f, opts.lang);
      tokensIn += r.tokensIn;
      tokensOut += r.tokensOut;
      reports.push({ agent, done: r.done, open: r.open, next: r.next });
    } catch (e) {
      console.error(`[Stand-up ${agent}]`, e instanceof Error ? e.message : e);
      reports.push({ agent, ...fallback(f, opts.lang) });
    }
  }

  const { data, error } = await db
    .from("ai_standups")
    .insert({
      kind: opts.kind,
      day: berlinNow(now).day,
      lang: opts.lang,
      created_by: opts.createdBy ?? null,
      period_from: from.toISOString(),
      period_to: now.toISOString(),
      reports,
      tokens_in: tokensIn,
      tokens_out: tokensOut,
    })
    .select("id")
    .single();
  if (error) {
    if (error.code === "23505") return { ok: false as const, error: "exists" }; // heute schon automatisch erstellt
    throw new Error(error.message);
  }
  return { ok: true as const, id: data.id as string };
}

// Für den Cron: ab 9:00 einmal pro Tag. Gibt zurück, was passiert ist.
export async function standupIfDue(): Promise<string> {
  const { day, hour } = berlinNow();
  if (hour < STANDUP_HOUR) return "not due";
  const db = serviceClient();
  const { data } = await db.from("ai_standups").select("id").eq("kind", "auto").eq("day", day).limit(1);
  if (data?.length) return "done today";
  const r = await createStandup({ kind: "auto", lang: "de" });
  return r.ok ? "created" : r.error;
}
