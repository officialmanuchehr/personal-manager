import Link from "next/link";
import { logout } from "@/app/actions";
import { FeedbackButton } from "@/components/FeedbackButton";
import { LangSwitch } from "@/components/LangSwitch";
import { Shell } from "@/components/Shell";
import { Logo, ServiceIcon } from "@/components/ui";
import { isAdmin } from "@/lib/admin";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { translator } from "@/lib/i18n";
import { getPlan } from "@/lib/plans";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePlanUser();
  const plan = getPlan(user.plan)!;
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const [conversations, used, connections, t] = await Promise.all([
    db().listConversations(user.id, 30),
    db().countUserMessagesSince(user.id, monthStart),
    db().listConnections(user.id),
    translator(),
  ]);
  const pct = Math.min(100, Math.round((used / plan.monthlyMessages) * 100));

  const sidebar = (
    <div className="flex h-full flex-col px-3 py-4">
      <div className="flex items-center justify-between px-3">
        <Logo href="/app" />
        <LangSwitch lang={t.lang} />
      </div>
      <a
        href="/app"
        className="mx-1 mt-6 flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white hover:bg-ink/85"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
        {t("Новый чат", "New chat")}
      </a>

      <p className="mt-7 px-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("Недавние", "Recent")}</p>
      <nav className="mt-2 flex-1 space-y-0.5 overflow-y-auto">
        {conversations.length === 0 && <p className="px-3 py-2 text-[13px] text-muted">{t("Чатов пока нет.", "No chats yet.")}</p>}
        {conversations.map((c) => (
          <a key={c.id} href={`/app/c/${c.id}`} className="block truncate rounded-xl px-3 py-2 text-[13.5px] text-ink/85 hover:bg-white">
            {c.title}
          </a>
        ))}
      </nav>

      <div className="space-y-0.5 border-t border-line pt-3">
        <p className="px-3 pb-1 text-[11px] font-medium uppercase tracking-[0.14em] text-muted">{t("Дашборды", "Dashboards")}</p>
        <Link href="/app/dashboards/form" className="flex items-center gap-3 rounded-xl px-3 py-1.5 text-[13.5px] hover:bg-white">
          <ServiceIcon name="web" size={26} />
          <span className="flex-1">{t("Формы сайта", "Website forms")}</span>
        </Link>
        <Link href="/app/dashboards/telegram" className="flex items-center gap-3 rounded-xl px-3 py-1.5 text-[13.5px] hover:bg-white">
          <ServiceIcon name="telegram" size={26} />
          <span className="flex-1">Telegram</span>
        </Link>
        <Link href="/app/dashboards/whatsapp" className="flex items-center gap-3 rounded-xl px-3 py-1.5 text-[13.5px] hover:bg-white">
          <ServiceIcon name="whatsapp" size={26} />
          <span className="flex-1">WhatsApp</span>
        </Link>
        <div className="my-1.5 border-t border-line" />
        <FeedbackButton lang={t.lang} />
        {isAdmin(user) && (
          <a href="/admin" className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] hover:bg-white">
            <ServiceIcon name="ads" size={26} />
            <span className="flex-1">{t("Админ-панель", "Admin panel")}</span>
          </a>
        )}
        <Link href="/app/connections" className="flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] hover:bg-white">
          <ServiceIcon name="chat" size={26} />
          <span className="flex-1">{t("Подключения", "Connections")}</span>
          <span className="rounded-full bg-white px-2 py-0.5 text-[11px] text-muted">{connections.length}</span>
        </Link>
        <Link href="/plans" className="block rounded-xl px-3 py-2.5 hover:bg-white">
          <div className="flex items-center justify-between text-[13.5px]">
            <span>{t(`Тариф ${plan.name}`, `${plan.name} plan`)}</span>
            <span className="text-[12px] text-muted">${plan.price}{t("/мес", "/mo")}</span>
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-1.5 text-[11.5px] text-muted">
            {t(
              `${used} из ${plan.monthlyMessages.toLocaleString("ru-RU")} сообщений в этом месяце`,
              `${used} of ${plan.monthlyMessages.toLocaleString("en-US")} messages this month`,
            )}
          </p>
        </Link>
        <div className="flex items-center gap-3 px-3 pt-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink text-[13px] font-medium text-white">
            {user.name.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium">{user.name}</p>
            <p className="truncate text-[11.5px] text-muted">{user.email}</p>
          </div>
          <form action={logout}>
            <button title={t("Выйти", "Log out")} className="rounded-lg p-1.5 text-muted hover:bg-white hover:text-ink">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  );

  return <Shell sidebar={sidebar} menuLabel={t("Открыть меню", "Open menu")}>{children}</Shell>;
}
