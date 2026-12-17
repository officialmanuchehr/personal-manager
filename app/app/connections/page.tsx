import { connectDemo, disconnect, setupForms } from "@/app/actions";
import { CopyBox } from "@/components/CopyBox";
import { ServiceIcon } from "@/components/ui";
import { requirePlanUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { appUrl, googleConfigured } from "@/lib/google";
import { formatInTz } from "@/lib/time";

const ERRORS: Record<string, string> = {
  google_denied: "Google access was not granted. Try again and allow Gmail and Calendar.",
  google_state: "The sign-in link expired. Please try again.",
  google_failed: "Google sign-in failed. Please try again.",
  google_not_configured: "Google sign-in isn't set up on this server yet.",
};

const SOON = [
  { icon: "whatsapp", name: "WhatsApp Business", text: "Unread chats and new leads" },
  { icon: "telegram", name: "Telegram", text: "Business chats and DMs" },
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
  const htmlSnippet = formUrl
    ? `<form action="${formUrl}" method="POST">\n  <input name="name" placeholder="Name" required>\n  <input name="email" type="email" placeholder="Email">\n  <input name="phone" placeholder="Phone">\n  <textarea name="message" placeholder="Message"></textarea>\n  <input name="_gotcha" style="display:none">\n  <button type="submit">Send</button>\n</form>`
    : "";

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-3xl px-5 py-12">
        <h1 className="font-serif text-5xl">Connections</h1>
        <p className="mt-2 text-[15px] text-muted">Connect your accounts so your manager can answer with real data. Access is read-only.</p>

        {sp.error && <p className="mt-6 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">{ERRORS[sp.error] ?? "Something went wrong."}</p>}
        {sp.connected && <p className="mt-6 rounded-2xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Google is connected. Go ask your first question.</p>}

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
