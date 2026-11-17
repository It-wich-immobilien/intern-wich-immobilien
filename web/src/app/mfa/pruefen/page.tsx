// /mfa/pruefen – enter the authenticator code (every login)
import { getMessages } from "@/i18n/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { MfaCheck } from "@/components/auth/MfaCheck";
import { SignOutLink } from "@/components/auth/SignOutLink";

export default async function MfaCheckPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { t } = await getMessages();
  const { next } = await searchParams;

  return (
    <AuthCard title={t.mfa.check.title} intro={t.mfa.check.intro}>
      <MfaCheck t={t.mfa} pending={t.auth.pending} next={next ?? "/"} />
      <p className="mt-4 text-xs text-neutral-500">{t.mfa.check.lostPhone}</p>
      <SignOutLink label={t.dashboard.logout} />
    </AuthCard>
  );
}
