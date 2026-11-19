// /auth/bestaetigen – the page the email link opens.
// Shows a button; only the click uses the one-time token (scanners don't click buttons).
import { redirect } from "next/navigation";
import { getMessages } from "@/i18n/server";
import { confirmEmailLink } from "@/lib/auth/actions";
import { AuthCard } from "@/components/auth/AuthCard";
import { SubmitButton } from "@/components/ui/SubmitButton";

type Params = { token_hash?: string; type?: string; next?: string };

export default async function ConfirmLinkPage({ searchParams }: { searchParams: Promise<Params> }) {
  const { t } = await getMessages();
  const { token_hash, type, next } = await searchParams;
  if (!token_hash || !type) redirect("/anmelden?fehler=link");

  const isRecovery = type === "recovery";
  const texts = isRecovery
    ? { title: t.auth.confirm.recoveryTitle, intro: t.auth.confirm.recoveryText, button: t.auth.confirm.recoveryButton }
    : { title: t.auth.confirm.emailTitle, intro: t.auth.confirm.emailText, button: t.auth.confirm.emailButton };

  return (
    <AuthCard title={texts.title} intro={texts.intro}>
      <form action={confirmEmailLink}>
        <input type="hidden" name="token_hash" value={token_hash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next ?? "/"} />
        <SubmitButton label={texts.button} pendingLabel={t.auth.pending} />
      </form>
    </AuthCard>
  );
}
