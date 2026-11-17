// /mfa/einrichten – first-time authenticator setup (required for everyone)
import { getMessages } from "@/i18n/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { MfaSetup } from "@/components/auth/MfaSetup";
import { SignOutLink } from "@/components/auth/SignOutLink";

export default async function MfaSetupPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { t } = await getMessages();
  const { next } = await searchParams;

  return (
    <AuthCard title={t.mfa.setup.title} intro={t.mfa.setup.intro}>
      <MfaSetup t={t.mfa} pending={t.auth.pending} next={next ?? "/"} />
      <SignOutLink label={t.dashboard.logout} />
    </AuthCard>
  );
}
