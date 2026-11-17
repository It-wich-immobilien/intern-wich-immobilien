"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signUp, type AuthState } from "@/lib/auth/actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ResendButton } from "@/components/auth/ResendButton";

export function RegisterForm({ t }: { t: Messages["auth"] }) {
  const [state, action] = useActionState<AuthState, FormData>(signUp, { status: "idle" });

  // After a successful sign-up, only show the "check your inbox" message.
  if (state.status === "success") {
    return (
      <div className="space-y-4">
        <Alert kind="success">{t.register.success}</Alert>
        {state.email && <ResendButton email={state.email} kind="signup" t={t.resend} startWithCooldown />}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4">
      {state.status === "error" && <Alert kind="error">{t.errors[state.error]}</Alert>}

      <Field label={t.email} name="email" type="email" autoComplete="email" required />
      <Field
        label={t.password}
        name="password"
        type="password"
        autoComplete="new-password"
        minLength={12}
        hint={t.passwordHint}
        required
      />
      <Field
        label={t.passwordConfirm}
        name="passwordConfirm"
        type="password"
        autoComplete="new-password"
        minLength={12}
        required
      />

      <SubmitButton label={t.register.submit} pendingLabel={t.pending} />

      <p className="text-sm text-neutral-600">
        {t.register.haveAccount}{" "}
        <Link href="/anmelden" className="underline hover:text-neutral-900">
          {t.register.login}
        </Link>
      </p>
    </form>
  );
}
