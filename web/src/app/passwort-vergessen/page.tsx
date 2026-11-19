// /passwort-vergessen – request a password reset link
import { getMessages } from "@/i18n/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";

export default async function ForgotPasswordPage() {
  const { t } = await getMessages();
  return (
    <AuthCard title={t.auth.forgot.title} intro={t.auth.forgot.intro}>
      <ForgotPasswordForm t={t.auth} />
    </AuthCard>
  );
}
