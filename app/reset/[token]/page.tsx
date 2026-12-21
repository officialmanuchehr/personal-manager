import { AuthShell } from "@/components/AuthShell";
import { ResetForm } from "@/components/ResetForms";
import { translator } from "@/lib/i18n";

export const metadata = { title: "New password" };

export default async function ResetPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const t = await translator();
  return (
    <AuthShell title={<>{t("Новый ", "New ")}<em>{t("пароль", "password")}</em></>} subtitle={t("Придумайте новый пароль для аккаунта.", "Choose a new password for your account.")}>
      <ResetForm token={token} lang={t.lang} />
    </AuthShell>
  );
}
