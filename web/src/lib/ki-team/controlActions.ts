"use server";
// WICH-7.4 Steuerung des KI-Teams (nur Admins mit Authenticator – prüft die Datenbank, Migration 0053):
// Team ein/aus, Monatsbudget, jeder Assistent ein/aus.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

const BACK = "/ki-team/steuerung";

export async function setTeamForm(formData: FormData) {
  const supabase = await createClient();
  const enabled = formData.get("enabled");
  const budget = String(formData.get("budget") ?? "").replace(",", ".").trim();
  const { error } = await supabase.rpc("ki_control_set_team", {
    p_enabled: enabled === null ? null : enabled === "1",
    p_budget_eur: budget ? Math.max(0, Math.min(10000, Number(budget))) : null,
  });
  revalidatePath(BACK);
  redirect(error ? `${BACK}?fehler=1` : BACK);
}

export async function setAssistantForm(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("ki_control_set_assistant", {
    p_agent: String(formData.get("agent") ?? ""),
    p_enabled: formData.get("enabled") === "1",
  });
  revalidatePath(BACK);
  redirect(error ? `${BACK}?fehler=1` : BACK);
}
