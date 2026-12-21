import { alertsOff, alertsSummary, alertsTest, connectDemo, disconnect, removeTelegramBot, saveBotTexts, saveTelegramBot, setupForms, setupTelegram } from "@/app/actions";
import { CopyBox } from "@/components/CopyBox";
import { ServiceIcon } from "@/components/ui";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, googleConfigured } from "@/lib/google";
import { alertCode, alertStatus } from "@/lib/alerts";
import { botTexts, botUsername, telegramConfigured, telegramStatus } from "@/lib/telegram";
import { formatInTz } from "@/lib/time";
import { dateLocale, translator } from "@/lib/i18n";

const ERRORS: Record<string, [string, string]> = {
  google_denied: ["Доступ к Google не выдан. Попробуйте снова и разрешите Gmail и Календарь.", "Google access was not granted. Try again and allow Gmail and Calendar."],
  google_state: ["Ссылка для входа устарела. Попробуйте снова.", "The sign-in link expired. Please try again."],
  google_failed: ["Не удалось войти через Google. Попробуйте снова.", "Google sign-in failed. Please try again."],
  google_not_configured: ["Вход через Google на сервере ещё не настроен.", "Google sign-in isn't set up on this server yet."],
  tg_token_format: ["Это не похоже на токен бота. Скопируйте всю строку от BotFather, например 123456789:AAH…", "That doesn't look like a bot token. Copy the whole line BotFather sent, like 123456789:AAH…"],
  tg_token_rejected: ["Telegram не принял этот токен. Проверьте его в @BotFather (/mybots > ваш бот > API Token) и попробуйте снова.", "Telegram didn't accept that token. Check it in @BotFather (/mybots > your bot > API Token) and try again."],
};

const SOON = [
  { icon: "whatsapp", name: "WhatsApp Business", text: ["Непрочитанные чаты и новые заявки", "Unread chats and new leads"] },
  { icon: "instagram", name: "Instagram", text: ["Директ и комментарии", "DMs and comments"] },
  { icon: "ads", name: "Facebook Ads", text: ["Расходы, заявки и результаты", "Spend, leads and results"] },
] as const;

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requirePlanUser();
  const t = await translator();
  const google = await db().getConnection(user.id, "google");
  const realGoogle = googleConfigured();
  const formToken = await db().getChannelToken(user.id, "form");
  const formUrl = formToken ? `${appUrl()}/api/forms/${formToken}` : null;
  const recentForms = formToken
    ? await db().listInboxItems(user.id, "form", new Date(Date.now() - 30 * 864e5), new Date(Date.now() + 864e5), 5)
    : [];
  const tgOn = telegramConfigured();
  const tgStatus = await telegramStatus(user.id);
  const tgConnected = tgStatus.business === "on" || Boolean(tgStatus.ownBot);
  const [tgBot, tgLink] = tgOn && !tgConnected ? await Promise.all([botUsername(), db().getChannelToken(user.id, "telegram_link")]) : [null, null];
  const tgDeepLink = tgBot && tgLink ? `https://t.me/${tgBot}?start=${tgLink}` : null;
  const texts = tgStatus.ownBot ? await botTexts(user.id) : null;
  const alerts = await alertStatus(user.id);
  const platformBot = tgOn ? await botUsername() : null;
  const aCode = !alerts.on && (tgStatus.ownBot || platformBot) ? await alertCode(user.id) : null;
  const alertBot = tgStatus.ownBot ?? platformBot;
  const tgAppLink = tgBot && tgLink ? `tg://resolve?domain=${tgBot}&start=${tgLink}` : null;
  const recentTg = tgConnected
    ? (await db().listInboxItems(user.id, "telegram", new Date(Date.now() - 7 * 864e5), new Date(Date.now() + 864e5), 30))
        .filter((m) => !(m.data as { outgoing?: boolean }).outgoing)
        .slice(0, 5)
    : [];
  const htmlSnippet = formUrl
    ? `<form action="${formUrl}" method="POST">\n  <input name="name" placeholder="${t("Имя", "Name")}" required>\n  <input name="email" type="email" placeholder="Email">\n  <input name="phone" placeholder="${t("Телефон", "Phone")}">\n  <textarea name="message" placeholder="${t("Сообщение", "Message")}"></textarea>\n  <input name="_gotcha" style="display:none">\n  <button type="submit">${t("Отправить", "Send")}</button>\n</form>`
    : "";

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="font-serif text-5xl">{t("Подключения", "Connections")}</h1>
        <p className="mt-2 text-[15px] text-muted">{t("Подключите свои каналы, чтобы менеджер отвечал по реальным данным. Доступ только на чтение.", "Connect your accounts so your manager can answer with real data. Access is read-only.")}</p>

        {sp.error && <p className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{ERRORS[sp.error] ? t(...ERRORS[sp.error]) : t("Что-то пошло не так.", "Something went wrong.")}</p>}
        {sp.connected && (
          <p className="mt-6 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {sp.connected === "telegram"
              ? t("Telegram подключён. Отправьте боту тестовое сообщение.", "Telegram is connected. Send your bot a test message.")
              : t("Google подключён. Задайте первый вопрос.", "Google is connected. Go ask your first question.")}
          </p>
        )}

        <div className="mt-8 rounded-[28px] bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex -space-x-2">
              <ServiceIcon name="mail" size={44} />
              <ServiceIcon name="calendar" size={44} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t("Gmail и Google Календарь", "Gmail and Google Calendar")}</p>
              <p className="text-sm text-muted">
                {google
                  ? google.demo
                    ? t("Подключено с примером данных (демо)", "Connected with sample data (demo)")
                    : t(`Подключено: ${google.account_email ?? "ваш аккаунт Google"}`, `Connected as ${google.account_email ?? "your Google account"}`)
                  : t("Считайте письма, смотрите, кто написал, и какие встречи назначены.", "Count emails, see who wrote, and know which calls are booked.")}
              </p>
            </div>
            {google ? (
              <form action={disconnect}>
                <input type="hidden" name="provider" value="google" />
                <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">{t("Отключить", "Disconnect")}</button>
              </form>
            ) : realGoogle ? (
              <a href="/api/connect/google" className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">
                {t("Подключить Google", "Connect Google")}
              </a>
            ) : (
              <form action={connectDemo}>
                <button className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">{t("Подключить (демо)", "Connect (demo data)")}</button>
              </form>
            )}
          </div>
          {google && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5 text-[13px]">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">{t("Gmail: только чтение", "Gmail: read-only")}</span>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">{t("Календарь: только чтение", "Calendar: read-only")}</span>
            </div>
          )}
        </div>

        <div className="mt-4 rounded-[28px] bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#eef6ee] text-[#2f7d32]">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="8.5" />
                <path d="M3.5 12h17M12 3.5c2.5 2.6 3.5 5.4 3.5 8.5s-1 5.9-3.5 8.5c-2.5-2.6-3.5-5.4-3.5-8.5s1-5.9 3.5-8.5z" />
              </svg>
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t("Формы сайта", "Website forms")}</p>
              <p className="text-sm text-muted">
                {formUrl
                  ? t("Подключено. Новые заявки с сайта появляются здесь и в чате.", "Connected. New submissions from your site show up here and in chat.")
                  : t("Видите каждую заявку и обращение с вашего сайта.", "See every lead and contact request from your website.")}
              </p>
            </div>
            <form action={setupForms}>
              <button className={formUrl ? "rounded-full border border-line px-4 py-2 text-sm hover:bg-paper" : "rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85"}>
                {formUrl ? t("Новая ссылка", "New link") : t("Подключить сайт", "Connect website")}
              </button>
            </form>
          </div>
          {formUrl && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-[13px] text-muted">
                {t(
                  "Отправляйте формы на этот адрес. В большинстве конструкторов (Tilda, Webflow, плагины форм WordPress) есть настройка «webhook»: вставьте его туда. Держите его в секрете. Если он утёк, нажмите «Новая ссылка».",
                  "Send your forms to this address. Most site builders (Tilda, Webflow, WordPress form plugins) have a \"webhook\" setting: paste it there. Keep it private. If it leaks, press New link.",
                )}
              </p>
              <CopyBox lang={t.lang} label={t("Адрес для форм (webhook URL)", "Your form address (webhook URL)")} text={formUrl} />
              <CopyBox lang={t.lang} label={t("Или вставьте эту HTML-форму на сайт", "Or use this HTML form on your site")} text={htmlSnippet} multiline />
              <p className="mt-5 text-[12px] font-medium text-muted">{t("Последние заявки", "Latest submissions")}</p>
              {recentForms.length === 0 ? (
                <p className="mt-1 text-[13px] text-muted">{t("Пока пусто. Отправьте тестовую заявку с сайта.", "Nothing yet. Send a test from your site.")}</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-[13px]">
                  {recentForms.map((f) => (
                    <li key={f.id} className="flex items-baseline gap-3 py-2">
                      <span className="font-medium">{f.sender_name ?? t("Без имени", "Someone")}</span>
                      <span className="truncate text-muted">{f.sender_contact ?? ""}</span>
                      <span className="ml-auto shrink-0 text-[12px] text-muted">{formatInTz(new Date(f.occurred_at), user.timezone, dateLocale(t.lang))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div id="telegram" className="mt-4 rounded-[28px] bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-4">
            <ServiceIcon name="telegram" size={44} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Telegram</p>
              <p className="text-sm text-muted">
                {tgStatus.ownBot
                  ? t(`Подключён ваш бот @${tgStatus.ownBot}. Сообщения клиентов появляются здесь и в чате.`, `Connected to your bot @${tgStatus.ownBot}. Messages from clients show up here and in chat.`)
                  : tgStatus.business === "on"
                    ? t("Подключено. Сообщения клиентов появляются здесь и в чате.", "Connected. Messages from your clients show up here and in chat.")
                    : tgStatus.business === "off"
                      ? t("Приостановлено в Telegram. Включите чат-бота снова в настройках Telegram Business.", "Paused in Telegram. Turn the chatbot back on in Telegram Business settings.")
                      : tgStatus.linked
                        ? t("Почти готово: добавьте бота в настройках Telegram Business (шаг 2 ниже).", "Almost there: add the bot in Telegram Business settings (step 2 below).")
                        : t("Видите, кто написал вам в Telegram и кто ещё ждёт ответа.", "See who wrote to you on Telegram and who is still waiting for an answer.")}
              </p>
            </div>
            {tgStatus.ownBot && (
              <form action={removeTelegramBot}>
                <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">{t("Отключить бота", "Disconnect bot")}</button>
              </form>
            )}
          </div>

          {!tgConnected && (
            <div className="mt-5 space-y-5 border-t border-line pt-5">
              {tgOn && (
                <div>
                  <p className="text-[13.5px] font-medium">{t("Быстрое подключение (нужен Telegram Premium)", "Quick connect (needs Telegram Premium)")}</p>
                  {tgDeepLink ? (
                    <ol className="mt-2 list-decimal space-y-2 pl-5 text-[13.5px]">
                      <li className={tgStatus.linked ? "text-muted line-through" : ""}>
                        {t("Откройте бота", "Open the bot")} <b>@{tgBot}</b> {t("и нажмите", "and press")} <b>{t("Старт", "Start")}</b>:
                        <span className="mt-2 flex flex-wrap gap-2">
                          <a href={tgAppLink!} className="rounded-full bg-[#229ed9] px-4 py-2 text-[13px] font-medium text-white hover:opacity-90">
                            {t("Открыть в приложении Telegram", "Open in Telegram app")}
                          </a>
                          <a href={tgDeepLink} target="_blank" rel="noreferrer" className="rounded-full border border-line px-4 py-2 text-[13px] hover:bg-paper">
                            {t("Открыть ссылку t.me", "Open t.me link")}
                          </a>
                        </span>
                        <span className="mt-2 block text-[12.5px] text-muted">
                          {t("Если не открывается: найдите в Telegram", "If neither opens: search for")} <b>@{tgBot}</b> {t("и отправьте ему это сообщение:", "in Telegram and send it this message:")}
                        </span>
                        <CopyBox lang={t.lang} label="" text={`/start ${tgLink}`} />
                      </li>
                      <li>
                        {t("В Telegram откройте", "In Telegram go to")} <b>{t("Настройки > Telegram для бизнеса > Чат-боты", "Settings > Telegram Business > Chatbots")}</b>,{" "}
                        {t("добавьте", "add")} <b>@{tgBot}</b> {t("и выберите, какие чаты он может читать. Затем обновите эту страницу.", "and choose which chats it can read. Then refresh this page.")}
                      </li>
                    </ol>
                  ) : (
                    <p className="mt-1 text-[13px] text-muted">{t("Читает ваши личные чаты с клиентами в Telegram. Занимает около минуты.", "Reads your own Telegram chats with clients. Takes about a minute.")}</p>
                  )}
                  <form action={setupTelegram} className="mt-3">
                    <button className={tgDeepLink ? "rounded-full border border-line px-4 py-2 text-sm hover:bg-paper" : "rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85"}>
                      {tgDeepLink ? t("Новая ссылка", "New link") : t("Подключить Telegram", "Connect Telegram")}
                    </button>
                  </form>
                </div>
              )}

              <div className={tgOn ? "border-t border-line pt-5" : ""}>
                <p className="text-[13.5px] font-medium">{tgOn ? t("Или используйте своего бота", "Or use your own bot") : t("Подключите своего Telegram-бота", "Connect your Telegram bot")}</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[13px] text-muted">
                  <li>
                    {t("В Telegram откройте", "In Telegram, open")} <b>@BotFather</b>, {t("отправьте", "send")} <b>/newbot</b>{" "}
                    {t("и следуйте шагам. Он выдаст токен вида", "and follow the steps. It gives you a token like")} <code>123456789:AA…</code>
                  </li>
                  <li>{t("Вставьте токен ниже. Сообщения, которые клиенты пишут боту, появятся здесь.", "Paste the token below. Messages clients send to your bot will show up here.")}</li>
                  <li>
                    {t("По желанию, с Telegram Premium: в BotFather включите для бота", "Optional, with Telegram Premium: in BotFather turn on")} <b>Business Mode</b>
                    {t(", затем добавьте его в", " for the bot, then add it under")} <b>{t("Настройки > Telegram для бизнеса > Чат-боты", "Settings > Telegram Business > Chatbots")}</b>
                    {t(", чтобы видеть и личные чаты с клиентами.", " to also see your personal chats with clients.")}
                  </li>
                </ol>
                <form action={saveTelegramBot} className="mt-3 flex flex-wrap gap-2">
                  <input
                    name="token"
                    type="password"
                    required
                    autoComplete="off"
                    placeholder={t("Токен бота от @BotFather", "Bot token from @BotFather")}
                    className="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2.5 text-sm outline-none focus:border-ink"
                  />
                  <button className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">{t("Подключить бота", "Connect bot")}</button>
                </form>
              </div>
            </div>
          )}

          {tgConnected && (
            <div className="mt-5 border-t border-line pt-4">
              {texts && (
                <form action={saveBotTexts} className="mb-5 space-y-3 rounded-2xl bg-paper/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13.5px] font-medium">{t("Автоответы от", "Auto-replies from")} @{tgStatus.ownBot}</p>
                    <label className="flex items-center gap-2 text-[13px]">
                      <input type="checkbox" name="enabled" defaultChecked={texts.enabled} className="h-4 w-4 accent-[#229ed9]" />
                      {t("Вкл.", "On")}
                    </label>
                  </div>
                  {sp.saved === "bot" && <p className="text-[13px] text-emerald-700">{t("Сохранено.", "Saved.")}</p>}
                  <label className="block text-[12.5px] text-muted">
                    {t("Приветствие, когда клиент открывает бота", "Greeting, sent when a client opens the bot")}
                    <textarea name="greeting" rows={3} defaultValue={texts.greeting} maxLength={1000} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[13.5px] text-ink outline-none focus:border-ink" />
                  </label>
                  <label className="block text-[12.5px] text-muted">
                    {t("Ответ после того, как клиент написал, что ему нужно", "Reply after the client writes what they need")}
                    <textarea name="thanks" rows={2} defaultValue={texts.thanks} maxLength={1000} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[13.5px] text-ink outline-none focus:border-ink" />
                  </label>
                  <button className="rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white hover:bg-ink/85">{t("Сохранить", "Save")}</button>
                </form>
              )}
              {tgStatus.ownBot && tgStatus.business !== "on" && (
                <p className="mb-3 text-[13px] text-muted">
                  {t(
                    `Совет: с Telegram Premium включите Business Mode для @${tgStatus.ownBot} в BotFather и добавьте бота в Настройки > Telegram для бизнеса > Чат-боты, чтобы видеть и личные чаты с клиентами.`,
                    `Tip: with Telegram Premium, turn on Business Mode for @${tgStatus.ownBot} in BotFather and add it under Settings > Telegram Business > Chatbots to also see your personal chats with clients.`,
                  )}
                </p>
              )}
              <p className="text-[12px] font-medium text-muted">{t("Последние сообщения клиентов", "Latest messages from clients")}</p>
              {recentTg.length === 0 ? (
                <p className="mt-1 text-[13px] text-muted">{t("Пока пусто. Новые сообщения появятся, когда клиенты напишут.", "Nothing yet. New messages will appear as clients write to you.")}</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-[13px]">
                  {recentTg.map((m) => (
                    <li key={m.id} className="flex items-baseline gap-3 py-2">
                      <span className="shrink-0 font-medium">{m.subject ?? m.sender_name ?? t("Клиент", "Client")}</span>
                      <span className="truncate text-muted">{m.body}</span>
                      <span className="ml-auto shrink-0 text-[12px] text-muted">{formatInTz(new Date(m.occurred_at), user.timezone, dateLocale(t.lang))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div id="alerts" className="mt-4 rounded-[28px] bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#fff4e0] text-[22px]">🔔</span>
            <div className="min-w-0 flex-1">
              <p className="font-medium">{t("Уведомления в Telegram", "Alerts in Telegram")}</p>
              <p className="text-sm text-muted">
                {alerts.on
                  ? t("Включено. Каждая новая заявка и сообщение приходят вам в Telegram.", "On. Every new lead and message is sent to your Telegram.")
                  : t("Получайте каждую новую заявку в Telegram сразу, плюс утреннюю сводку.", "Get every new lead in your Telegram the moment it arrives, plus a morning summary.")}
              </p>
            </div>
            {alerts.on && (
              <div className="flex gap-2">
                <form action={alertsTest}>
                  <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">{t("Отправить тест", "Send test")}</button>
                </form>
                <form action={alertsOff}>
                  <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">{t("Выключить", "Turn off")}</button>
                </form>
              </div>
            )}
          </div>
          {sp.alerts === "test_ok" && <p className="mt-3 text-[13px] text-emerald-700">{t("Тест отправлен. Проверьте Telegram.", "Test sent. Check your Telegram.")}</p>}
          {sp.alerts === "test_failed" && <p className="mt-3 text-[13px] text-red-700">{t("Не удалось отправить. Выключите и снова включите уведомления.", "Couldn't send. Turn alerts off and on again.")}</p>}
          {alerts.on ? (
            <form action={alertsSummary} className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-[13.5px]">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="summary" defaultChecked={alerts.summary} className="h-4 w-4" />
                {t("Утренняя сводка в 8:00 (вчерашние заявки и кто ждёт ответа)", "Morning summary at 8:00 (yesterday's leads and who is waiting for a reply)")}
              </label>
              <button className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-white hover:bg-ink/85">{t("Сохранить", "Save")}</button>
              {sp.alerts === "saved" && <span className="text-emerald-700">{t("Сохранено.", "Saved.")}</span>}
            </form>
          ) : aCode && alertBot ? (
            <div className="mt-4 border-t border-line pt-4 text-[13.5px]">
              <p>
                {t("Откройте", "Open")} <b>@{alertBot}</b> {t("со", "from")} <b>{t("своего", "your own")}</b> {t("аккаунта Telegram и нажмите", "Telegram account and press")}{" "}
                <b>{t("Старт", "Start")}</b>:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={`tg://resolve?domain=${alertBot}&start=${aCode}`} className="rounded-full bg-[#229ed9] px-4 py-2 text-[13px] font-medium text-white hover:opacity-90">
                  {t("Открыть в приложении Telegram", "Open in Telegram app")}
                </a>
                <a href={`https://t.me/${alertBot}?start=${aCode}`} target="_blank" rel="noreferrer" className="rounded-full border border-line px-4 py-2 text-[13px] hover:bg-paper">
                  {t("Открыть ссылку t.me", "Open t.me link")}
                </a>
              </div>
              <p className="mt-3 text-[12.5px] text-muted">
                {t(
                  `Если не открывается: найдите @${alertBot} в Telegram, отправьте ему это сообщение и обновите страницу.`,
                  `If neither opens: find @${alertBot} in Telegram and send it this message, then refresh this page.`,
                )}
              </p>
              <CopyBox lang={t.lang} label="" text={`/start ${aCode}`} />
            </div>
          ) : (
            <p className="mt-4 border-t border-line pt-4 text-[13px] text-muted">{t("Сначала подключите Telegram-бота выше, затем включите уведомления здесь.", "Connect a Telegram bot above first, then turn on alerts here.")}</p>
          )}
        </div>

        <h2 className="mt-12 text-[13px] font-medium uppercase tracking-[0.14em] text-muted">{t("Скоро", "Coming soon")}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {SOON.map((s) => (
            <div key={s.name} className="flex items-center gap-4 rounded-2xl border border-line bg-white/60 p-4">
              <ServiceIcon name={s.icon} size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-[13px] text-muted">{t(s.text[0], s.text[1])}</p>
              </div>
              <span className="rounded-full bg-paper px-3 py-1 text-[12px] text-muted">{t("Скоро", "Soon")}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
