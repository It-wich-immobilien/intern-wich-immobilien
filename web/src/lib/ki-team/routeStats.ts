// Erstfreigabe-Quote je Marketing-Aufgabe (WICH-7.3, Migration 0049: ki_route_stats).
// Ziel aus dem Blueprint: 80 % ab dem 30. Ticket – dann endet der Probebetrieb dieser Aufgabe.
import { createClient } from "@/lib/supabase/server";
import type { RouteStats } from "@/components/agents/TeamTaskTable";

export async function routeStats(): Promise<RouteStats> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_route_stats");
  if (error) console.error("[ki_route_stats]", error.message);
  const rows = (data ?? []) as { team_task: number; approved: number; first_pass: number; open: number }[];
  return new Map(rows.map((r) => [r.team_task, { approved: r.approved, first_pass: r.first_pass, open: r.open }]));
}
