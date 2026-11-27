"use server";
// Lena (WICH-8): Aufgabe (AUF) oder WICH-Ticket aus dem KI-Chat anlegen – erst wenn die Person auf „Anlegen“ klickt.
// Nutzt dieselben Wege wie die Formulare: createTaskResult (it_task – alle, für sich und Kolleg:innen) und
// createOwnTicketResult / createSubticketResult (it_create / it_subticket – nur Admin + Geschäftsführung).
// Die Datenbank prüft die Rechte; Lena kann nichts, was die Person nicht selbst dürfte.
// Danach: Protokoll (ticket_created) und eine kurze Bestätigung mit Link im Chat, als Lena.
import { createClient } from "@/lib/supabase/server";
import { createOwnTicketResult, createSubticketResult, createTaskResult } from "@/lib/tickets/actions";
import { getViewer } from "@/lib/shell/viewer";
import { getPeople, type PersonOption } from "@/lib/tickets/people";
import { logAgentAction } from "@/lib/ai/agentLog";
import { agentMarker } from "@/lib/ai/agents";

type Done = { ok: true; id: string; key: string; message: string } | { ok: false; error: string };

// Kolleg:innen für die Auswahl „für wen“ in der Karte (wie im Formular „Neue Aufgabe“)
export async function chatPeople(): Promise<{ me: string; people: PersonOption[] }> {
  const viewer = await getViewer();
  if (!viewer) return { me: "", people: [] };
  return { me: viewer.id, people: (await getPeople(viewer)).filter((p) => !p.isPlaceholder) };
}

async function confirm(chatId: string | null, message: string) {
  const content = `${agentMarker("lena")} ${message}`;
  if (chatId) {
    const supabase = await createClient();
    const { data: chat } = await supabase.from("ai_chats").select("id").eq("id", chatId).maybeSingle();
    if (chat) await supabase.from("ai_messages").insert({ chat_id: chat.id, role: "assistant", content, sources: [] });
  }
  return content;
}

export async function createTaskFromChat(input: {
  chatId: string | null;
  title: string;
  description: string;
  assignee: string; // Profil-ID, "" = ich
  assigneeName: string;
  due: string | null;
  priority: string;
  locale: "de" | "en";
}): Promise<Done> {
  if (!input.title.trim()) return { ok: false, error: "missingFields" };
  const fd = new FormData();
  fd.set("title", input.title.trim());
  fd.set("description", input.description);
  fd.set("priority", input.priority);
  if (input.due) fd.set("due", input.due);
  if (input.assignee) fd.set("assignee", input.assignee);
  const res = await createTaskResult(fd);
  if (!res.ok) return res;

  const supabase = await createClient();
  await logAgentAction(supabase, "lena", "ticket_created", { ticketId: res.id, detail: { series: "AUF" } });
  const link = `[${res.key}](/tickets/${res.key})`;
  const other = input.assignee && input.assigneeName;
  const message =
    input.locale === "en"
      ? other
        ? `Task ${link} has been created for ${input.assigneeName} – they will be notified.`
        : `Task ${link} has been created for you.`
      : other
        ? `Aufgabe ${link} ist für ${input.assigneeName} angelegt – sie bzw. er wird benachrichtigt.`
        : `Aufgabe ${link} ist für dich angelegt.`;
  return { ok: true, id: res.id, key: res.key, message: await confirm(input.chatId, message) };
}

export async function createWichFromChat(input: {
  chatId: string | null;
  title: string;
  description: string;
  priority: string;
  due: string | null;
  subtasks: string[];
  locale: "de" | "en";
}): Promise<Done> {
  if (!input.title.trim()) return { ok: false, error: "missingFields" };
  const fd = new FormData();
  fd.set("title", input.title.trim());
  fd.set("description", input.description);
  fd.set("priority", input.priority);
  fd.set("status", "neu");
  if (input.due) fd.set("due", input.due);
  const res = await createOwnTicketResult(fd);
  if (!res.ok) return res;

  // Unteraufgaben nacheinander (WICH-9.1, 9.2 …) – gleiche Rechte wie „Unteraufgabe anlegen“
  const subKeys: string[] = [];
  let subFailed = 0;
  for (const title of input.subtasks.map((x) => x.trim()).filter(Boolean).slice(0, 10)) {
    const sd = new FormData();
    sd.set("parent", res.id);
    sd.set("title", title);
    sd.set("description", "");
    sd.set("priority", input.priority);
    const r = await createSubticketResult(sd);
    if (r.ok) subKeys.push(r.key);
    else subFailed++;
  }

  const supabase = await createClient();
  await logAgentAction(supabase, "lena", "ticket_created", { ticketId: res.id, detail: { series: "WICH", subtasks: subKeys.length } });
  const link = `[${res.key}](/tickets/${res.key})`;
  const subs = subKeys.map((k) => `[${k}](/tickets/${k})`).join(", ");
  const de = input.locale !== "en";
  const message = [
    de ? `Ticket ${link} ist angelegt.` : `Ticket ${link} has been created.`,
    subKeys.length ? (de ? `Unteraufgaben: ${subs}.` : `Subtasks: ${subs}.`) : "",
    subFailed ? (de ? `${subFailed} Unteraufgabe(n) konnten nicht angelegt werden – bitte auf der Ticket-Seite ergänzen.` : `${subFailed} subtask(s) could not be created – please add them on the ticket page.`) : "",
  ]
    .filter(Boolean)
    .join(" ");
  return { ok: true, id: res.id, key: res.key, message: await confirm(input.chatId, message) };
}
