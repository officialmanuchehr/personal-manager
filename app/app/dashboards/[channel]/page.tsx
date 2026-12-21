import Link from "next/link";
import { notFound } from "next/navigation";
import { ServiceIcon } from "@/components/ui";
import { requirePlanUser } from "@/lib/auth";
import { db, type InboxItem } from "@/lib/db";
import { telegramConnected } from "@/lib/telegram";
import { formatInTz, startOfDayInTz, todayInTz } from "@/lib/time";
import { dateLocale, translator } from "@/lib/i18n";

type T = (ru: string, en: string) => string;

export const dynamic = "force-dynamic";

const CHANNELS = {
  form: { title: ["Формы сайта", "Website forms"], icon: "web", unit: ["заявок", "leads"], color: "#2f7d32" },
  telegram: { title: ["Telegram", "Telegram"], icon: "telegram", unit: ["сообщений", "messages"], color: "#229ed9" },
  whatsapp: { title: ["WhatsApp", "WhatsApp"], icon: "whatsapp", unit: ["сообщений", "messages"], color: "#1fa855" },
} as const;
type ChannelId = keyof typeof CHANNELS;

const DAY = 864e5;

function ymdShift(ymd: string, days: number) {
  const d = new Date(ymd + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function Stat({ label, value, note }: { label: string; value: string | number; note?: string }) {
  return (
    <div className="rounded-3xl border border-line bg-white/70 p-5">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-2 font-serif text-4xl tabular-nums lining-nums">{value}</p>
      {note && <p className="mt-1 text-[12px] text-muted">{note}</p>}
    </div>
  );
}

/** 14-day bar chart: one series, so no legend; hover shows the exact count. */
function DailyBars({ days, color, unit, t, locale }: { days: { ymd: string; n: number }[]; color: string; unit: string; t: T; locale: string }) {
  const max = Math.max(1, ...days.map((d) => d.n));
  const peak = days.reduce((a, b) => (b.n > a.n ? b : a), days[0]);
  const label = (ymd: string) => new Date(ymd + "T12:00:00Z").toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" });
  return (
    <div className="rounded-3xl border border-line bg-white/70 p-5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-medium">{t("Последние 14 дней", "Last 14 days")}</h2>
        <span className="text-[12px] text-muted">{t(`${unit} в день`, `${unit} per day`)}</span>
      </div>
      <div className="mt-5 flex h-40 items-end gap-[2px] border-b border-line">
        {days.map((d) => (
          <div key={d.ymd} className="group relative flex h-full flex-1 items-end justify-center">
            {d === peak && d.n > 0 && (
              <span className="absolute text-[11px] tabular-nums text-muted" style={{ bottom: `calc(${(d.n / max) * 100}% + 4px)` }}>
                {d.n}
              </span>
            )}
            <div
              className="w-full max-w-7 rounded-t-[4px] transition-opacity group-hover:opacity-80"
              style={{ height: d.n ? `${Math.max(3, (d.n / max) * 100)}%` : "0", background: color }}
            />
            <span className="pointer-events-none absolute -top-2 left-1/2 z-10 hidden -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11.5px] text-white group-hover:block">
              {label(d.ymd)}: {d.n} {unit}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted">
        <span>{label(days[0].ymd)}</span>
        <span>{label(days[days.length - 1].ymd)}</span>
      </div>
    </div>
  );
}

type Fields = Record<string, string>;

function FormTable({ items, tz, t }: { items: InboxItem[]; tz: string; t: T }) {
  const loc = t("ru-RU", "en-GB");
  return (
    <ul className="divide-y divide-line">
      {items.map((i) => {
        const d = i.data as { fields?: Fields; email?: string | null; phone?: string | null; page_url?: string | null };
        const fields = d.fields ?? {};
        const msg = fields.message ?? fields.comment ?? fields["сообщение"] ?? Object.values(fields).find((v) => v.length > 25) ?? "";
        return (
          <li key={i.id}>
            <details className="group">
              <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-baseline gap-x-4 gap-y-0.5 px-5 py-3 hover:bg-white sm:grid-cols-[180px_220px_1fr_auto]">
                <span className="truncate font-medium">{i.sender_name ?? t("Без имени", "Someone")}</span>
                <span className="order-last truncate text-[12.5px] text-muted sm:order-none">{[d.email, d.phone].filter(Boolean).join(" · ") || t("Нет контакта", "No contact")}</span>
                <span className="hidden truncate text-muted sm:block">{msg}</span>
                <span className="text-right text-[12px] text-muted">{formatInTz(new Date(i.occurred_at), tz, loc)}</span>
              </summary>
              <div className="bg-paper/60 px-5 py-4 text-[13px]">
                <p className="mb-2 text-[12px] text-muted">
                  {i.subject}
                  {d.page_url ? ` · ${d.page_url}` : ""}
                </p>
                <dl className="grid gap-x-6 gap-y-1.5 sm:grid-cols-[160px_1fr]">
                  {Object.entries(fields).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted">{k}</dt>
                      <dd className="whitespace-pre-wrap break-words">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

type Chat = { key: string; name: string; contact: string | null; last: InboxItem; incoming: number; waiting: boolean; messages: InboxItem[] };

function groupChats(items: InboxItem[]): Chat[] {
  const map = new Map<string, Chat>();
  for (const i of items) {
    const d = i.data as { chat_id?: number; outgoing?: boolean };
    const key = String(d.chat_id ?? i.subject);
    let c = map.get(key);
    if (!c) {
      c = { key, name: i.subject ?? "Chat", contact: i.sender_contact, last: i, incoming: 0, waiting: !d.outgoing, messages: [] };
      map.set(key, c);
    }
    if (!d.outgoing) c.incoming++;
    if (c.messages.length < 20) c.messages.unshift(i);
  }
  return [...map.values()];
}

function ChatTable({ chats, tz, t }: { chats: Chat[]; tz: string; t: T }) {
  const loc = t("ru-RU", "en-GB");
  return (
    <ul className="divide-y divide-line">
      {chats.map((c) => (
        <li key={c.key}>
          <details>
            <summary className="grid cursor-pointer list-none grid-cols-[1fr_auto] items-baseline gap-x-4 px-5 py-3 hover:bg-white sm:grid-cols-[200px_1fr_auto_auto]">
              <span className="truncate font-medium">
                {c.name}
                {c.contact && <span className="ml-2 text-[12px] font-normal text-muted">{c.contact}</span>}
              </span>
              <span className="hidden truncate text-muted sm:block">{c.last.body}</span>
              <span className="hidden sm:block">
                {c.waiting ? (
                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11.5px] text-amber-800">{t("Ждёт ответа", "Waiting for reply")}</span>
                ) : (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] text-emerald-700">{t("Отвечено", "Answered")}</span>
                )}
              </span>
              <span className="text-right text-[12px] text-muted">{formatInTz(new Date(c.last.occurred_at), tz, loc)}</span>
            </summary>
            <div className="space-y-2 bg-paper/60 px-5 py-4 text-[13px]">
              {c.messages.map((m) => {
                const out = (m.data as { outgoing?: boolean }).outgoing;
                return (
                  <div key={m.id} className={`flex ${out ? "justify-end" : ""}`}>
                    <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 ${out ? "bg-ink text-white" : "bg-white"}`}>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p className={`mt-0.5 text-[11px] ${out ? "text-white/60" : "text-muted"}`}>{formatInTz(new Date(m.occurred_at), tz, loc)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        </li>
      ))}
    </ul>
  );
}

export default async function DashboardPage({ params }: { params: Promise<{ channel: string }> }) {
  const { channel } = await params;
  if (!(channel in CHANNELS)) notFound();
  const ch = CHANNELS[channel as ChannelId];
  const user = await requirePlanUser();
  const t = await translator();
  const title = t(ch.title[0], ch.title[1]);
  const unit = t(ch.unit[0], ch.unit[1]);
  const tz = user.timezone;
  const today = todayInTz(tz);
  const from = startOfDayInTz(ymdShift(today, -29), tz);
  const to = new Date(Date.now() + DAY);

  const connected =
    channel === "form" ? Boolean(await db().getChannelToken(user.id, "form")) : channel === "telegram" ? await telegramConnected(user.id) : false;
  const items = connected ? await db().listInboxItems(user.id, channel, from, to, 2000) : [];
  const incoming = items.filter((i) => !(i.data as { outgoing?: boolean }).outgoing);

  const dayOf = (i: InboxItem) => todayInTz(tz, new Date(i.occurred_at));
  const days = Array.from({ length: 14 }, (_, k) => ymdShift(today, k - 13)).map((ymd) => ({
    ymd,
    n: incoming.filter((i) => dayOf(i) === ymd).length,
  }));
  const weekStart = ymdShift(today, -6);
  const todayN = incoming.filter((i) => dayOf(i) === today).length;
  const weekN = incoming.filter((i) => dayOf(i) >= weekStart).length;
  const chats = channel === "form" ? [] : groupChats(items);

  const stats =
    channel === "form"
      ? [
          { label: t("Заявок сегодня", "Leads today"), value: todayN },
          { label: t("За 7 дней", "Last 7 days"), value: weekN },
          { label: t("За 30 дней", "Last 30 days"), value: incoming.length },
          {
            label: t("С телефоном или email", "With phone or email"),
            value: incoming.length ? `${Math.round((incoming.filter((i) => i.sender_contact).length / incoming.length) * 100)}%` : "—",
            note: t("за последние 30 дней", "of the last 30 days"),
          },
        ]
      : [
          { label: t("Сообщений сегодня", "Messages today"), value: todayN },
          { label: t("За 7 дней", "Last 7 days"), value: weekN },
          { label: t("Активных чатов", "Active chats"), value: chats.length, note: t("за 30 дней", "last 30 days") },
          { label: t("Ждут ответа", "Waiting for reply"), value: chats.filter((c) => c.waiting).length, note: t("клиент написал последним", "client wrote last") },
        ];

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-5 py-10">
        <nav className="flex flex-wrap gap-2 text-[13px]">
          {(Object.keys(CHANNELS) as ChannelId[]).map((id) => (
            <Link
              key={id}
              href={`/app/dashboards/${id}`}
              className={`rounded-full px-4 py-1.5 ${id === channel ? "bg-ink text-white" : "border border-line bg-white/60 hover:bg-white"}`}
            >
              {t(CHANNELS[id].title[0], CHANNELS[id].title[1])}
            </Link>
          ))}
        </nav>

        <header className="mt-6 flex items-center gap-4">
          <ServiceIcon name={ch.icon} size={48} />
          <div>
            <h1 className="font-serif text-4xl sm:text-5xl">{title}</h1>
            <p className="text-[13px] text-muted">{t(`Время: ${tz}.`, `Times in ${tz}.`)}</p>
          </div>
        </header>

        {!connected ? (
          <div className="mt-8 rounded-[28px] bg-white p-8 text-center shadow-soft">
            {channel === "whatsapp" ? (
              <>
                <p className="font-medium">{t("WhatsApp скоро появится", "WhatsApp is coming soon")}</p>
                <p className="mt-1 text-sm text-muted">
                  {t("Когда подключим, здесь появятся ваши чаты WhatsApp Business.", "Once it's connected, your WhatsApp Business chats will show up here.")}
                </p>
              </>
            ) : (
              <>
                <p className="font-medium">{t(`${title} ещё не подключены`, `${title} isn't connected yet`)}</p>
                <p className="mt-1 text-sm text-muted">{t("Подключите, и данные появятся здесь.", `Connect it and your ${unit} will show up here.`)}</p>
                <Link href="/app/connections" className="mt-4 inline-block rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">
                  {t("Открыть подключения", "Open Connections")}
                </Link>
              </>
            )}
          </div>
        ) : (
          <>
            <section className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map((s) => (
                <Stat key={s.label} {...s} />
              ))}
            </section>
            <section className="mt-3">
              <DailyBars days={days} color={ch.color} unit={unit} t={t} locale={dateLocale(t.lang)} />
            </section>
            <section className="mt-3 overflow-hidden rounded-3xl border border-line bg-white/70">
              <div className="flex items-baseline justify-between px-5 pt-5 pb-3">
                <h2 className="text-[15px] font-medium">{channel === "form" ? t("Все заявки", "All leads") : t("Чаты", "Chats")}</h2>
                <span className="text-[12px] text-muted">{t("за 30 дней · нажмите на строку, чтобы открыть", "last 30 days · click a row for details")}</span>
              </div>
              {items.length === 0 ? (
                <p className="px-5 pb-6 text-[13px] text-muted">{t("Пока пусто.", "Nothing yet.")}</p>
              ) : channel === "form" ? (
                <FormTable items={items} tz={tz} t={t} />
              ) : (
                <ChatTable chats={chats} tz={tz} t={t} />
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
