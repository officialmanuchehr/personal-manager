import { alertsOff, alertsSummary, alertsTest, connectDemo, disconnect, removeTelegramBot, saveBotTexts, saveTelegramBot, setupForms, setupTelegram } from "@/app/actions";
import { CopyBox } from "@/components/CopyBox";
import { ServiceIcon } from "@/components/ui";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, googleConfigured } from "@/lib/google";
import { alertCode, alertStatus } from "@/lib/alerts";
import { botTexts, botUsername, telegramConfigured, telegramStatus } from "@/lib/telegram";
import { formatInTz } from "@/lib/time";

const ERRORS: Record<string, string> = {
  google_denied: "Google access was not granted. Try again and allow Gmail and Calendar.",
  google_state: "The sign-in link expired. Please try again.",
  google_failed: "Google sign-in failed. Please try again.",
  google_not_configured: "Google sign-in isn't set up on this server yet.",
  tg_token_format: "That doesn't look like a bot token. Copy the whole line BotFather sent, like 123456789:AAH…",
  tg_token_rejected: "Telegram didn't accept that token. Check it in @BotFather (/mybots > your bot > API Token) and try again.",
};

const SOON = [
  { icon: "whatsapp", name: "WhatsApp Business", text: "Unread chats and new leads" },
  { icon: "instagram", name: "Instagram", text: "DMs and comments" },
  { icon: "ads", name: "Facebook Ads", text: "Spend, leads and results" },
] as const;

export default async function ConnectionsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const user = await requirePlanUser();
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
    ? `<form action="${formUrl}" method="POST">\n  <input name="name" placeholder="Name" required>\n  <input name="email" type="email" placeholder="Email">\n  <input name="phone" placeholder="Phone">\n  <textarea name="message" placeholder="Message"></textarea>\n  <input name="_gotcha" style="display:none">\n  <button type="submit">Send</button>\n</form>`
    : "";

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="font-serif text-5xl">Connections</h1>
        <p className="mt-2 text-[15px] text-muted">Connect your accounts so your manager can answer with real data. Access is read-only.</p>

        {sp.error && <p className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{ERRORS[sp.error] ?? "Something went wrong."}</p>}
        {sp.connected && (
          <p className="mt-6 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {sp.connected === "telegram" ? "Telegram is connected. Send your bot a test message." : "Google is connected. Go ask your first question."}
          </p>
        )}

        <div className="mt-8 rounded-[28px] bg-white p-6 shadow-soft">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex -space-x-2">
              <ServiceIcon name="mail" size={44} />
              <ServiceIcon name="calendar" size={44} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-medium">Gmail and Google Calendar</p>
              <p className="text-sm text-muted">
                {google
                  ? google.demo
                    ? "Connected with sample data (demo)"
                    : `Connected as ${google.account_email ?? "your Google account"}`
                  : "Count emails, see who wrote, and know which calls are booked."}
              </p>
            </div>
            {google ? (
              <form action={disconnect}>
                <input type="hidden" name="provider" value="google" />
                <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">Disconnect</button>
              </form>
            ) : realGoogle ? (
              <a href="/api/connect/google" className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">
                Connect Google
              </a>
            ) : (
              <form action={connectDemo}>
                <button className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">Connect (demo data)</button>
              </form>
            )}
          </div>
          {google && (
            <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-5 text-[13px]">
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">Gmail: read-only</span>
              <span className="rounded-full bg-emerald-50 px-3 py-1 text-emerald-700">Calendar: read-only</span>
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
              <p className="font-medium">Website forms</p>
              <p className="text-sm text-muted">
                {formUrl ? "Connected. New submissions from your site show up here and in chat." : "See every lead and contact request from your website."}
              </p>
            </div>
            <form action={setupForms}>
              <button className={formUrl ? "rounded-full border border-line px-4 py-2 text-sm hover:bg-paper" : "rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85"}>
                {formUrl ? "New link" : "Connect website"}
              </button>
            </form>
          </div>
          {formUrl && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="text-[13px] text-muted">
                Send your forms to this address. Most site builders (Tilda, Webflow, WordPress form plugins) have a &quot;webhook&quot; setting: paste it there.
                Keep it private. If it leaks, press New link.
              </p>
              <CopyBox label="Your form address (webhook URL)" text={formUrl} />
              <CopyBox label="Or use this HTML form on your site" text={htmlSnippet} multiline />
              <p className="mt-5 text-[12px] font-medium text-muted">Latest submissions</p>
              {recentForms.length === 0 ? (
                <p className="mt-1 text-[13px] text-muted">Nothing yet. Send a test from your site.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-[13px]">
                  {recentForms.map((f) => (
                    <li key={f.id} className="flex items-baseline gap-3 py-2">
                      <span className="font-medium">{f.sender_name ?? "Someone"}</span>
                      <span className="truncate text-muted">{f.sender_contact ?? ""}</span>
                      <span className="ml-auto shrink-0 text-[12px] text-muted">{formatInTz(new Date(f.occurred_at), user.timezone)}</span>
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
                  ? `Connected to your bot @${tgStatus.ownBot}. Messages from clients show up here and in chat.`
                  : tgStatus.business === "on"
                    ? "Connected. Messages from your clients show up here and in chat."
                    : tgStatus.business === "off"
                      ? "Paused in Telegram. Turn the chatbot back on in Telegram Business settings."
                      : tgStatus.linked
                        ? "Almost there: add the bot in Telegram Business settings (step 2 below)."
                        : "See who wrote to you on Telegram and who is still waiting for an answer."}
              </p>
            </div>
            {tgStatus.ownBot && (
              <form action={removeTelegramBot}>
                <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">Disconnect bot</button>
              </form>
            )}
          </div>

          {!tgConnected && (
            <div className="mt-5 space-y-5 border-t border-line pt-5">
              {tgOn && (
                <div>
                  <p className="text-[13.5px] font-medium">Quick connect (needs Telegram Premium)</p>
                  {tgDeepLink ? (
                    <ol className="mt-2 list-decimal space-y-2 pl-5 text-[13.5px]">
                      <li className={tgStatus.linked ? "text-muted line-through" : ""}>
                        Open the bot <b>@{tgBot}</b> and press <b>Start</b>:
                        <span className="mt-2 flex flex-wrap gap-2">
                          <a href={tgAppLink!} className="rounded-full bg-[#229ed9] px-4 py-2 text-[13px] font-medium text-white hover:opacity-90">
                            Open in Telegram app
                          </a>
                          <a href={tgDeepLink} target="_blank" rel="noreferrer" className="rounded-full border border-line px-4 py-2 text-[13px] hover:bg-paper">
                            Open t.me link
                          </a>
                        </span>
                        <span className="mt-2 block text-[12.5px] text-muted">
                          If neither opens: search for <b>@{tgBot}</b> in Telegram and send it this message:
                        </span>
                        <CopyBox label="" text={`/start ${tgLink}`} />
                      </li>
                      <li>
                        In Telegram go to <b>Settings &gt; Telegram Business &gt; Chatbots</b>, add <b>@{tgBot}</b> and choose which chats it can read.
                        Then refresh this page.
                      </li>
                    </ol>
                  ) : (
                    <p className="mt-1 text-[13px] text-muted">Reads your own Telegram chats with clients. Takes about a minute.</p>
                  )}
                  <form action={setupTelegram} className="mt-3">
                    <button className={tgDeepLink ? "rounded-full border border-line px-4 py-2 text-sm hover:bg-paper" : "rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85"}>
                      {tgDeepLink ? "New link" : "Connect Telegram"}
                    </button>
                  </form>
                </div>
              )}

              <div className={tgOn ? "border-t border-line pt-5" : ""}>
                <p className="text-[13.5px] font-medium">{tgOn ? "Or use your own bot" : "Connect your Telegram bot"}</p>
                <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[13px] text-muted">
                  <li>
                    In Telegram, open <b>@BotFather</b>, send <b>/newbot</b> and follow the steps. It gives you a token like <code>123456789:AA…</code>
                  </li>
                  <li>Paste the token below. Messages clients send to your bot will show up here.</li>
                  <li>
                    Optional, with Telegram Premium: in BotFather turn on <b>Business Mode</b> for the bot, then add it under{" "}
                    <b>Settings &gt; Telegram Business &gt; Chatbots</b> to also see your personal chats with clients.
                  </li>
                </ol>
                <form action={saveTelegramBot} className="mt-3 flex flex-wrap gap-2">
                  <input
                    name="token"
                    type="password"
                    required
                    autoComplete="off"
                    placeholder="Bot token from @BotFather"
                    className="min-w-0 flex-1 rounded-full border border-line bg-paper px-4 py-2.5 text-sm outline-none focus:border-ink"
                  />
                  <button className="rounded-full bg-ink px-5 py-2.5 text-sm font-medium text-white hover:bg-ink/85">Connect bot</button>
                </form>
              </div>
            </div>
          )}

          {tgConnected && (
            <div className="mt-5 border-t border-line pt-4">
              {texts && (
                <form action={saveBotTexts} className="mb-5 space-y-3 rounded-2xl bg-paper/70 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-[13.5px] font-medium">Auto-replies from @{tgStatus.ownBot}</p>
                    <label className="flex items-center gap-2 text-[13px]">
                      <input type="checkbox" name="enabled" defaultChecked={texts.enabled} className="h-4 w-4 accent-[#229ed9]" />
                      On
                    </label>
                  </div>
                  {sp.saved === "bot" && <p className="text-[13px] text-emerald-700">Saved.</p>}
                  <label className="block text-[12.5px] text-muted">
                    Greeting, sent when a client opens the bot
                    <textarea name="greeting" rows={3} defaultValue={texts.greeting} maxLength={1000} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[13.5px] text-ink outline-none focus:border-ink" />
                  </label>
                  <label className="block text-[12.5px] text-muted">
                    Reply after the client writes what they need
                    <textarea name="thanks" rows={2} defaultValue={texts.thanks} maxLength={1000} className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-[13.5px] text-ink outline-none focus:border-ink" />
                  </label>
                  <button className="rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white hover:bg-ink/85">Save</button>
                </form>
              )}
              {tgStatus.ownBot && tgStatus.business !== "on" && (
                <p className="mb-3 text-[13px] text-muted">
                  Tip: with Telegram Premium, turn on Business Mode for @{tgStatus.ownBot} in BotFather and add it under Settings &gt; Telegram Business &gt;
                  Chatbots to also see your personal chats with clients.
                </p>
              )}
              <p className="text-[12px] font-medium text-muted">Latest messages from clients</p>
              {recentTg.length === 0 ? (
                <p className="mt-1 text-[13px] text-muted">Nothing yet. New messages will appear as clients write to you.</p>
              ) : (
                <ul className="mt-2 divide-y divide-line text-[13px]">
                  {recentTg.map((m) => (
                    <li key={m.id} className="flex items-baseline gap-3 py-2">
                      <span className="shrink-0 font-medium">{m.subject ?? m.sender_name ?? "Client"}</span>
                      <span className="truncate text-muted">{m.body}</span>
                      <span className="ml-auto shrink-0 text-[12px] text-muted">{formatInTz(new Date(m.occurred_at), user.timezone)}</span>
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
              <p className="font-medium">Alerts in Telegram</p>
              <p className="text-sm text-muted">
                {alerts.on
                  ? "On. Every new lead and message is sent to your Telegram."
                  : "Get every new lead in your Telegram the moment it arrives, plus a morning summary."}
              </p>
            </div>
            {alerts.on && (
              <div className="flex gap-2">
                <form action={alertsTest}>
                  <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">Send test</button>
                </form>
                <form action={alertsOff}>
                  <button className="rounded-full border border-line px-4 py-2 text-sm hover:bg-paper">Turn off</button>
                </form>
              </div>
            )}
          </div>
          {sp.alerts === "test_ok" && <p className="mt-3 text-[13px] text-emerald-700">Test sent. Check your Telegram.</p>}
          {sp.alerts === "test_failed" && <p className="mt-3 text-[13px] text-red-700">Couldn&apos;t send. Turn alerts off and on again.</p>}
          {alerts.on ? (
            <form action={alertsSummary} className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-[13.5px]">
              <label className="flex items-center gap-2">
                <input type="checkbox" name="summary" defaultChecked={alerts.summary} className="h-4 w-4" />
                Morning summary at 8:00 (yesterday&apos;s leads and who is waiting for a reply)
              </label>
              <button className="rounded-full bg-ink px-4 py-1.5 text-[13px] font-medium text-white hover:bg-ink/85">Save</button>
              {sp.alerts === "saved" && <span className="text-emerald-700">Saved.</span>}
            </form>
          ) : aCode && alertBot ? (
            <div className="mt-4 border-t border-line pt-4 text-[13.5px]">
              <p>
                Open <b>@{alertBot}</b> from <b>your own</b> Telegram account and press <b>Start</b>:
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a href={`tg://resolve?domain=${alertBot}&start=${aCode}`} className="rounded-full bg-[#229ed9] px-4 py-2 text-[13px] font-medium text-white hover:opacity-90">
                  Open in Telegram app
                </a>
                <a href={`https://t.me/${alertBot}?start=${aCode}`} target="_blank" rel="noreferrer" className="rounded-full border border-line px-4 py-2 text-[13px] hover:bg-paper">
                  Open t.me link
                </a>
              </div>
              <p className="mt-3 text-[12.5px] text-muted">If neither opens: find @{alertBot} in Telegram and send it this message, then refresh this page.</p>
              <CopyBox label="" text={`/start ${aCode}`} />
            </div>
          ) : (
            <p className="mt-4 border-t border-line pt-4 text-[13px] text-muted">Connect a Telegram bot above first, then turn on alerts here.</p>
          )}
        </div>

        <h2 className="mt-12 text-[13px] font-medium uppercase tracking-[0.14em] text-muted">Coming soon</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {SOON.map((s) => (
            <div key={s.name} className="flex items-center gap-4 rounded-2xl border border-line bg-white/60 p-4">
              <ServiceIcon name={s.icon} size={40} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{s.name}</p>
                <p className="text-[13px] text-muted">{s.text}</p>
              </div>
              <span className="rounded-full bg-paper px-3 py-1 text-[12px] text-muted">Soon</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
