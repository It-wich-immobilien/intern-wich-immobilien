// Protokoll der KI-Agenten schreiben (WICH-6.7) – nur was der Agent getan hat, keine Gesprächsinhalte.
// Läuft auf dem Server mit den Rechten der angemeldeten Person (Funktion ai_agent_log, 0039).
// Fehler beim Protokollieren stoppen nie den Chat: sie landen nur im Server-Log.
import type { createClient } from "@/lib/supabase/server";
import type { AgentId } from "@/lib/ai/agents";

export type AgentActionKind = "wiki_fix" | "ticket_solution" | "ticket_suggested" | "ticket_created" | "ticket_updated"; // ticket_solution: 0042, ticket_updated: 0044

export async function logAgentAction(
  supabase: Awaited<ReturnType<typeof createClient>>,
  agent: AgentId,
  kind: AgentActionKind,
  opts: { ticketId?: string; detail?: Record<string, unknown> } = {},
) {
  const { error } = await supabase.rpc("ai_agent_log", {
    p_agent: agent,
    p_kind: kind,
    p_ticket: opts.ticketId ?? null,
    p_detail: opts.detail ?? {},
  });
  if (error) console.error(`[KI-Agent ${agent}] ${error.message}`);
}
