"use server";
// Admin dashboard actions. Every function in the database checks again: admin + authenticator code.
// Every change is written to the activity log with the admin's name.
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

function code(message: string) {
  if (message.includes("already registered")) return "alreadyRegistered";
  if (message.includes("invalid email")) return "invalidEmail";
  if (message.includes("selbst entziehen")) return "selfAdmin";
  if (message.includes("selbst deaktivieren")) return "selfDeactivate";
  if (message.includes("aktiver Admin")) return "lastAdmin";
  if (message.includes("anderer Admin")) return "selfMfa";
  if (message.includes("not allowed")) return "notAllowed";
  return "generic";
}

function back(path: string, error?: { message: string } | null, ok = "1") {
  revalidatePath("/admin", "layout");
  redirect(`${path}?${error ? `fehler=${code(error.message)}` : `ok=${ok}`}`);
}

const roles = (formData: FormData) => formData.getAll("role").map(String).filter(Boolean);

export async function inviteAction(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_invite", {
    p_email: String(formData.get("email") ?? ""),
    p_name: String(formData.get("full_name") ?? ""),
    p_roles: roles(formData),
  });
  back("/admin/personen", error, "invited");
}

export async function removeInviteAction(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_remove_invite", { p_email: String(formData.get("email") ?? "") });
  back("/admin/personen", error);
}

export async function setRolesAction(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_roles", { p_user: userId, p_roles: roles(formData) });
  back(`/admin/personen/${userId}`, error);
}

export async function setActiveAction(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_active", { p_user: userId, p_active: formData.get("active") === "1" });
  back(`/admin/personen/${userId}`, error);
}

export async function resetMfaAction(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  if (formData.get("confirm") !== "on") redirect(`/admin/personen/${userId}?fehler=confirm`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_reset_mfa", { p_user: userId });
  back(`/admin/personen/${userId}`, error);
}

// WICH-3.1: onOffice user + test account flag
export async function setPersonMetaAction(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_person_meta", {
    p_user: userId,
    p_onoffice: String(formData.get("onoffice_user_id") ?? ""),
    p_is_test: formData.get("is_test") === "on",
  });
  back(`/admin/personen/${userId}`, error);
}

// WICH-3.1: "Ansicht als …" mode – full (wich-dev only) or preview
export async function setActAsModeAction(formData: FormData) {
  const mode = formData.get("mode") === "full" ? "full" : "preview";
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_setting", { p_key: "act_as_mode", p_value: mode });
  back("/admin", error);
}

// WICH-3.4: copy onOffice data now (instead of waiting up to 15 minutes) – admins only
export async function syncOnOfficeAction() {
  const supabase = await createClient();
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) redirect("/admin?fehler=notAllowed");
  const { runOnOfficeSync } = await import("@/lib/onoffice/sync");
  const res = await runOnOfficeSync();
  redirect(res.ok ? "/admin?ok=onoffice" : "/admin?fehler=onoffice");
}

// Placeholder account → can sign in now (then "Passwort vergessen" + authenticator)
export async function unlockPlaceholderAction(formData: FormData) {
  const userId = String(formData.get("user_id") ?? "");
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_unlock_placeholder", { p_user: userId });
  back(`/admin/personen/${userId}`, error);
}

// Neuigkeit an alle (0034): Benachrichtigung in der Glocke für alle aktiven Personen, optional mit Wiki-Seite.
export async function sendNewsAction(formData: FormData) {
  const title = String(formData.get("title") ?? "").trim().slice(0, 200);
  const path = String(formData.get("path") ?? "").trim().replace(/^\/?wiki\//, "").replace(/^\/+|\/+$/g, "");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("admin_send_news", { p_title: title, p_path: path || null });
  if (error) {
    const m = error.message;
    const c = ["alreadySent", "pageNotFound", "missingFields", "notAllowed"].find((k) => m.includes(k)) ?? "generic";
    redirect(`/admin?neuigkeit=${c}#neuigkeit`);
  }
  revalidatePath("/", "layout");
  redirect(`/admin?neuigkeit=ok&n=${Number(data) || 0}#neuigkeit`);
}
