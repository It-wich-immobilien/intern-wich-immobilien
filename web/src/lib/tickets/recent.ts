// "Zuletzt bearbeitet" (Caleb 16.12.2026): the last tickets someone worked on – status, comments, files, questions –
// newest first, without doubles. So a ticket you work on every day is always one click away.
import type { SupabaseClient } from "@supabase/supabase-js";

export type RecentTicket = { id: string; key: string; title: string; status: string };

export async function recentTicketIds(supabase: SupabaseClient, userId: string, limit = 5): Promise<string[]> {
  const [ev, qh] = await Promise.all([
    supabase.from("it_ticket_events").select("ticket_id, at").or(`actor.eq.${userId},as_user.eq.${userId}`).order("at", { ascending: false }).limit(60),
    supabase.from("ticket_history").select("ticket_id, at").eq("who", userId).order("at", { ascending: false }).limit(30),
  ]);
  const all = [...((ev.data ?? []) as { ticket_id: string; at: string }[]), ...((qh.data ?? []) as { ticket_id: string; at: string }[])].sort((a, b) =>
    b.at.localeCompare(a.at),
  );
  const ids: string[] = [];
  for (const r of all) {
    if (!ids.includes(r.ticket_id)) ids.push(r.ticket_id);
    if (ids.length >= limit) break;
  }
  return ids;
}

export async function recentTickets(supabase: SupabaseClient, userId: string, limit = 5): Promise<RecentTicket[]> {
  const ids = await recentTicketIds(supabase, userId, limit);
  if (!ids.length) return [];
  const { data } = await supabase.from("it_tickets").select("id, key, title, status").in("id", ids).is("deleted_at", null);
  const byId = new Map(((data ?? []) as RecentTicket[]).map((x) => [x.id, x]));
  return ids.map((id) => byId.get(id)).filter((x): x is RecentTicket => Boolean(x));
}
