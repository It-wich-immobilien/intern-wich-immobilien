"use server";
// Tickets: report a problem (IT) or a fault in Wich Intern (BUG), create a development ticket (WICH) or a task (AUF), change, comment,
// add/remove people, register files.
// Every rule is checked again in the database (functions it_*). With "Ansicht als …" in test mode
// the action is done for the shown person and saved as "Caleb als Andreas".
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";
import { getViewer } from "@/lib/shell/viewer";
import { emailTicketNotifications } from "@/lib/notify/email";
import { CATEGORIES, PRIORITIES, SEVERITIES, SEVERITY_PRIORITY, STATUSES } from "./types";

type Result = { ok: true; id: string; key: string } | { ok: false; error: string };

function code(message: string) {
  if (message.includes("act as not allowed")) return "previewOnly";
  if (message.includes("planned by task")) return "plannedByTask";
  if (message.includes("open subtickets")) return "openSubs";
  if (message.includes("checks open")) return "checksOpen";
  if (message.includes("review required")) return "reviewRequired";
  if (message.includes("reason required")) return "reasonRequired";
  if (message.includes("solution required")) return "solutionRequired";
  if (message.includes("creator decides")) return "creatorDecides";
  if (message.includes("idea not accepted")) return "ideaNotAccepted";
  if (message.includes("missing fields")) return "missingFields";
  if (message.includes("not allowed")) return "notAllowed";
  if (message.includes("check constraint") || message.includes("violates")) return "invalid";
  return "generic";
}

// For whom? Normal: yourself. "Ansicht als …": the shown person (only allowed in test mode).
async function actingFor(): Promise<{ as: string | null; blocked: boolean }> {
  const viewer = await getViewer();
  if (!viewer?.actingAs) return { as: null, blocked: false };
  // placeholder accounts (not signed in yet): only viewing, never acting – also in test mode
  if (viewer.actingAs.isPlaceholder) return { as: null, blocked: true };
  return viewer.actMode === "full" ? { as: viewer.actingAs.id, blocked: false } : { as: null, blocked: true };
}

const pick = <T extends readonly string[]>(list: T, v: unknown, fallback: T[number]): T[number] =>
  (list as readonly string[]).includes(String(v)) ? (String(v) as T[number]) : fallback;

export async function reportProblem(input: {
  title: string;
  description: string;
  category: string;
  answers: Record<string, string>;
  priority: string;
  confidential?: boolean;
}): Promise<Result> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const answers = Object.fromEntries(
    Object.entries(input.answers ?? {})
      .map(([k, v]) => [k.slice(0, 40), String(v ?? "").slice(0, 2000).trim()])
      .filter(([, v]) => v),
  );
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_report", {
    p_title: input.title.slice(0, 200),
    p_description: input.description.slice(0, 10000),
    p_category: pick(CATEGORIES, input.category, "sonstiges"),
    p_answers: answers,
    p_priority: pick(PRIORITIES, input.priority, "normal"),
    p_as: as,
    p_confidential: !!input.confidential,
  });
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  await emailTicketNotifications(r.id); // only for "dringend"
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, key: r.key };
}

// Fehler in Wich Intern melden (BUG-x, 0045): alle dürfen; verantwortlich ist die IT-zuständige Person.
// answers: doing, happened, expected, steps, severity + automatisch page, browser, screen, version, language
export async function reportBug(input: {
  title: string;
  description?: string;
  answers: Record<string, string>;
}): Promise<Result> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const answers = Object.fromEntries(
    Object.entries(input.answers ?? {})
      .map(([k, v]) => [k.slice(0, 40), String(v ?? "").slice(0, 2000).trim()])
      .filter(([, v]) => v),
  );
  if (!input.title.trim() || !answers.happened || !answers.expected) return { ok: false, error: "missingFields" };
  const severity = pick(SEVERITIES, answers.severity, "stoert");
  answers.severity = severity;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_bug", {
    p_title: input.title.slice(0, 200),
    p_description: (input.description ?? "").slice(0, 10000),
    p_answers: answers,
    p_priority: SEVERITY_PRIORITY[severity],
    p_as: as,
  });
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  await emailTicketNotifications(r.id); // only for "dringend" (= blockiert)
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, key: r.key };
}

// Vorhandenes Ticket als Fehler-Ticket verschieben (nur Admins, 0045). Alte Nummer führt weiter zum Ticket.
export async function moveToBugForm(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_move_to_bug", { p_ticket: id });
  if (error || !data) redirect(`/tickets/${key}?fehler=${code(error?.message ?? "")}`);
  revalidatePath("/", "layout");
  redirect(`/tickets/${(data as { key: string }).key}?verschoben=1`);
}

const ids = (formData: FormData, key: string) => [...new Set(formData.getAll(key).map(String).filter(Boolean))];
const date = (v: FormDataEntryValue | null) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : null);

// Development ticket WICH-x (Admin + Geschäftsführung), optionally for someone else
async function ownTicket(formData: FormData): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_create", {
    p_title: String(formData.get("title") ?? "").slice(0, 200),
    p_description: String(formData.get("description") ?? "").slice(0, 10000),
    p_priority: pick(PRIORITIES, formData.get("priority"), "normal"),
    p_status: pick(STATUSES, formData.get("status"), "neu"),
    p_assignee: String(formData.get("assignee") ?? "") || null,
    p_due: date(formData.get("due")),
    p_participants: ids(formData, "people"),
    p_reviewer: String(formData.get("reviewer") ?? "") || null,
    p_confidential: formData.get("confidential") === "on",
  });
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  await emailTicketNotifications(r.id);
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, key: r.key };
}
export async function createOwnTicket(formData: FormData) {
  const r = await ownTicket(formData);
  if (!r.ok) redirect(`/board/neu?fehler=${r.error}`);
  redirect(`/tickets/${r.key}`);
}
// same, for the form with files: returns the new ticket, the browser uploads the files and opens it
export async function createOwnTicketResult(formData: FormData): Promise<Result> {
  return ownTicket(formData);
}

// Task AUF-x: to yourself or a colleague
async function task(formData: FormData): Promise<Result> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_task", {
    p_title: String(formData.get("title") ?? "").slice(0, 200),
    p_description: String(formData.get("description") ?? "").slice(0, 10000),
    p_priority: pick(PRIORITIES, formData.get("priority"), "normal"),
    p_due: date(formData.get("due")),
    p_assignee: String(formData.get("assignee") ?? "") || null,
    p_participants: ids(formData, "people"),
    p_as: as,
    p_reviewer: String(formData.get("reviewer") ?? "") || null,
    p_confidential: formData.get("confidential") === "on",
  });
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  await emailTicketNotifications(r.id); // only for "dringend"
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, key: r.key };
}
export async function createTask(formData: FormData) {
  const r = await task(formData);
  if (!r.ok) redirect(`/aufgaben/neu?fehler=${r.error}`);
  redirect(`/tickets/${r.key}?neu=1`);
}
export async function createTaskResult(formData: FormData): Promise<Result> {
  return task(formData);
}

// Sub-ticket (one level, same series, own number) – by whoever may change the parent
async function subticket(formData: FormData): Promise<Result> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_subticket", {
    p_parent: String(formData.get("parent") ?? ""),
    p_title: String(formData.get("title") ?? "").slice(0, 200),
    p_description: String(formData.get("description") ?? "").slice(0, 10000),
    p_priority: pick(PRIORITIES, formData.get("priority"), "normal"),
    p_due: date(formData.get("due")),
    p_assignee: String(formData.get("assignee") ?? "") || null,
    p_as: as,
    p_reviewer: String(formData.get("reviewer") ?? "") || null,
    p_confidential: formData.get("confidential") === "on",
  });
  revalidatePath("/", "layout");
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  return { ok: true, id: r.id, key: r.key };
}
export async function createSubticket(formData: FormData) {
  const parentKey = String(formData.get("parent_key") ?? "");
  const r = await subticket(formData);
  if (!r.ok) redirect(`/tickets/${parentKey}?fehler=${r.error}`);
  redirect(`/tickets/${parentKey}`);
}
export async function createSubticketResult(formData: FormData): Promise<Result> {
  return subticket(formData);
}

// 🔒 confidential on/off (creator, responsible person, admins who can see it)
export async function setConfidential(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`/tickets/${key}?fehler=previewOnly`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_set_confidential", { p_ticket: id, p_on: formData.get("on") === "1", p_as: as });
  revalidatePath("/", "layout");
  redirect(error ? `/tickets/${key}?fehler=${code(error.message)}` : `/tickets/${key}`);
}

export async function addPeople(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`/tickets/${key}?fehler=previewOnly`);
  const people = ids(formData, "people");
  if (people.length) {
    const supabase = await createClient();
    const { error } = await supabase.rpc("it_add_people", { p_ticket: id, p_users: people, p_as: as });
    if (error) redirect(`/tickets/${key}?fehler=${code(error.message)}`);
  }
  revalidatePath(`/tickets/${key}`);
  redirect(`/tickets/${key}`);
}

export async function removePerson(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`/tickets/${key}?fehler=previewOnly`);
  const supabase = await createClient();
  const user = String(formData.get("user") ?? "");
  const { error } = await supabase.rpc("it_remove_person", { p_ticket: id, p_user: user, p_as: as });
  revalidatePath("/", "layout");
  if (error) redirect(`/tickets/${key}?fehler=${code(error.message)}`);
  const self = user === (as ?? (await getViewer())?.id);
  redirect(self ? "/aufgaben" : `/tickets/${key}`); // took yourself out → you may no longer see it
}

// Drag & drop on the board, or the buttons on the ticket page
export async function moveTicket(id: string, status: string): Promise<{ ok: boolean; error?: string }> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_update", { p_ticket: id, p_status: pick(STATUSES, status, "neu"), p_as: as });
  revalidatePath("/board");
  revalidatePath("/", "layout");
  return error ? { ok: false, error: code(error.message) } : { ok: true };
}

export async function updateTicketForm(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "");
  const has = (k: string) => formData.has(k);
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`/tickets/${key}?fehler=previewOnly`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_update", {
    p_ticket: id,
    p_status: has("status") ? pick(STATUSES, formData.get("status"), "neu") : null,
    p_priority: has("priority") ? pick(PRIORITIES, formData.get("priority"), "normal") : null,
    p_title: has("title") ? String(formData.get("title")).slice(0, 200) : null,
    p_description: has("description") ? String(formData.get("description")).slice(0, 10000) : null,
    p_due: has("due") ? date(formData.get("due")) : null,
    p_clear_due: has("due") && !date(formData.get("due")),
    p_assignee: has("assignee") ? String(formData.get("assignee")) || null : null,
    p_as: as,
    p_reviewer: has("reviewer") ? String(formData.get("reviewer")) || null : null,
    p_clear_reviewer: has("reviewer") && !String(formData.get("reviewer")),
    p_comment: has("comment") ? String(formData.get("comment")).slice(0, 10000) : null,
    // Lösungsgedächtnis (WICH-6.4, nur IT): leer gelassen = entfernen, nicht im Formular = unverändert
    p_cause: has("cause") ? String(formData.get("cause")).slice(0, 4000) : null,
    p_solution: has("solution") ? String(formData.get("solution")).slice(0, 4000) : null,
  });
  if (error && code(error.message) === "solutionRequired") redirect(`/tickets/${key}?fehler=solutionRequired#loesung`);
  revalidatePath("/", "layout");
  redirect(`/tickets/${key}${error ? `?fehler=${code(error.message)}` : ""}`);
}

// Ändern ohne Seitenwechsel – für Lena im KI-Chat (WICH-8). Gleiche Prüfung wie das Formular (it_update).
// undefined = unverändert; due/reviewer: null = entfernen.
export async function updateTicketResult(input: {
  ticketId: string;
  status?: string;
  priority?: string;
  title?: string;
  description?: string;
  due?: string | null;
  assignee?: string;
  reviewer?: string | null;
  solution?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_update", {
    p_ticket: input.ticketId,
    p_status: input.status ? pick(STATUSES, input.status, "neu") : null,
    p_priority: input.priority ? pick(PRIORITIES, input.priority, "normal") : null,
    p_title: input.title?.trim() ? input.title.trim().slice(0, 200) : null,
    p_description: input.description !== undefined ? input.description.slice(0, 10000) : null,
    p_due: input.due ? date(input.due) : null,
    p_clear_due: input.due === null,
    p_assignee: input.assignee || null,
    p_as: as,
    p_reviewer: input.reviewer || null,
    p_clear_reviewer: input.reviewer === null,
    p_solution: input.solution?.trim() ? input.solution.slice(0, 4000) : null,
  });
  revalidatePath("/", "layout");
  return error ? { ok: false, error: code(error.message) } : { ok: true };
}

// Mehrfachauswahl (Bulk-Aktion): mehrere Tickets auf einmal ändern – z. B. Unteraufgaben „Zur Prüfung“.
// Jedes Ticket läuft einzeln durch it_update (gleiche Rechte und Regeln wie beim Einzeländern). Was nicht erlaubt ist
// (z. B. IT-Ticket ohne Lösung, „Erledigt“ nur durch die Prüfer:in), wird übersprungen und mit Grund zurückgemeldet.
export async function bulkUpdateTickets(
  ids: string[],
  change: { status?: string; assignee?: string; reviewer?: string | null; due?: string | null },
): Promise<{ ok: true; changed: string[]; skipped: { key: string; error: string }[] } | { ok: false; error: string }> {
  const list = [...new Set(ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x)))].slice(0, 50);
  if (!list.length) return { ok: false, error: "missingFields" };
  if (change.status === undefined && change.assignee === undefined && change.reviewer === undefined && change.due === undefined)
    return { ok: false, error: "missingFields" };
  const supabase = await createClient();
  const { data } = await supabase.from("it_tickets").select("id, key").in("id", list);
  const keyOf = new Map(((data ?? []) as { id: string; key: string }[]).map((r) => [r.id, r.key]));
  const changed: string[] = [];
  const skipped: { key: string; error: string }[] = [];
  for (const id of list) {
    const key = keyOf.get(id);
    if (!key) {
      skipped.push({ key: "?", error: "notFound" });
      continue;
    }
    const r = await updateTicketResult({ ticketId: id, ...change });
    if (r.ok) changed.push(key);
    else skipped.push({ key, error: r.error });
  }
  return { ok: true, changed, skipped };
}

// Beteiligte hinzufügen ohne Seitenwechsel (Lena, WICH-8) – it_add_people prüft die Rechte
export async function addPeopleResult(ticketId: string, users: string[]): Promise<{ ok: true } | { ok: false; error: string }> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  const list = [...new Set(users.filter((u) => /^[0-9a-f-]{36}$/i.test(u)))].slice(0, 20);
  if (!list.length) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_add_people", { p_ticket: ticketId, p_users: list, p_as: as });
  revalidatePath("/", "layout");
  return error ? { ok: false, error: code(error.message) } : { ok: true };
}

// Kommentar, optional mit @-Erwähnungen (0037). notVisible: Erwähnte, die das Ticket nicht sehen dürfen (nicht benachrichtigt).
export async function commentTicket(
  ticketId: string,
  body: string,
  mentions: string[] = [],
  withFiles = false, // files follow → the comment may be without text (0048)
): Promise<{ ok: boolean; error?: string; notVisible?: string[]; commentId?: string }> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  if (!body.trim() && !withFiles) return { ok: true };
  const supabase = await createClient();
  const ids = [...new Set(mentions.filter((m) => /^[0-9a-f-]{36}$/i.test(m)))].slice(0, 20);
  const { data, error } = await supabase.rpc("it_comment", { p_ticket: ticketId, p_body: body.slice(0, 10000), p_as: as, p_mentions: ids, p_files: withFiles });
  revalidatePath("/", "layout");
  if (error) return { ok: false, error: code(error.message) };
  const res = data as { id?: string; not_visible?: string[] } | null;
  return { ok: true, commentId: res?.id ? String(res.id) : undefined, notVisible: (res?.not_visible ?? []).map(String) };
}

export async function registerTicketFile(ticketId: string, path: string, name: string, mime: string, size: number, commentId?: string) {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_add_file", {
    p_ticket: ticketId,
    p_path: path,
    p_name: name.slice(0, 200),
    p_mime: mime,
    p_size: size,
    p_as: as,
    p_comment: commentId ?? null,
  });
  return { ok: !error };
}

// Needed so client components can refresh after uploads
export async function refreshTicket(key: string) {
  revalidatePath(`/tickets/${key}`);
}

// ---------- Ideas IDEE-x (Admins + Geschäftsführung create; the creator decides) ----------
export async function createIdeaResult(formData: FormData): Promise<Result> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_idea", {
    p_title: String(formData.get("title") ?? "").slice(0, 200),
    p_description: String(formData.get("description") ?? "").slice(0, 10000),
    p_assignee: String(formData.get("assignee") ?? "") || null,
    p_participants: ids(formData, "people"),
    p_confidential: formData.get("confidential") === "on",
  });
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, key: r.key };
}

// neu | diskussion | zurueck (with reason) | angenommen | abgelehnt (only the creator)
export async function ideaStatusForm(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_idea_status", {
    p_idea: String(formData.get("id") ?? ""),
    p_status: String(formData.get("state") ?? ""),
    p_comment: String(formData.get("comment") ?? "").slice(0, 10000) || null,
  });
  revalidatePath("/", "layout");
  if (error) redirect(`/tickets/${key}?fehler=${code(error.message)}`);
  redirect(`/tickets/${key}`);
}

// Accepted idea → WICH ticket (with people involved and the whole discussion)
export async function ideaToTicketForm(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_idea_to_ticket", { p_idea: String(formData.get("id") ?? "") });
  revalidatePath("/", "layout");
  if (error || !data) redirect(`/tickets/${key}?fehler=${code(error?.message ?? "")}`);
  redirect(`/tickets/${(data as { key: string }).key}?neu=1`);
}

// ---------- Delete (admins only, 0052). 30 days in Admin → Papierkorb; undo right after ----------
export async function deleteTicketForm(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_delete", { p_ticket: String(formData.get("id") ?? "") });
  revalidatePath("/", "layout");
  if (error) redirect(`/tickets/${key}?fehler=${code(error.message)}`);
  redirect(`/aufgaben?geloescht=${encodeURIComponent(key)}&id=${encodeURIComponent(String(formData.get("id") ?? ""))}`);
}

// ---------- Delete a comment (everyone who may edit the ticket, 0052) ----------
// Text and files are gone for good; "Kommentar gelöscht" stays in its place. The database checks the right and
// returns the comment's file paths; only then are the files removed from storage (with the secret key).
export async function deleteCommentForm(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`/tickets/${key}?fehler=previewOnly`);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_comment_delete", { p_comment: String(formData.get("comment") ?? ""), p_as: as });
  if (error) redirect(`/tickets/${key}?fehler=${code(error.message)}`);
  const paths = ((data ?? []) as string[]).filter(Boolean);
  if (paths.length) {
    const { error: removeError } = await serviceClient().storage.from("ticket-files").remove(paths);
    if (removeError) console.error("[Kommentar löschen] Dateien:", removeError.message);
  }
  revalidatePath("/", "layout");
  redirect(`/tickets/${key}`);
}

export async function restoreTicketForm(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_restore", { p_ticket: String(formData.get("id") ?? "") });
  revalidatePath("/", "layout");
  const key = String(formData.get("key") ?? "");
  // "Rückgängig" right after deleting → back to the ticket; from the bin → stay in the bin
  if (formData.get("back") === "ticket") {
    if (error) redirect(`/aufgaben?fehler=${code(error.message)}`);
    redirect(`/tickets/${encodeURIComponent(key)}`);
  }
  if (error) redirect(`/admin/papierkorb?fehler=${code(error.message)}`);
  redirect(`/admin/papierkorb?ok=${encodeURIComponent(key)}`);
}
