"use server";
// Everything that talks to Supabase Auth runs here, on the server.
// The forms call these functions; they return an error key or redirect.
import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type AuthErrorKey =
  | "missingFields"
  | "invalidCredentials"
  | "emailNotConfirmed"
  | "notAllowed"
  | "weakPassword"
  | "passwordTooShort"
  | "passwordsDontMatch"
  | "rateLimited"
  | "generic";

export type AuthState =
  | { status: "idle" }
  | { status: "error"; error: AuthErrorKey; email?: string }
  | { status: "success"; email?: string };

export type ResendState = { status: "idle" } | { status: "sent" } | { status: "error"; error: "rateLimited" | "generic" };

const MIN_PASSWORD_LENGTH = 12;

// Where links in emails point to. localhost while building, the real domain later.
function siteUrl() {
  return process.env.SITE_URL ?? "http://localhost:3000";
}

function field(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim();
}

// Turns Supabase's technical errors into our own keys (texts live in de.json / en.json).
function toErrorKey(error: { code?: string; status?: number; message?: string }): AuthErrorKey {
  switch (error.code) {
    case "invalid_credentials":
      return "invalidCredentials";
    case "email_not_confirmed":
      return "emailNotConfirmed";
    case "weak_password":
      return "weakPassword";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "rateLimited";
  }
  // Rejected by our allowlist hook (see 0001_foundation.sql, section 6)
  if (error.status === 403 || error.message?.includes("freigeschaltet")) return "notAllowed";
  if (error.status === 429) return "rateLimited";
  return "generic";
}

function checkNewPassword(password: string, confirm: string): AuthErrorKey | null {
  if (password.length < MIN_PASSWORD_LENGTH) return "passwordTooShort";
  if (password !== confirm) return "passwordsDontMatch";
  return null;
}

export async function signIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = field(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { status: "error", error: "missingFields" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const key = toErrorKey(error);
    // Keep the email so the page can offer "send confirmation email again".
    return key === "emailNotConfirmed" ? { status: "error", error: key, email } : { status: "error", error: key };
  }

  await supabase.rpc("log_event", { p_action: "login", p_entity: "session" });
  redirect("/");
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = field(formData, "email").toLowerCase();
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("passwordConfirm") ?? "");
  if (!email || !password || !confirm) return { status: "error", error: "missingFields" };

  const problem = checkNewPassword(password, confirm);
  if (problem) return { status: "error", error: problem };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: `${siteUrl()}/auth/confirm` },
  });
  if (error) return { status: "error", error: toErrorKey(error) };

  return { status: "success", email };
}

export async function requestPasswordReset(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = field(formData, "email").toLowerCase();
  if (!email) return { status: "error", error: "missingFields" };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${siteUrl()}/auth/confirm?next=/passwort-neu`,
  });
  // Only show rate-limit errors. Everything else shows the same neutral message,
  // so nobody can find out which email addresses have an account.
  if (error && toErrorKey(error) === "rateLimited") return { status: "error", error: "rateLimited" };

  return { status: "success", email };
}

export async function updatePassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("passwordConfirm") ?? "");

  const problem = checkNewPassword(password, confirm);
  if (problem) return { status: "error", error: problem };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { status: "error", error: toErrorKey(error) };

  await supabase.rpc("log_event", { p_action: "password_changed", p_entity: "user" });
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.rpc("log_event", { p_action: "logout", p_entity: "session" });
  await supabase.auth.signOut();
  (await cookies()).delete("view_as"); // end "Ansicht als …" on sign-out
  redirect("/anmelden");
}

// Called by the button on /auth/bestaetigen. Uses the one-time token from the email link.
const LINK_TYPES: EmailOtpType[] = ["email", "signup", "recovery", "invite", "magiclink", "email_change"];

export async function confirmEmailLink(formData: FormData) {
  const tokenHash = field(formData, "token_hash");
  const type = field(formData, "type") as EmailOtpType;
  const nextValue = field(formData, "next");
  const next = nextValue.startsWith("/") && !nextValue.startsWith("//") ? nextValue : "/";

  if (!tokenHash || !LINK_TYPES.includes(type)) redirect("/anmelden?fehler=link");

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
  // Gesperrtes Konto (z. B. Platzhalter noch nicht freigeschaltet) – eigene Meldung statt "Link ungültig"
  if (error) redirect(error.code === "user_banned" ? "/anmelden?fehler=gesperrt" : "/anmelden?fehler=link");

  await supabase.rpc("log_event", {
    p_action: type === "recovery" ? "password_reset_link_used" : "email_confirmed",
    p_entity: "user",
  });
  redirect(next);
}

// "Send again" button: confirmation email (kind=signup) or password reset email (kind=recovery).
export async function resendEmail(_prev: ResendState, formData: FormData): Promise<ResendState> {
  const email = field(formData, "email").toLowerCase();
  const kind = field(formData, "kind");
  if (!email) return { status: "error", error: "generic" };

  const supabase = await createClient();
  const { error } =
    kind === "recovery"
      ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/confirm?next=/passwort-neu` })
      : await supabase.auth.resend({
          type: "signup",
          email,
          options: { emailRedirectTo: `${siteUrl()}/auth/confirm` },
        });

  if (error && toErrorKey(error) === "rateLimited") return { status: "error", error: "rateLimited" };
  // Other errors are not shown, so nobody can find out which addresses have an account.
  return { status: "sent" };
}
