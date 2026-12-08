"use server";
// WICH-7.3 Der Weg einer Aufgabe – Aktionen der Menschen auf dem Weg (und zum Testen die Meldungen der KI).
// Jede Regel prüft die Datenbank noch einmal (Migration 0049: ki_task_start, ki_route_*).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { ROUTES, routeTask } from "./route";

function code(message: string) {
  if (message.includes("act as not allowed")) return "previewOnly";
  if (message.includes("missing fields")) return "missingFields";
  if (message.includes("not your turn")) return "notYourTurn";
  if (message.includes("not allowed")) return "notAllowed";
  return "generic";
}

async function actingFor(): Promise<{ as: string | null; blocked: boolean }> {
  const viewer = await getViewer();
  if (!viewer?.actingAs) return { as: null, blocked: false };
  if (viewer.actingAs.isPlaceholder) return { as: null, blocked: true };
  return viewer.actMode === "full" ? { as: viewer.actingAs.id, blocked: false } : { as: null, blocked: true };
}

const text = (f: FormData, name: string, max = 4000) => String(f.get(name) ?? "").trim().slice(0, max);
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

// ---------- Aufgabe starten („So starten“) ----------
export async function startTeamTask(formData: FormData) {
  const nr = Number(formData.get("nr"));
  const route = ROUTES[nr];
  const task = routeTask(nr);
  if (!route || !task) redirect("/ki-team#marketing");
  const back = `/ki-team/marketing/starten?nr=${nr}`;
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`${back}&fehler=previewOnly`);

  const details: Record<string, string> = {};
  for (const f of route.fields) {
    const v = text(formData, `f_${f.id}`);
    if (f.required && !v) redirect(`${back}&fehler=missingFields`);
    if (v) details[f.label] = v;
  }
  const assignee = text(formData, "assignee", 40);
  const approver = text(formData, "approver", 40);
  const body = text(formData, "text", 20000);
  // Titel: Aufgabe + die erste Angabe (z. B. „Anzeigentext schreiben – Kronach“)
  const first = Object.values(details)[0];
  const title = `${task.name}${first ? ` – ${first}` : ""}`.slice(0, 200);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ki_task_start", {
    p_task: nr,
    p_title: title,
    p_details: details,
    p_writer: route.writer,
    p_checker: route.checker,
    p_text: route.writer ? null : body,
    p_assignee: isId(assignee) ? assignee : null,
    p_approver: isId(approver) ? approver : null,
    p_as: as,
  });
  revalidatePath("/", "layout");
  if (error || !data) redirect(`${back}&fehler=${code(error?.message ?? "")}`);
  redirect(`/tickets/${(data as { key: string }).key}?neu=1`);
}

// ---------- Menschen auf dem Weg ----------
async function run(formData: FormData, fn: string, args: Record<string, unknown>) {
  const key = String(formData.get("key") ?? "");
  // zurück zum Marketing-Dashboard, wenn dort geklickt wurde – sonst zum Ticket
  // the AI team view is the tab "team" since "Heute" became the first tab (08.12.2026)
  const back = formData.get("back") === "marketing" ? "/marketing?tab=team" : `/tickets/${key}`;
  const sep = back.includes("?") ? "&" : "?";
  const { as, blocked } = await actingFor();
  if (blocked) redirect(`${back}${sep}fehler=previewOnly`);
  const supabase = await createClient();
  const { error } = await supabase.rpc(fn, { p_ticket: String(formData.get("id") ?? ""), ...args, p_as: as });
  revalidatePath("/", "layout");
  if (error) redirect(`${back}${sep}fehler=${code(error.message)}`);
  // Sprungmarke auf dem Dashboard: zurück zu den Freigaben oder zu „Wartet auf deine Antwort“
  const anchor = formData.get("anchor") === "antworten" ? "antworten" : "freigaben";
  redirect(back === "/marketing?tab=team" ? `/marketing?tab=team&ok=${encodeURIComponent(key)}#${anchor}` : back);
}

export async function routeApprove(formData: FormData) {
  await run(formData, "ki_route_approve", {});
}

export async function routeChange(formData: FormData) {
  // freier Satz oder ein schneller Wunsch („Kürzer“ …)
  const request = text(formData, "request", 2000) || text(formData, "quick", 200);
  await run(formData, "ki_route_change", { p_request: request });
}

export async function routeAnswer(formData: FormData) {
  await run(formData, "ki_route_answer", { p_answer: text(formData, "answer") });
}

export async function routeSubmit(formData: FormData) {
  await run(formData, "ki_route_submit", { p_text: text(formData, "text", 20000) });
}

export async function routeDone(formData: FormData) {
  await run(formData, "ki_route_done", {});
}

export async function routeSetApprover(formData: FormData) {
  await run(formData, "ki_route_set_approver", { p_approver: text(formData, "approver", 40) });
}

// ---------- Nur zum Testen bis WICH-7.4: eine KI-Meldung von Hand auslösen (Admins) ----------
export async function routeTestReport(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const viewer = await getViewer();
  if (!viewer?.isAdmin) redirect(`/tickets/${key}?fehler=notAllowed`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("ki_route_report", {
    p_ticket: String(formData.get("id") ?? ""),
    p_agent: text(formData, "agent", 40),
    p_message: text(formData, "message", 40),
    p_body: text(formData, "body", 20000) || null,
    p_result: text(formData, "result", 20) || null,
    p_note: text(formData, "note") || null,
  });
  revalidatePath("/", "layout");
  if (error) redirect(`/tickets/${key}?fehler=${code(error.message)}`);
  redirect(`/tickets/${key}`);
}
