import { AuthShell } from "@/components/AuthShell";
import { ForgotForm } from "@/components/ResetForms";
import { translator } from "@/lib/i18n";

export const metadata = { title: "Forgot password" };

export default async function ForgotPage() {
  const t = await translator();
  return (
    <AuthShell title={<>{t("Забыли ", "Forgot ")}<em>{t("пароль?", "password?")}</em></>} subtitle={t("Мы пришлём ссылку для смены пароля в ваш Telegram.", "We'll send a reset link to your Telegram.")}>
      <ForgotForm lang={t.lang} />
    </AuthShell>
  );
}
