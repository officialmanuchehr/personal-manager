import Link from "next/link";
import { adminResetLink, connectTelegramWebhook, logout } from "@/app/actions";
import { Logo, ServiceIcon } from "@/components/ui";
import { adminUsers, requireAdmin } from "@/lib/admin";
import { db } from "@/lib/db";
import { CopyBox } from "@/components/CopyBox";
import { googleConfigured } from "@/lib/google";
import { PLANS, getPlan } from "@/lib/plans";
import { botUsername, telegramConfigured, telegramWebhookInfo, telegramWebhookUrl } from "@/lib/telegram";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin" };

const TZ = process.env.ADMIN_TIMEZONE || "Asia/Dushanbe";

function fmt(iso: string | null) {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

const PROVIDER_LABEL: Record<string, string> = { google: "Gmail + Calendar" };

async function telegramState() {
  if (!telegramConfigured()) return { ok: false as const, status: "Needs bot token", detail: "Add TELEGRAM_BOT_TOKEN in Vercel", bot: null, webhookOk: false, error: null as string | null };
  const [bot, info] = await Promise.all([botUsername(), telegramWebhookInfo().catch(() => null)]);
  const webhookOk = info?.url === telegramWebhookUrl();
  const error = info?.last_error_message ?? (bot ? null : "Bot token was rejected by Telegram");
  return { ok: Boolean(bot && webhookOk), status: !bot ? "Token invalid" : webhookOk ? "Live" : "Webhook not set", detail: "", bot, webhookOk, error };
}

export default async function AdminPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const admin = await requireAdmin();
  const sp = await searchParams;
  const [tgs, feedback] = await Promise.all([telegramState(), db().listFeedback(20)]);
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const users = await adminUsers(monthStart);

  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const withPlan = users.filter((u) => getPlan(u.plan));
  const mrr = withPlan.reduce((sum, u) => sum + (getPlan(u.plan)?.price ?? 0), 0);
  const messagesMonth = users.reduce((s, u) => s + u.messages_month, 0);
  const activeWeek = users.filter((u) => u.last_active && new Date(u.last_active).getTime() >= weekAgo).length;
  const googleReal = users.filter((u) => u.providers.includes("google")).length;
  const googleDemo = users.filter((u) => u.demo_providers.includes("google")).length;
  const formsUsers = users.filter((u) => u.forms_connected).length;
  const formsMonth = users.reduce((s, u) => s + u.forms_month, 0);
  const tgUsers = users.filter((u) => u.telegram_on).length;
  const tgMonth = users.reduce((s, u) => s + u.telegram_month, 0);

  const stats = [
    { label: "Users", value: users.length, note: `${users.length - withPlan.length} without a plan` },
    { label: "Monthly revenue", value: `$${mrr.toLocaleString()}`, note: "if billing were on" },
    { label: "AI messages this month", value: messagesMonth.toLocaleString(), note: "questions asked" },
    { label: "Active this week", value: activeWeek, note: "sent a message" },
  ];

  const plugins: { icon: Parameters<typeof ServiceIcon>[0]["name"]; name: string; status: string; ok: boolean | null; detail: string }[] = [
    {
      icon: "chat",
      name: "Claude AI",
      ok: Boolean(process.env.ANTHROPIC_API_KEY),
      status: process.env.ANTHROPIC_API_KEY ? "Live" : "Demo answers",
      detail: process.env.ANTHROPIC_API_KEY
        ? `Model ${process.env.ANTHROPIC_MODEL || "claude-opus-5-5"}`
        : "Add ANTHROPIC_API_KEY to answer for real",
    },
    {
      icon: "mail",
      name: "Gmail + Google Calendar",
      ok: googleConfigured(),
      status: googleConfigured() ? "Live" : "Demo only",
      detail: `${googleReal} real, ${googleDemo} demo connections${googleConfigured() ? "" : ". Google sign-in keys not added yet"}`,
    },
    {
      icon: "calendar",
      name: "Database (Supabase)",
      ok: Boolean(process.env.DATABASE_URL),
      status: process.env.DATABASE_URL ? "Connected" : "Local file",
      detail: `${users.length} users stored`,
    },
    {
      icon: "chat",
      name: "Website forms",
      ok: true,
      status: "Live",
      detail: `${formsUsers} sites connected, ${formsMonth} submissions this month`,
    },
    { icon: "whatsapp", name: "WhatsApp", ok: null, status: "Coming soon", detail: "Shown to users as coming soon" },
    {
      icon: "telegram",
      name: tgs.bot ? `Telegram (@${tgs.bot})` : "Telegram",
      ok: tgs.ok || tgUsers > 0,
      status: tgs.ok ? "Live" : tgUsers > 0 ? "Own bots only" : tgs.status,
      detail: `${tgUsers} accounts connected, ${tgMonth} messages this month${tgs.ok ? "" : ". Quick connect: " + (tgs.detail || "press Connect webhook below")}`,
    },
    { icon: "instagram", name: "Instagram", ok: null, status: "Coming soon", detail: "Shown to users as coming soon" },
    { icon: "ads", name: "Facebook Ads", ok: null, status: "Coming soon", detail: "Shown to users as coming soon" },
  ];

  return (
    <main className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6">
      <nav className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Logo href="/admin" />
          <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11px] font-medium uppercase tracking-wider text-white">
            Admin
          </span>
        </div>
        <div className="flex items-center gap-2 text-[13px]">
          <Link href="/app/dashboards/form" className="rounded-full px-4 py-2 hover:bg-white">
            Lead dashboards
          </Link>
          <Link href="/app" className="rounded-full px-4 py-2 hover:bg-white">
            Open chat
          </Link>
          <form action={logout}>
            <button className="rounded-full px-4 py-2 text-muted hover:bg-white">Log out</button>
          </form>
        </div>
      </nav>

      <header className="pt-10 pb-8">
        <h1 className="font-serif text-4xl sm:text-5xl">
          Good to see you, <em>{admin.name.split(" ")[0]}</em>
        </h1>
        <p className="mt-2 text-[14px] text-muted">Everything happening in your product, in one place. Times are {TZ}.</p>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-3xl border border-line bg-white/70 p-5 backdrop-blur">
            <p className="text-[12px] text-muted">{s.label}</p>
            <p className="mt-2 font-serif text-4xl">{s.value}</p>
            <p className="mt-1 text-[12px] text-muted">{s.note}</p>
          </div>
        ))}
      </section>

      <section className="mt-3 grid gap-3 lg:grid-cols-[1fr_2fr]">
        <div className="rounded-3xl border border-line bg-white/70 p-5">
          <h2 className="text-[15px] font-medium">Plans</h2>
          <div className="mt-4 space-y-4">
            {PLANS.map((p) => {
              const n = users.filter((u) => u.plan === p.id).length;
              const pct = users.length ? Math.round((n / users.length) * 100) : 0;
              return (
                <div key={p.id}>
                  <div className="flex items-baseline justify-between text-[13.5px]">
                    <span>
                      {p.name} <span className="text-muted">${p.price}</span>
                    </span>
                    <span className="tabular-nums">
                      {n} <span className="text-muted">· ${(n * p.price).toLocaleString()}/mo</span>
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl border border-line bg-white/70 p-5">
          <h2 className="text-[15px] font-medium">Plugins and connections</h2>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {plugins.map((p) => (
              <li key={p.name} className="flex items-center gap-3 rounded-2xl bg-white p-3">
                <ServiceIcon name={p.icon} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-[13.5px] font-medium">{p.name}</span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${
                        p.ok === null ? "bg-line text-muted" : p.ok ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                  <p className="truncate text-[12px] text-muted">{p.detail}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {telegramConfigured() && (
        <section className="mt-3 flex flex-wrap items-center gap-4 rounded-3xl border border-line bg-white/70 p-5">
          <ServiceIcon name="telegram" size={34} />
          <div className="min-w-0 flex-1 text-[13px]">
            <p className="text-[15px] font-medium">Telegram bot{tgs.bot ? ` @${tgs.bot}` : ""}</p>
            <p className="text-muted">
              {tgs.webhookOk ? "Webhook is connected to this app." : "Webhook is not pointed at this app yet. Press the button once after adding the bot token."}
              {tgs.error ? ` Last error from Telegram: ${tgs.error}` : ""}
            </p>
            {sp.telegram && (
              <p className={`mt-1 ${sp.telegram === "ok" ? "text-emerald-700" : "text-red-700"}`}>
                {sp.telegram === "ok" ? "Webhook connected." : sp.telegram}
              </p>
            )}
          </div>
          <form action={connectTelegramWebhook}>
            <button className="rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white hover:bg-ink/85">
              {tgs.webhookOk ? "Reconnect webhook" : "Connect webhook"}
            </button>
          </form>
        </section>
      )}

      {sp.reset_link && (
        <section className="mt-3 rounded-3xl border border-amber-200 bg-amber-50/60 p-5 text-[13px]">
          <p className="font-medium">
            Password reset link for {users.find((u) => u.id === sp.reset_for)?.email ?? "user"} (one use, valid 48 hours)
          </p>
          <p className="text-muted">Send it to them privately. Opening it lets them set a new password.</p>
          <CopyBox label="" text={sp.reset_link} />
        </section>
      )}

      <section id="users" className="mt-3 overflow-hidden rounded-3xl border border-line bg-white/70">
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <h2 className="text-[15px] font-medium">Users</h2>
          <span className="text-[12px] text-muted">{users.length} total</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[13px]">
            <thead className="text-[11.5px] uppercase tracking-wider text-muted">
              <tr className="border-y border-line">
                <th className="px-5 py-2.5 font-medium">User</th>
                <th className="px-3 py-2.5 font-medium">Plan</th>
                <th className="px-3 py-2.5 font-medium">Usage this month</th>
                <th className="px-3 py-2.5 font-medium">Chats</th>
                <th className="px-3 py-2.5 font-medium">Connected</th>
                <th className="px-3 py-2.5 font-medium">Signed up</th>
                <th className="px-3 py-2.5 font-medium">Last active</th>
                <th className="px-5 py-2.5 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {users.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-muted">
                    No users yet.
                  </td>
                </tr>
              )}
              {users.map((u) => {
                const plan = getPlan(u.plan);
                const pct = plan ? Math.min(100, Math.round((u.messages_month / plan.monthlyMessages) * 100)) : 0;
                return (
                  <tr key={u.id} className="border-b border-line/70 last:border-0">
                    <td className="px-5 py-3">
                      <p className="font-medium">{u.name}</p>
                      <p className="text-[12px] text-muted">{u.email}</p>
                    </td>
                    <td className="px-3 py-3">
                      {plan ? (
                        <span className="rounded-full bg-ink px-2.5 py-0.5 text-[11.5px] text-white">{plan.name}</span>
                      ) : (
                        <span className="text-muted">No plan</span>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span className="tabular-nums">
                        {u.messages_month}
                        {plan && <span className="text-muted"> / {plan.monthlyMessages.toLocaleString()}</span>}
                      </span>
                      {plan && (
                        <div className="mt-1 h-1 w-28 overflow-hidden rounded-full bg-line">
                          <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 tabular-nums">{u.conversations}</td>
                    <td className="px-3 py-3">
                      {u.providers.length + u.demo_providers.length === 0 && !u.forms_connected && !u.telegram_on && <span className="text-muted">None</span>}
                      {u.telegram_on && (
                        <span className="mr-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] text-emerald-700">Telegram ({u.telegram_month})</span>
                      )}
                      {u.forms_connected && (
                        <span className="mr-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] text-emerald-700">Website ({u.forms_month})</span>
                      )}
                      {u.providers.map((p) => (
                        <span key={p} className="mr-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] text-emerald-700">
                          {PROVIDER_LABEL[p] ?? p}
                        </span>
                      ))}
                      {u.demo_providers.map((p) => (
                        <span key={p} className="mr-1 rounded-full bg-line px-2 py-0.5 text-[11.5px] text-muted">
                          {PROVIDER_LABEL[p] ?? p} (demo)
                        </span>
                      ))}
                    </td>
                    <td className="px-3 py-3 text-muted">{fmt(u.created_at)}</td>
                    <td className="px-3 py-3 text-muted">{fmt(u.last_active)}</td>
                    <td className="px-5 py-3 text-right">
                      <form action={adminResetLink}>
                        <input type="hidden" name="userId" value={u.id} />
                        <button className="whitespace-nowrap rounded-full border border-line px-3 py-1 text-[12px] hover:bg-white">Reset link</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section className="mt-3 rounded-3xl border border-line bg-white/70 p-5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[15px] font-medium">Feedback</h2>
          <span className="text-[12px] text-muted">latest {feedback.length}</span>
        </div>
        {feedback.length === 0 ? (
          <p className="mt-2 text-[13px] text-muted">No feedback yet. Users send it with the 💡 button in the sidebar.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-[13px]">
            {feedback.map((f) => (
              <li key={f.id} className="py-2.5">
                <p className="whitespace-pre-wrap">{f.message}</p>
                <p className="mt-0.5 text-[12px] text-muted">
                  {f.user_name ?? "Deleted user"} · {f.user_email ?? ""}
                  {f.page ? ` · ${f.page}` : ""} · {fmt(f.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
