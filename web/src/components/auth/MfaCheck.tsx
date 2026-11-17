"use client";
// Second login step: enter the 6-digit code from the authenticator app.
import { useActionState } from "react";
import { verifyLoginCode, type CodeState } from "@/lib/auth/mfa-actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";

export function MfaCheck({ t, pending, next }: { t: Messages["mfa"]; pending: string; next: string }) {
  const [state, action] = useActionState<CodeState, FormData>(verifyLoginCode, { status: "idle" });

  return (
    <form action={action} className="space-y-4">
      {state.status === "error" && <Alert kind="error">{t.errors[state.error]}</Alert>}
      <input type="hidden" name="next" value={next} />
      <Field
        label={t.codeLabel}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]{6,7}"
        maxLength={7}
        autoFocus
        required
      />
      <SubmitButton label={t.check.submit} pendingLabel={pending} />
    </form>
  );
}
