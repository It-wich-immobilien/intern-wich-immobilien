// Fakten über einen KI-Agenten (WICH-6.7) – Grundlage für das Stand-up und das Gespräch mit dem Agenten.
// Nur aus dem Protokoll (ai_agent_actions) und dem Status der Tickets, die der Agent angelegt hat. Keine Gesprächsinhalte.
// Läuft mit dem Secret Key: nur nach der Prüfung „Admin + Authenticator“ oder im Cron aufrufen.
import type { serviceClient } from "@/lib/supabase/service";
import type { AgentId } from "@/lib/ai/agents";
import type { AgentActionKind } from "@/lib/ai/agentLog";

type Db = ReturnType<typeof serviceClient>;
type Row = { kind: AgentActionKind; person: string | null; ticket_id: string | null; detail: { pages?: { title: string; path: string }[]; tickets?: string[] }; created_at: string };
type TicketRow = { id: string; key: string; title: string; status: string; priority: string; category: string | null; created_at: string; confidential: boolean; deleted_at: string | null; assignee: string | null };

export type AgentFacts = {
  agent: AgentId;
  from: string;
  to: string;
  counts: Record<AgentActionKind, number>; // im Zeitraum
  peopleHelped: number; // verschiedene Personen im Zeitraum
  wikiPages: { title: string; path: string; times: number }[]; // gezeigte Wiki-Lösungen im Zeitraum
  ticketsCreated: { key: string; title: string; status: string; priority: string; category: string | null }[]; // im Zeitraum
  ticketsWithoutWikiFix: { key: string; category: string | null }[]; // im Zeitraum angelegt, vorher keine Lösung (Wiki oder gelöstes Ticket) gezeigt
  solvedTicketsUsed: { key: string; times: number }[]; // Lösungen aus gelösten Tickets, die gezeigt wurden (WICH-6.1)
  openTickets: { key: string; title: string; status: string; priority: string; daysOpen: number; assignee: string }[]; // alle offenen
  last30: Record<AgentActionKind, number>;
};

const KINDS: AgentActionKind[] = ["wiki_fix", "ticket_solution", "ticket_suggested", "ticket_created", "ticket_updated"];
const zero = () => Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<AgentActionKind, number>;

export async function agentFacts(db: Db, agent: AgentId, from: Date, to: Date): Promise<AgentFacts> {
  const twoHours = 2 * 3600 * 1000;
  const since30 = new Date(to.getTime() - 30 * 86400 * 1000);
  const [{ data: rows, error: e1 }, { data: month, error: e2 }, { data: created, error: e3 }] = await Promise.all([
    db
      .from("ai_agent_actions")
      .select("kind, person, ticket_id, detail, created_at")
      .eq("agent", agent)
      .gte("created_at", new Date(from.getTime() - twoHours).toISOString())
      .lt("created_at", to.toISOString())
      .order("created_at")
      .limit(5000),
    db.from("ai_agent_actions").select("kind").eq("agent", agent).gte("created_at", since30.toISOString()).limit(20000),
    db.from("ai_agent_actions").select("ticket_id").eq("agent", agent).eq("kind", "ticket_created").not("ticket_id", "is", null).limit(2000),
  ]);
  const err = e1 ?? e2 ?? e3;
  if (err) throw new Error(err.message);

  const all = (rows ?? []) as Row[];
  const inPeriod = all.filter((r) => new Date(r.created_at) >= from);
  const counts = zero();
  for (const r of inPeriod) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  const last30 = zero();
  for (const r of (month ?? []) as { kind: AgentActionKind }[]) last30[r.kind] = (last30[r.kind] ?? 0) + 1;

  const pages = new Map<string, { title: string; path: string; times: number }>();
  for (const r of inPeriod.filter((x) => x.kind === "wiki_fix"))
    for (const p of r.detail?.pages ?? []) {
      const cur = pages.get(p.path) ?? { title: p.title, path: p.path, times: 0 };
      cur.times++;
      pages.set(p.path, cur);
    }

  const solvedUsed = new Map<string, number>();
  for (const r of inPeriod.filter((x) => x.kind === "ticket_solution"))
    for (const k of r.detail?.tickets ?? []) solvedUsed.set(k, (solvedUsed.get(k) ?? 0) + 1);

  // Tickets, die der Agent angelegt hat (für „im Zeitraum“ und „noch offen“)
  const ids = [...new Set(((created ?? []) as { ticket_id: string }[]).map((r) => r.ticket_id))];
  const tickets: TicketRow[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db
      .from("it_tickets")
      .select("id, key, title, status, priority, category, created_at, confidential, deleted_at, assignee")
      .in("id", ids.slice(i, i + 200));
    if (error) throw new Error(error.message);
    tickets.push(...((data ?? []) as TicketRow[]));
  }
  const live = tickets.filter((t) => !t.deleted_at);
  const byId = new Map(live.map((t) => [t.id, t]));
  const title = (t: TicketRow) => (t.confidential ? "(vertraulich)" : t.title);

  const assigneeIds = [...new Set(live.map((t) => t.assignee).filter(Boolean))] as string[];
  const names = new Map<string, string>();
  if (assigneeIds.length) {
    const { data } = await db.from("profiles").select("id, full_name, email").in("id", assigneeIds);
    for (const p of (data ?? []) as { id: string; full_name: string | null; email: string }[]) names.set(p.id, p.full_name || p.email);
  }

  const createdRows = inPeriod.filter((r) => r.kind === "ticket_created" && r.ticket_id && byId.has(r.ticket_id));
  const ticketsCreated = createdRows.map((r) => {
    const t = byId.get(r.ticket_id!)!;
    return { key: t.key, title: title(t), status: t.status, priority: t.priority, category: t.category };
  });
  // „ohne Lösung“: dieselbe Person hat in den 2 Stunden davor keine Lösung (Wiki oder gelöstes Ticket) von diesem Agenten bekommen
  const ticketsWithoutWikiFix = agent !== "felix" ? [] : createdRows
    .filter((r) => !all.some((w) => (w.kind === "wiki_fix" || w.kind === "ticket_solution") && w.person === r.person && new Date(r.created_at).getTime() - new Date(w.created_at).getTime() < twoHours && w.created_at <= r.created_at))
    .map((r) => ({ key: byId.get(r.ticket_id!)!.key, category: byId.get(r.ticket_id!)!.category }));

  const openTickets = live
    .filter((t) => t.status !== "erledigt")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, 30)
    .map((t) => ({
      key: t.key,
      title: title(t),
      status: t.status,
      priority: t.priority,
      daysOpen: Math.floor((to.getTime() - new Date(t.created_at).getTime()) / 86400000),
      assignee: t.assignee ? (names.get(t.assignee) ?? "–") : "–",
    }));

  return {
    agent,
    from: from.toISOString(),
    to: to.toISOString(),
    counts,
    peopleHelped: new Set(inPeriod.map((r) => r.person).filter(Boolean)).size,
    wikiPages: [...pages.values()].sort((a, b) => b.times - a.times).slice(0, 15),
    solvedTicketsUsed: [...solvedUsed].map(([key, times]) => ({ key, times })).sort((a, b) => b.times - a.times).slice(0, 15),
    ticketsCreated,
    ticketsWithoutWikiFix,
    openTickets,
    last30,
  };
}
