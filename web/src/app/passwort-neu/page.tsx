// /passwort-neu – set a new password (reached via the link in the reset email)
import { getMessages } from "@/i18n/server";
import { AuthCard } from "@/components/auth/AuthCard";
import { NewPasswordForm } from "@/components/auth/NewPasswordForm";

export default async function NewPasswordPage() {
  const { t } = await getMessages();
  return (
    <AuthCard title={t.auth.newPassword.title}>
      <NewPasswordForm t={t.auth} />
    </AuthCard>
  );
}
