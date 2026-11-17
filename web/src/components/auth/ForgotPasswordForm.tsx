"use client";
import Link from "next/link";
import { useActionState } from "react";
import { requestPasswordReset, type AuthState } from "@/lib/auth/actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function ForgotPasswordForm({ t }: { t: Messages["auth"] }) {
  const [state, action] = useActionState<AuthState, FormData>(requestPasswordReset, { status: "idle" });

  return (
    <div className="space-y-4">
      {state.status === "success" ? (
        <Alert kind="success">{t.forgot.success}</Alert>
      ) : (
        <form action={action} className="space-y-4">
          {state.status === "error" && <Alert kind="error">{t.errors[state.error]}</Alert>}
          <Field label={t.email} name="email" type="email" autoComplete="email" required />
          <SubmitButton label={t.forgot.submit} pendingLabel={t.pending} />
        </form>
      )}
      <Link href="/anmelden" className="block text-sm text-neutral-600 underline hover:text-neutral-900">
        {t.forgot.back}
      </Link>
    </div>
  );
}
