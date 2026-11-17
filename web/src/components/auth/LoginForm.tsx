"use client";
import Link from "next/link";
import { useActionState } from "react";
import { signIn, type AuthState } from "@/lib/auth/actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function LoginForm({ t, linkError }: { t: Messages["auth"]; linkError: boolean }) {
  const [state, action] = useActionState<AuthState, FormData>(signIn, { status: "idle" });

  return (
    <form action={action} className="space-y-4">
      {linkError && state.status === "idle" && <Alert kind="error">{t.errors.linkInvalid}</Alert>}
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
  );
}
