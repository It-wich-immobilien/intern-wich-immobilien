// /registrieren – sign-up page (only emails on the allowlist get through)
import { getMessages } from "@/i18n/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { RegisterForm } from "@/components/auth/RegisterForm";

export default async function RegisterPage() {
  const { t } = await getMessages();
  return (
    <AuthCard title={t.auth.register.title} intro={t.auth.register.intro}>
      <RegisterForm t={t.auth} />
    </AuthCard>
  );
}
