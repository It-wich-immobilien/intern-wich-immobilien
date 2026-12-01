"use server";
// IT-Ticket aus dem KI-Chat anlegen (WICH-6.2) – erst wenn die Person in der Ticket-Karte auf „Ticket anlegen“ klickt.
// Nutzt genau denselben Weg wie das Formular „Problem melden“ (reportProblem → it_report): gleiche Rechte,
// gleiche verantwortliche Person (IT-Zuständige, 0038), gleiche Benachrichtigung.
// Danach steht im Chat eine kurze Bestätigung mit Link (gespeichert wie eine Antwort der KI).
import { createClient } from "@/lib/supabase/server";
import { reportBug, reportProblem } from "@/lib/tickets/actions";
import { logAgentAction } from "@/lib/ai/agentLog";
import { agentMarker } from "@/lib/ai/agents";

export type ChatTicketInput = {
  chatId: string | null;
  kind?: "it" | "bug"; // "bug" = Fehler in Wich Intern (BUG-x, 0045)
  title: string;
  description: string;
  category: string;
  priority: string;
  answers: Record<string, string>;
  locale: "de" | "en";
};

export async function createTicketFromChat(
  input: ChatTicketInput,
): Promise<{ ok: true; id: string; key: string; message: string } | { ok: false; error: string }> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "missingFields" };
  const res =
    input.kind === "bug"
      ? await reportBug({ title, description: input.description, answers: input.answers ?? {} })
      : await reportProblem({
          title,
          description: input.description,
          category: input.category,
          answers: input.answers ?? {},
          priority: input.priority,
        });
  if (!res.ok) return res;

  const message =
    input.locale === "en"
      ? `Ticket [${res.key}](/tickets/${res.key}) has been created. IT will take care of it – you will be notified about changes.`
      : `Ticket [${res.key}](/tickets/${res.key}) ist angelegt. Die IT kümmert sich darum – über Änderungen wirst du benachrichtigt.`;

  // Felix hat das Ticket angelegt (per Klick der Person) – ins Protokoll (WICH-6.7)
  const supabase = await createClient();
  await logAgentAction(supabase, "felix", "ticket_created", { ticketId: res.id });

  // Bestätigung im Chat speichern (nur im eigenen Chat – das prüft der Zeilenschutz); erscheint als Felix
  if (input.chatId) {
    const { data: chat } = await supabase.from("ai_chats").select("id").eq("id", input.chatId).maybeSingle();
    if (chat) await supabase.from("ai_messages").insert({ chat_id: chat.id, role: "assistant", content: `${agentMarker("felix")} ${message}`, sources: [] });
  }
  return { ok: true, id: res.id, key: res.key, message: `${agentMarker("felix")} ${message}` };
}
