"use server";
// Lena (WICH-8): Aufgabe (AUF) oder WICH-Ticket aus dem KI-Chat anlegen, oder ein vorhandenes Ticket ändern/kommentieren –
// immer erst, wenn die Person auf „Anlegen“ bzw. „Übernehmen“ klickt.
// Nutzt dieselben Wege wie die Formulare: createTaskResult (it_task – alle, für sich und Kolleg:innen) und
// createOwnTicketResult / createSubticketResult (it_create / it_subticket – nur Admin + Geschäftsführung).
// Die Datenbank prüft die Rechte; Lena kann nichts, was die Person nicht selbst dürfte.
// Danach: Protokoll (ticket_created) und eine kurze Bestätigung mit Link im Chat, als Lena.
import { createClient } from "@/lib/supabase/server";
import { addPeopleResult, commentTicket, createOwnTicketResult, createSubticketResult, createTaskResult, updateTicketResult } from "@/lib/tickets/actions";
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
  reviewer: string; // Profil-ID oder ""
  people: string[]; // Beteiligte (Profil-IDs)
  locale: "de" | "en";
}): Promise<Done> {
  if (!input.title.trim()) return { ok: false, error: "missingFields" };
  const fd = new FormData();
  fd.set("title", input.title.trim());
  fd.set("description", input.description);
  fd.set("priority", input.priority);
  if (input.due) fd.set("due", input.due);
  if (input.assignee) fd.set("assignee", input.assignee);
  if (input.reviewer) fd.set("reviewer", input.reviewer);
  for (const p of input.people.slice(0, 20)) fd.append("people", p);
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
  due: string | null; // nur am Haupt-Ticket
  subtasks: string[];
  reviewer: string; // Prüfer:in – nur am Haupt-Ticket (Unteraufgaben bleiben ohne, sonst müsste sie jede einzeln abnehmen)
  people: string[]; // Beteiligte – für Haupt-Ticket und alle Unteraufgaben
  locale: "de" | "en";
}): Promise<Done> {
  if (!input.title.trim()) return { ok: false, error: "missingFields" };
  const fd = new FormData();
  fd.set("title", input.title.trim());
  fd.set("description", input.description);
  fd.set("priority", input.priority);
  fd.set("status", "neu");
  if (input.due) fd.set("due", input.due);
  if (input.reviewer) fd.set("reviewer", input.reviewer);
  for (const p of input.people.slice(0, 20)) fd.append("people", p);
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
    // Prüfer:in und Fälligkeit bewusst nur am Haupt-Ticket: Unteraufgaben ohne Prüfer:in kann die
    // verantwortliche Person selbst erledigen; die Prüfer:in nimmt am Ende nur das Haupt-Ticket ab.
    const r = await createSubticketResult(sd);
    if (r.ok) {
      subKeys.push(r.key);
      if (input.people.length) await addPeopleResult(r.id, input.people);
    } else subFailed++;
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

// ---------- Vorhandenes Ticket ändern oder kommentieren ----------
export type EditableTicket = {
  id: string;
  key: string;
  series: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  due_date: string | null;
  assignee: { id: string; name: string } | null;
  reviewer: { id: string; name: string } | null;
};

// Aktueller Stand für die Karte (nur sichtbare Tickets – Zeilenschutz)
export async function ticketForEdit(key: string): Promise<EditableTicket | null> {
  if (!/^(WICH|IT|AUF|IDEE|BUG)-\d+(\.\d+)?$/.test(key)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("it_tickets")
    .select(
      "id, key, series, title, description, status, priority, due_date, assignee:profiles!it_tickets_assignee_fkey(id, full_name, email), reviewer:profiles!it_tickets_reviewer_fkey(id, full_name, email)",
    )
    .eq("key", key)
    .is("deleted_at", null)
    .maybeSingle();
  if (!data) return null;
  type P = { id: string; full_name: string | null; email: string } | null;
  const d = data as unknown as Omit<EditableTicket, "assignee" | "reviewer"> & { assignee: P | P[]; reviewer: P | P[] };
  const person = (p: P | P[]) => {
    const x = Array.isArray(p) ? p[0] : p;
    return x ? { id: x.id, name: x.full_name || x.email } : null;
  };
  return { ...d, assignee: person(d.assignee), reviewer: person(d.reviewer) };
}

export async function editTicketFromChat(input: {
  chatId: string | null;
  ticketId: string;
  key: string;
  status?: string;
  priority?: string;
  title?: string;
  description?: string;
  assignee?: string;
  reviewer?: string | null;
  due?: string | null;
  solution?: string;
  addPeople: string[];
  addSubtasks?: string[]; // neue Unteraufgaben (nur an einem Haupt-Ticket)
  comment: string;
  locale: "de" | "en";
}): Promise<Done> {
  const fields = (["status", "priority", "title", "description", "assignee", "reviewer", "due", "solution"] as const).filter((k) => input[k] !== undefined);
  if (fields.length) {
    const r = await updateTicketResult({
      ticketId: input.ticketId,
      status: input.status,
      priority: input.priority,
      title: input.title,
      description: input.description,
      assignee: input.assignee,
      reviewer: input.reviewer,
      due: input.due,
      solution: input.solution,
    });
    if (!r.ok) return r;
  }
  if (input.addPeople.length) {
    const r = await addPeopleResult(input.ticketId, input.addPeople);
    if (!r.ok) return r;
  }
  // Unteraufgaben an ein vorhandenes Ticket hängen – gleiche Rechte wie „Unteraufgabe hinzufügen“ (Bug 30.11.2026)
  const subKeys: string[] = [];
  let subFailed = 0;
  for (const title of (input.addSubtasks ?? []).map((x) => x.trim()).filter(Boolean).slice(0, 10)) {
    const sd = new FormData();
    sd.set("parent", input.ticketId);
    sd.set("title", title);
    sd.set("description", "");
    sd.set("priority", input.priority ?? "normal");
    const r = await createSubticketResult(sd);
    if (r.ok) subKeys.push(r.key);
    else subFailed++;
  }
  const commented = !!input.comment.trim();
  if (commented) {
    const r = await commentTicket(input.ticketId, input.comment.trim());
    if (!r.ok) return { ok: false, error: r.error ?? "generic" };
  }
  if (!fields.length && !input.addPeople.length && !commented && !subKeys.length) return { ok: false, error: subFailed ? "notAllowed" : "missingFields" };

  const supabase = await createClient();
  await logAgentAction(supabase, "lena", "ticket_updated", {
    ticketId: input.ticketId,
    detail: { fields, people: input.addPeople.length, comment: commented, subtasks: subKeys.length }, // kein Kommentartext
  });
  const link = `[${input.key}](/tickets/${input.key})`;
  const de = input.locale !== "en";
  const parts = [
    fields.length || input.addPeople.length ? (de ? `${link} ist aktualisiert.` : `${link} has been updated.`) : "",
    commented ? (de ? `Dein Kommentar steht an ${link}.` : `Your comment has been added to ${link}.`) : "",
    subKeys.length
      ? de
        ? `Neue Unteraufgaben: ${subKeys.map((k) => `[${k}](/tickets/${k})`).join(", ")}.`
        : `New subtasks: ${subKeys.map((k) => `[${k}](/tickets/${k})`).join(", ")}.`
      : "",
    subFailed
      ? de
        ? `${subFailed} Unteraufgabe(n) konnten nicht angelegt werden (nur an einem Haupt-Ticket und mit Bearbeiten-Recht möglich).`
        : `${subFailed} subtask(s) could not be created (only on a main ticket, and only if you may edit it).`
      : "",
  ].filter(Boolean);
  return { ok: true, id: input.ticketId, key: input.key, message: await confirm(input.chatId, parts.join(" ")) };
}
