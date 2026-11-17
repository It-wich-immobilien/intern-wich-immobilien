"use client";
// Authenticator setup: 1) show QR code  2) scan it  3) enter the first code.
import { useActionState } from "react";
import { startEnrollment, verifyEnrollment, type CodeState, type EnrollState } from "@/lib/auth/mfa-actions";
import type { Messages } from "@/i18n/config";
import { Field } from "@/components/ui/Field";
import { Alert } from "@/components/ui/Alert";
import { SubmitButton } from "@/components/ui/SubmitButton";

type Props = { t: Messages["mfa"]; pending: string; next: string };

export function MfaSetup({ t, pending, next }: Props) {
  const [enroll, start] = useActionState<EnrollState, FormData>(startEnrollment, { status: "idle" });
  const [check, verify] = useActionState<CodeState, FormData>(verifyEnrollment, { status: "idle" });

  if (enroll.status !== "ready") {
    return (
      <form action={start} className="space-y-4">
        {enroll.status === "error" && <Alert kind="error">{t.errors.enrollFailed}</Alert>}
        <p className="text-sm text-neutral-600">{t.appsHint}</p>
        <SubmitButton label={t.setup.start} pendingLabel={pending} />
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <ol className="list-decimal space-y-1 pl-5 text-sm text-neutral-700">
        <li>{t.setup.step1}</li>
        <li>{t.setup.step2}</li>
        <li>{t.setup.step3}</li>
      </ol>

      <div className="flex justify-center rounded-md border border-neutral-200 bg-white p-4">
        {/* QR code comes from Supabase as an SVG data URL */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={enroll.qrCode} alt={t.setup.qrAlt} width={200} height={200} />
      </div>

      <details className="text-sm text-neutral-600">
        <summary className="cursor-pointer">{t.setup.manual}</summary>
        <code className="mt-2 block break-all rounded bg-neutral-100 p-2 text-neutral-900">{enroll.secret}</code>
      </details>

      <form action={verify} className="space-y-4">
        {check.status === "error" && <Alert kind="error">{t.errors[check.error]}</Alert>}
        <input type="hidden" name="factorId" value={enroll.factorId} />
        <input type="hidden" name="next" value={next} />
        <Field
          label={t.codeLabel}
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9 ]{6,7}"
          maxLength={7}
          required
        />
        <SubmitButton label={t.setup.submit} pendingLabel={pending} />
      </form>
    </div>
  );
}
