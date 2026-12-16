"use server";
// Questions on a ticket between management and IT & KI (WICH-26.1): ask, answer with one tap, follow-up, seen,
// and the phone registration. Every rule is checked again in the database (functions question_*).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/shell/viewer";
import { sendPendingPush } from "@/lib/push/send";
import { vapidKeys } from "@/lib/push/webpush";
import { draftWithOlivia, type Draft, type Fact, type Kind } from "@/lib/questions/olivia";
import { getLocale } from "@/i18n/server";

function code(message: string) {
  if (message.includes("act as not allowed")) return "previewOnly";
  if (message.includes("reason required")) return "reasonRequired";
  if (message.includes("missing fields")) return "missingFields";
  if (message.includes("cost missing")) return "costMissing";
  if (message.includes("undo expired")) return "undoExpired";
  if (message.includes("too many choices")) return "tooManyChoices";
  if (message.includes("invalid answer")) return "invalidAnswer";
  if (message.includes("not allowed")) return "notAllowed";
  return "generic";
}

// "Ansicht als …": only in full test mode, like the other ticket actions
async function actingFor(): Promise<{ as: string | null; blocked: boolean }> {
  const viewer = await getViewer();
  if (!viewer?.actingAs) return { as: null, blocked: false };
  if (viewer.actingAs.isPlaceholder) return { as: null, blocked: true };
  return viewer.actMode === "full" ? { as: viewer.actingAs.id, blocked: false } : { as: null, blocked: true };
}

// only relative addresses inside Wich Intern
const back = (v: FormDataEntryValue | null, fallback: string) => {
  const s = String(v ?? "");
  return s.startsWith("/") && !s.startsWith("//") ? s : fallback;
};
const withParam = (url: string, key: string, value: string) => {
  const [path, hash] = url.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}${key}=${encodeURIComponent(value)}${hash ? `#${hash}` : ""}`;
};

async function afterChange() {
  revalidatePath("/", "layout");
  // send the phone messages AFTER the answer went back to the browser: the click feels instant,
  // and a slow push service never blocks it. Missed ones are sent by the scheduled job (/api/cron).
  after(async () => {
    try {
      await sendPendingPush();
    } catch (e) {
      console.error("[push]", e instanceof Error ? e.message : e);
    }
  });
}

export async function askQuestion(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const to = back(formData.get("back"), `/tickets/${key}`);
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const choices = [1, 2, 3].map((i) => String(formData.get(`choice${i}`) ?? "").trim()).filter(Boolean);
  const supabase = await createClient();
  const info = formData.get("kind") === "info";
  const { error } = info
    ? await supabase.rpc("question_inform", {
        p_ticket: String(formData.get("ticket") ?? ""),
        p_to: String(formData.get("to") ?? ""),
        p_title: String(formData.get("title") ?? ""),
        p_short: String(formData.get("short") ?? ""),
        p_more: String(formData.get("more") ?? ""),
        p_as: as,
      })
    : await supabase.rpc("question_ask", {
        p_ticket: String(formData.get("ticket") ?? ""),
        p_to: String(formData.get("to") ?? ""),
        p_title: String(formData.get("title") ?? ""),
        p_short: String(formData.get("short") ?? ""),
        p_suggestion: String(formData.get("suggestion") ?? ""),
        p_choices: choices,
        p_more: String(formData.get("more") ?? ""),
        p_as: as,
      });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "frage", info ? "info" : "gestellt"));
}

export async function answerQuestion(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const kind = String(formData.get("kind") ?? "");
  const text = String(formData.get("text") ?? "");
  const supabase = await createClient();
  const { error } =
    kind === "rueckfrage"
      ? await supabase.rpc("question_followup", { p_question: id, p_text: text, p_as: as })
      : await supabase.rpc("question_answer", { p_question: id, p_kind: kind, p_text: text, p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  // screen 1-10: "Ja gesendet." with "Rückgängig" – also for a Rückfrage (Caleb 16.12.)
  redirect(withParam(withParam(withParam(to, "rueck", id), "was", kind), "um", String(Date.now())));
}

// take an answer back (for 2 minutes, checked in the database)
export async function undoAnswer(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } =
    formData.get("kind") === "rueckfrage"
      ? await supabase.rpc("question_followup_undo", { p_question: id, p_as: as })
      : await supabase.rpc("question_answer_undo", { p_question: id, p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "zurueck", "1"));
}

// Nachtrag: add a note while the other side is on it (who is on it does not change)
export async function addNote(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_note", { p_question: id, p_text: String(formData.get("text") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "gesendet", "1"));
}

export async function answerFollowup(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_followup_answer", { p_question: id, p_text: String(formData.get("text") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "gesendet", "1"));
}

export async function markSeen(formData: FormData) {
  const id = String(formData.get("id") ?? "");
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_seen", { p_question: id, p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/", "layout");
  redirect(to);
}

// ---- money (G1–G5) ----
export async function reportPurchase(formData: FormData) {
  const key = String(formData.get("key") ?? "");
  const to = back(formData.get("back"), `/tickets/${key}`);
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const raw = String(formData.get("amount") ?? "").trim();
  // German "1.234,50" or "49,90"; also "49.90"
  const amount = Number(raw.includes(",") ? raw.replace(/\./g, "").replace(",", ".") : raw);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("purchase_report", {
    p_ticket: String(formData.get("ticket") ?? ""),
    p_to: String(formData.get("to") ?? ""),
    p_what: String(formData.get("what") ?? ""),
    p_amount: Number.isFinite(amount) ? amount : 0,
    p_recurring: formData.get("recurring") === "on",
    p_why: String(formData.get("why") ?? ""),
    p_as: as,
  });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "kauf", String(data ?? "info")));
}

export async function bookPurchase(formData: FormData) {
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("purchase_booked", { p_purchase: String(formData.get("id") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/", "layout");
  redirect(to);
}

// "Ja" became "Nein" after booking (A10): IT & KI reports how it was undone
export async function undoPurchase(formData: FormData) {
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("purchase_undo", { p_purchase: String(formData.get("id") ?? ""), p_result: String(formData.get("result") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  await afterChange();
  redirect(withParam(to, "gesendet", "1"));
}

// ---- limits (G4) and rules (G7): only management ----
export async function setLimits(formData: FormData) {
  const to = "/bei-mir#regeln";
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const num = (k: string) => Number(String(formData.get(k) ?? "").replace(",", "."));
  const supabase = await createClient();
  const { error } = await supabase.rpc("ticket_limits_set", { p_single: num("single"), p_month: num("month"), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/bei-mir");
  redirect(withParam(to, "gesendet", "1"));
}

export async function setRule(formData: FormData) {
  const to = "/bei-mir#regeln";
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("ticket_rule_set", {
    p_rule: String(formData.get("id") ?? ""),
    p_text: String(formData.get("text") ?? ""),
    p_active: formData.get("active") === "on",
    p_as: as,
  });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/bei-mir");
  redirect(withParam(to, "gesendet", "1"));
}

// ---- "+ Neu": Olivia (KI) drafts, the person checks and sends (O3) ----
export async function oliviaDraft(text: string, kind: Kind): Promise<Draft | null> {
  const viewer = await getViewer();
  if (!viewer || !text.trim() || !["frage", "info", "kauf"].includes(kind)) return null;
  // IT & KI first: someone with both roles writes as IT & KI here (Caleb)
  return draftWithOlivia(text, viewer.viewAdmin ? "IT & KI" : "Geschäftsführung", kind, (await getLocale()) === "en");
}

// Returns an error code instead of leaving the page, so the check screen keeps everything (Caleb 16.12.)
export async function sendNew(_prev: { error: string } | null, formData: FormData): Promise<{ error: string } | null> {
  const { as, blocked } = await actingFor();
  if (blocked) return { error: "previewOnly" };
  let d: Draft;
  try {
    d = JSON.parse(String(formData.get("draft") ?? "")) as Draft;
  } catch {
    return { error: "generic" };
  }
  // without a ticket is allowed; it can be linked later (Caleb 16.12.)
  const ticket = String(formData.get("ticket") ?? "") || null;
  const person = String(formData.get("to") ?? "");
  // what was missing: filled in → a fact; left empty → "Noch offen, klärt IT & KI" (O1)
  const facts: Fact[] = [
    ...(d.angaben ?? []),
    ...(d.fehlt ?? []).map((f, i) => {
      const v = String(formData.get(`fehlt${i}`) ?? "").trim();
      return { name: f.name, wert: v, offen: !v };
    }),
  ];
  const more = d.ohneOlivia ? "" : d.original;
  // the writer's choice decides the way (Caleb 16.12.); older drafts without a choice: as before
  const kind: Kind = d.wahl ?? (d.kosten && d.kosten.euro > 0 ? "kauf" : d.art === "info" ? "info" : "frage");
  if (kind === "kauf") {
    // amount typed in on the check screen (when Olivia found none in the text)
    const typed = Number(String(formData.get("kostenEuro") ?? "").replace(",", "."));
    if (Number.isFinite(typed) && typed > 0) {
      d.kosten = { euro: Math.round(typed * 100) / 100, monatlich: formData.get("kostenMonat") === "1", schon_bezahlt: false, was: d.kosten?.was ?? "" };
    }
    if (!d.kosten || !(d.kosten.euro > 0)) return { error: "costMissing" };
  }
  const supabase = await createClient();
  const { error } =
    kind === "kauf" && d.kosten
      ? await supabase.rpc("purchase_report", {
          p_ticket: ticket, p_to: person, p_what: d.kosten.was || d.ueberschrift, p_amount: d.kosten.euro, p_recurring: d.kosten.monatlich,
          p_why: d.kurztext, p_as: as, p_title: d.ueberschrift, p_more: more, p_facts: facts,
        })
      : kind === "info"
        ? await supabase.rpc("question_inform", { p_ticket: ticket, p_to: person, p_title: d.ueberschrift, p_short: d.kurztext, p_more: more, p_as: as, p_facts: facts })
        : await supabase.rpc("question_ask", {
            p_ticket: ticket, p_to: person, p_title: d.ueberschrift, p_short: d.kurztext, p_suggestion: "", p_choices: d.antworten ?? [],
            p_more: more, p_as: as, p_facts: facts,
          });
  if (error) return { error: code(error.message) };
  await afterChange();
  redirect("/bei-mir?tab=andere&gesendet=1");
}

// link a question to a ticket later (or move it)
export async function linkTicket(formData: FormData) {
  const to = back(formData.get("back"), "/bei-mir");
  const { as, blocked } = await actingFor();
  if (blocked) redirect(withParam(to, "frageFehler", "previewOnly"));
  const supabase = await createClient();
  const { error } = await supabase.rpc("question_link_ticket", { p_question: String(formData.get("id") ?? ""), p_ticket: String(formData.get("ticket") ?? ""), p_as: as });
  if (error) redirect(withParam(to, "frageFehler", code(error.message)));
  revalidatePath("/", "layout");
  redirect(withParam(to, "gesendet", "1"));
}

// ---- phone ----
export async function pushPublicKey(): Promise<string | null> {
  return vapidKeys()?.publicKey ?? null;
}

export async function savePushDevice(sub: { endpoint: string; p256dh: string; auth: string; label: string }): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_device_save", { p_endpoint: sub.endpoint, p_p256dh: sub.p256dh, p_auth: sub.auth, p_label: sub.label });
  if (error) console.error("[push] save", error.message);
  return { ok: !error };
}

export async function removePushDevice(endpoint: string): Promise<{ ok: boolean }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("push_device_remove", { p_endpoint: endpoint });
  return { ok: !error };
}

// "Test senden": a message to your own phone, to check that it arrives
export async function sendTestPush(): Promise<{ ok: boolean; sent: number; reason?: string }> {
  const viewer = await getViewer();
  if (!viewer) return { ok: false, sent: 0, reason: "login" };
  const supabase = await createClient();
  const { data: devs } = await supabase.from("push_devices").select("endpoint, p256dh, auth").eq("user_id", viewer.realId);
  const keys = vapidKeys();
  if (!keys) return { ok: false, sent: 0, reason: "keys" };
  const { sendPush } = await import("@/lib/push/webpush");
  let sent = 0;
  for (const d of (devs ?? []) as { endpoint: string; p256dh: string; auth: string }[]) {
    const r = await sendPush(d, { title: "Wich Intern", body: "Test: Meldungen kommen an.", url: "/bei-mir", tag: "test" }, keys);
    if (r.ok) sent++;
  }
  return { ok: sent > 0, sent, reason: sent ? undefined : (devs ?? []).length ? "failed" : "noDevice" };
}
