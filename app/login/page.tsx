import { redirect } from "next/navigation";
import { login } from "@/app/actions";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { currentUser } from "@/lib/auth";
import { translator } from "@/lib/i18n";

export default async function LoginPage() {
  const user = await currentUser();
  if (user) redirect(user.plan ? "/app" : "/plans");
  const t = await translator();
  return (
    <AuthShell title={<>{t("С возвращением", "Welcome")} <em>{t("", "back")}</em></>} subtitle={t("Войдите, чтобы поговорить с вашим менеджером.", "Log in to talk to your manager.")}>
      <AuthForm mode="login" action={login} lang={t.lang} />
    </AuthShell>
  );
}
