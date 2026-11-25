// /anmelden – login page
import { getMessages } from "@/i18n/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const { t } = await getMessages();
  const { fehler } = await searchParams;

  return (
    <AuthCard title={t.auth.login.title}>
      <LoginForm t={t.auth} linkError={fehler === "link"} lockedError={fehler === "gesperrt"} />
    </AuthCard>
  );
}
