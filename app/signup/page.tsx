import { redirect } from "next/navigation";
import { signup } from "@/app/actions";
import { AuthForm } from "@/components/AuthForm";
import { AuthShell } from "@/components/AuthShell";
import { currentUser } from "@/lib/auth";
import { translator } from "@/lib/i18n";

export default async function SignupPage() {
  const user = await currentUser();
  if (user) redirect(user.plan ? "/app" : "/plans");
  const t = await translator();
  return (
    <AuthShell
      title={<>{t("Создайте ", "Create your ")}<em>{t("аккаунт", "account")}</em></>}
      subtitle={t("Это займёт минуту. Потом выберите тариф и подключите каналы.", "It takes a minute. Then pick a plan and connect your channels.")}
    >
      <AuthForm mode="signup" action={signup} lang={t.lang} />
    </AuthShell>
  );
}
