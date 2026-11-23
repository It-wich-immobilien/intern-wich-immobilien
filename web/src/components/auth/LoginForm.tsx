"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn, type AuthState } from "@/lib/auth/actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { ResendButton } from "@/components/auth/ResendButton";

export function LoginForm({ t, linkError, lockedError = false }: { t: Messages["auth"]; linkError: boolean; lockedError?: boolean }) {
  const [state, action] = useActionState<AuthState, FormData>(signIn, { status: "idle" });

  // Email not confirmed yet: offer to send the confirmation email again.
  const unconfirmedEmail =
    state.status === "error" && state.error === "emailNotConfirmed" ? state.email : undefined;

  return (
    <div className="space-y-6">
      <form action={action} className="space-y-4">
        {linkError && state.status === "idle" && <Alert kind="error">{t.errors.linkInvalid}</Alert>}
        {lockedError && state.status === "idle" && <Alert kind="error">{t.errors.accountLocked}</Alert>}
        {state.status === "error" && <Alert kind="error">{t.errors[state.error]}</Alert>}

        <Field label={t.email} name="email" type="email" autoComplete="email" required />
        <Field label={t.password} name="password" type="password" autoComplete="current-password" required />

        <SubmitButton label={t.login.submit} pendingLabel={t.pending} />

        <div className="flex justify-between text-sm">
          <Link href="/passwort-vergessen" className="text-neutral-600 underline hover:text-neutral-900">
            {t.login.forgot}
          </Link>
          <span className="text-neutral-600">
            {t.login.noAccount}{" "}
            <Link href="/registrieren" className="underline hover:text-neutral-900">
              {t.login.register}
            </Link>
          </span>
        </div>
      </form>

      {unconfirmedEmail && (
        <div className="border-t border-neutral-200 pt-4">
          <ResendButton key={unconfirmedEmail} email={unconfirmedEmail} kind="signup" t={t.resend} startWithCooldown={false} />
        </div>
      )}
    </div>
  );
}
