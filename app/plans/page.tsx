import Link from "next/link";
import { choosePlan, logout } from "@/app/actions";
import { PlanCards } from "@/components/PlanCards";
import { Logo } from "@/components/ui";
import { requireUser } from "@/lib/auth";
import { translator } from "@/lib/i18n";
import { LangSwitch } from "@/components/LangSwitch";

export default async function PlansPage() {
  const user = await requireUser();
  const t = await translator();
  return (
    <main className="mx-auto max-w-[1100px] px-4 py-6 sm:px-6">
      <nav className="flex items-center justify-between">
        <Logo href={user.plan ? "/app" : "/"} />
        <div className="flex items-center gap-2 text-[13px]">
          <LangSwitch lang={t.lang} />
          {user.plan && (
            <Link href="/app" className="rounded-full px-4 py-2 hover:bg-white">
              {t("Назад в чат", "Back to chat")}
            </Link>
          )}
          <form action={logout}>
            <button className="rounded-full px-4 py-2 text-muted hover:bg-white">{t("Выйти", "Log out")}</button>
          </form>
        </div>
      </nav>
      <div className="py-14 text-center">
        <h1 className="font-serif text-5xl sm:text-6xl">
          {user.plan ? t("Сменить тариф", "Change your plan") : <>{t("Выберите ", "Choose your ")}<em>{t("тариф", "plan")}</em>, {user.name.split(" ")[0]}</>}
        </h1>
        <p className="mx-auto mt-4 max-w-md text-[15px] text-muted">
          {t("Начните сразу. Оплата пока не включена, поэтому сегодня платить ничего не нужно.", "Start right away. Billing isn't switched on yet, so there's nothing to pay today.")}
        </p>
      </div>
      <PlanCards mode="choose" action={choosePlan} current={user.plan} lang={t.lang} />
    </main>
  );
}
