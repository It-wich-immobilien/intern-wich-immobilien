"use client";
import { useActionState } from "react";
import { updatePassword, type AuthState } from "@/lib/auth/actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function NewPasswordForm({ t }: { t: Messages["auth"] }) {
  const [state, action] = useActionState<AuthState, FormData>(updatePassword, { status: "idle" });

  return (
    <form action={action} className="space-y-4">
      {state.status === "error" && <Alert kind="error">{t.errors[state.error]}</Alert>}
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
      <SubmitButton label={t.newPassword.submit} pendingLabel={t.pending} />
    </form>
  );
}
