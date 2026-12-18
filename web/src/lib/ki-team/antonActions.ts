"use server";
// Anton (KI) – start the ad review, feedback per ad, lessons (WICH-7.5, migration 0064).
// Admins only; every function checks again in the database (require_admin_aal2).
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const text = (f: FormData, name: string, max = 2000) => String(f.get(name) ?? "").trim().slice(0, max);
const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);
// only relative paths inside the app as "back" target
const backTo = (f: FormData, fallback: string) => {
  const b = text(f, "back", 300);
  return b.startsWith("/") && !b.startsWith("//") ? b : fallback;
};

// button "Anton: Anzeigen bewerten" (KPIs tab) → opens the ticket (or the one already open)
// scope (0066): laufend = active or spend in 30 days (default) · aktiv = spend in 7 days · alle_90 = all with spend in 90 days
export async function startAntonReview(formData: FormData) {
  const umfang = String(formData.get("umfang") ?? "laufend");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("anton_anzeigen_start", {
    p_umfang: ["laufend", "aktiv", "alle_90"].includes(umfang) ? umfang : "laufend",
  });
  if (error || !data?.key) redirect(`/marketing?tab=kennzahlen&fehler=generic#anzeigen`);
  redirect(`/tickets/${data.key}`);
}

// feedback on one reviewed ad: richtig · teilweise · falsch (+ reason, correction → lesson proposal)
export async function setFeedback(formData: FormData) {
  const punkt = text(formData, "punkt", 40);
  const bewertung = text(formData, "bewertung", 20);
  const back = backTo(formData, "/marketing?tab=training");
  if (!isId(punkt) || !["richtig", "teilweise", "falsch"].includes(bewertung)) redirect(`${back}?fehler=missingFields`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("ki_feedback_set", {
    p_punkt: punkt,
    p_bewertung: bewertung,
    p_grund: text(formData, "grund") || null,
    p_korrektur: text(formData, "korrektur") || null,
  });
  if (error) redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=generic`);
  revalidatePath(back.split("?")[0].split("#")[0]);
  redirect(`${back}#p-${punkt}`);
}

// confirm / switch off / edit a lesson (training tab)
export async function setLesson(formData: FormData) {
  const id = Number(formData.get("id"));
  const status = text(formData, "status", 20);
  if (!Number.isInteger(id) || !["aktiv", "aus", "vorschlag"].includes(status)) redirect("/marketing?tab=training&fehler=missingFields");
  const supabase = await createClient();
  const { error } = await supabase.rpc("ki_lehre_set", { p_id: id, p_status: status, p_text: text(formData, "text", 1000) || null });
  if (error) redirect("/marketing?tab=training&fehler=generic");
  revalidatePath("/marketing");
  redirect("/marketing?tab=training#lehren");
}

// an admin writes a lesson himself → active at once
export async function addLesson(formData: FormData) {
  const lesson = text(formData, "text", 1000);
  if (lesson.length < 5) redirect("/marketing?tab=training&fehler=missingFields");
  const supabase = await createClient();
  const { error } = await supabase.rpc("ki_lehre_neu", { p_agent: "anton", p_text: lesson });
  if (error) redirect("/marketing?tab=training&fehler=generic");
  revalidatePath("/marketing");
  redirect("/marketing?tab=training#lehren");
}

// WICH-7.9 (Caleb 14.12.2026): "Umsetzen" on a card → the next step starts at once (0094 anton_punkt_umsetzen):
// an AI task for Theo (text, variants, page) or Greta (picture, while switched on), else a ticket for a person.
// Stays on Anton's ticket, so the next card can follow; the card then links to what was started.
const AKTIONEN = ["text", "varianten", "seite", "bild", "video", "budget", "pausieren", "einschalten", "umschichten"];
export async function startFollowUp(formData: FormData) {
  const punkt = text(formData, "punkt", 40);
  const aktion = text(formData, "aktion", 20);
  const back = backTo(formData, "/marketing?tab=team");
  const sep = back.includes("?") ? "&" : "?";
  if (!isId(punkt) || !AKTIONEN.includes(aktion)) redirect(`${back}${sep}fehler=missingFields#p-${punkt}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("anton_punkt_umsetzen", { p_punkt: punkt, p_aktion: aktion });
  if (error) redirect(`${back}${sep}fehler=${error.message.includes("missing fields") ? "missingFields" : "generic"}#p-${punkt}`);
  revalidatePath("/", "layout");
  redirect(`${back}#p-${punkt}`);
}

// 0095: "Regeln korrigieren" – Theo fixes only the rule violations in Anton's note (once per card)
export async function fixRules(formData: FormData) {
  const punkt = text(formData, "punkt", 40);
  const back = backTo(formData, "/marketing?tab=team");
  const sep = back.includes("?") ? "&" : "?";
  if (!isId(punkt)) redirect(`${back}${sep}fehler=missingFields`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("anton_regeln_korrigieren", { p_punkt: punkt });
  if (error) redirect(`${back}${sep}fehler=generic#p-${punkt}`);
  revalidatePath("/", "layout");
  redirect(`${back}#p-${punkt}`);
}
