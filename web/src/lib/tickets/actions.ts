"use server";
// IT tickets: report, create own WICH ticket, change status/priority, comment, register files.
// Every rule is checked again in the database (functions it_*). With "Ansicht als …" in test mode
// the action is done for the shown person and saved as "Caleb als Andreas".
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { emailTicketNotifications } from "@/lib/notify/email";
import { CATEGORIES, PRIORITIES, STATUSES } from "./types";

type Result = { ok: true; id: string; key: string } | { ok: false; error: string };

function code(message: string) {
  if (message.includes("act as not allowed")) return "previewOnly";
  if (message.includes("not allowed")) return "notAllowed";
  if (message.includes("check constraint") || message.includes("violates")) return "invalid";
  return "generic";
}

// For whom? Normal: yourself. "Ansicht als …": the shown person (only allowed in test mode).
async function actingFor(): Promise<{ as: string | null; blocked: boolean }> {
  const viewer = await getViewer();
  if (!viewer?.actingAs) return { as: null, blocked: false };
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
  });
  if (error || !data) return { ok: false, error: code(error?.message ?? "") };
  const r = data as { id: string; key: string };
  await emailTicketNotifications(r.id); // only for "dringend"
  revalidatePath("/", "layout");
  return { ok: true, id: r.id, key: r.key };
}

export async function createOwnTicket(formData: FormData) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("it_create", {
    p_title: String(formData.get("title") ?? "").slice(0, 200),
    p_description: String(formData.get("description") ?? "").slice(0, 10000),
    p_priority: pick(PRIORITIES, formData.get("priority"), "normal"),
    p_status: pick(STATUSES, formData.get("status"), "neu"),
  });
  if (error || !data) redirect(`/board/neu?fehler=${code(error?.message ?? "")}`);
  revalidatePath("/board");
  redirect(`/tickets/${(data as { key: string }).key}`);
}

// Drag & drop on the board, or the buttons on the ticket page
export async function moveTicket(id: string, status: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_update", { p_ticket: id, p_status: pick(STATUSES, status, "neu") });
  revalidatePath("/board");
  revalidatePath("/", "layout");
  return { ok: !error };
}

export async function updateTicketForm(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const key = String(formData.get("key") ?? "");
  const has = (k: string) => formData.has(k);
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_update", {
    p_ticket: id,
    p_status: has("status") ? pick(STATUSES, formData.get("status"), "neu") : null,
    p_priority: has("priority") ? pick(PRIORITIES, formData.get("priority"), "normal") : null,
    p_title: has("title") ? String(formData.get("title")).slice(0, 200) : null,
    p_description: has("description") ? String(formData.get("description")).slice(0, 10000) : null,
  });
  revalidatePath("/", "layout");
  redirect(`/tickets/${key}${error ? `?fehler=${code(error.message)}` : ""}`);
}

export async function commentTicket(ticketId: string, body: string): Promise<{ ok: boolean; error?: string }> {
  const { as, blocked } = await actingFor();
  if (blocked) return { ok: false, error: "previewOnly" };
  if (!body.trim()) return { ok: true };
  const supabase = await createClient();
  const { error } = await supabase.rpc("it_comment", { p_ticket: ticketId, p_body: body.slice(0, 10000), p_as: as });
  revalidatePath("/", "layout");
  return error ? { ok: false, error: code(error.message) } : { ok: true };
}

export async function registerTicketFile(ticketId: string, path: string, name: string, mime: string, size: number) {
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
  });
  return { ok: !error };
}

// Needed so client components can refresh after uploads
export async function refreshTicket(key: string) {
  revalidatePath(`/tickets/${key}`);
}
