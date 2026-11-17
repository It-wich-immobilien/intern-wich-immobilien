"use server";
// Authenticator app (TOTP): set up and check the 6-digit code.
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type EnrollState =
  | { status: "idle" }
  | { status: "error"; error: "enrollFailed" }
  | { status: "ready"; factorId: string; qrCode: string; secret: string };

export type CodeState = { status: "idle" } | { status: "error"; error: "invalidCode" | "missingFields" | "generic" };

function safeNext(value: FormDataEntryValue | null) {
  const v = String(value ?? "");
  return v.startsWith("/") && !v.startsWith("//") ? v : "/";
}

function readCode(formData: FormData) {
  return String(formData.get("code") ?? "").replace(/\s/g, "");
}

// Step 1 of setup: create a new authenticator entry and get its QR code.
export async function startEnrollment(): Promise<EnrollState> {
  const supabase = await createClient();

  // Remove half-finished setups (e.g. page was reloaded before the code was entered).
  const { data: factors } = await supabase.auth.mfa.listFactors();
  for (const f of factors?.all ?? []) {
    if (f.factor_type === "totp" && f.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Authenticator",
    issuer: "Wich Intern", // name shown in the authenticator app
  });
  if (error || !data) return { status: "error", error: "enrollFailed" };

  return { status: "ready", factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

// Step 2 of setup: the first code from the app proves the setup worked.
export async function verifyEnrollment(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const factorId = String(formData.get("factorId") ?? "");
  const code = readCode(formData);
  if (!factorId || code.length !== 6) return { status: "error", error: "invalidCode" };

  const supabase = await createClient();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { status: "error", error: "invalidCode" };

  await supabase.rpc("log_event", { p_action: "mfa_enrolled", p_entity: "user" });
  redirect(safeNext(formData.get("next")));
}

// Every login: check the code from the app.
export async function verifyLoginCode(_prev: CodeState, formData: FormData): Promise<CodeState> {
  const code = readCode(formData);
  if (code.length !== 6) return { status: "error", error: "invalidCode" };

  const supabase = await createClient();
  const { data: factors } = await supabase.auth.mfa.listFactors();
  const factor = factors?.totp?.[0]; // verified authenticator
  if (!factor) redirect("/mfa/einrichten");

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { status: "error", error: "invalidCode" };

  await supabase.rpc("log_event", { p_action: "login_mfa", p_entity: "session" });
  redirect(safeNext(formData.get("next")));
}
