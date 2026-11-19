"use client";
// "E-Mail erneut senden" with a 60-second wait (Supabase allows one email per minute).
import { useActionState, useEffect, useState } from "react";
import { resendEmail, type ResendState } from "@/lib/auth/actions";
import type { Messages } from "@/i18n/config";
import { Alert } from "@/components/ui/Alert";

const COOLDOWN_SECONDS = 60;

type Props = {
  email: string;
  kind: "signup" | "recovery";
  t: Messages["auth"]["resend"];
  /** true when an email was just sent (after registering / requesting a reset) */
  startWithCooldown: boolean;
};

export function ResendButton({ email, kind, t, startWithCooldown }: Props) {
  const [secondsLeft, setSecondsLeft] = useState(startWithCooldown ? COOLDOWN_SECONDS : 0);

  const [state, action, pending] = useActionState<ResendState, FormData>(async (prev, formData) => {
    const result = await resendEmail(prev, formData);
    if (result.status === "sent") setSecondsLeft(COOLDOWN_SECONDS);
    return result;
  }, { status: "idle" });

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const waiting = secondsLeft > 0;

  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="email" value={email} />
      <input type="hidden" name="kind" value={kind} />

      {state.status === "sent" && <Alert kind="success">{t.sent}</Alert>}
      {state.status === "error" && <Alert kind="error">{t.rateLimited}</Alert>}

      <p className="text-sm text-neutral-600">{t.notReceived}</p>
      <button
        type="submit"
        disabled={waiting || pending}
        className="w-full rounded-md border border-neutral-300 bg-white px-4 py-2 font-medium text-neutral-900 transition-colors hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? t.sending : waiting ? t.wait.replace("{s}", String(secondsLeft)) : t.button}
      </button>
    </form>
  );
}
