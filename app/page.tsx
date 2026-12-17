import Link from "next/link";
import { PlanCards } from "@/components/PlanCards";
import { Arrow, Logo, ServiceIcon, Spark } from "@/components/ui";
import { currentUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";

export default async function Home() {
  const user = await currentUser();
  const cta = user ? (user.plan ? "/app" : "/plans") : "/signup";

  return (
    <main className="mx-auto max-w-[1240px] px-4 py-4 sm:px-6">
      {/* Hero frame */}
      <section className="relative overflow-hidden rounded-[32px] border border-white/70 bg-[#f7f6f3] shadow-soft">
        <nav className="relative z-20 flex items-center justify-between px-6 py-5 sm:px-10">
          <Logo />
          <div className="hidden items-center gap-1 rounded-full border border-line bg-white/70 p-1 text-[13px] md:flex">
            {[
              ["How it works", "#how"],
              ["Integrations", "#integrations"],
              ["Pricing", "#pricing"],
            ].map(([label, href]) => (
              <a key={href} href={href} className="rounded-full px-4 py-1.5 text-ink/80 hover:bg-paper">
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2">
            {!user && (
              <Link href="/login" className="hidden rounded-full px-4 py-2 text-[13px] text-ink/80 hover:bg-white sm:block">
                Log in
              </Link>
            )}
            <Link href={cta} className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-[13px] font-medium text-white">
              {user ? "Open app" : "Get started"} <Arrow />
            </Link>
          </div>
        </nav>

        <div className="relative z-10 px-6 pt-10 text-center sm:pt-14">
          <h1 className="font-serif text-[52px] leading-[0.95] tracking-tight sm:text-[84px]">
            Your whole business,
            <br />
            <em>in one conversation.</em>
          </h1>
          <p className="mx-auto mt-6 max-w-md text-[15px] leading-relaxed text-muted">
            {BRAND} connects to your email, calendar and messengers. Just ask, by voice or text, and get the answer in seconds.
          </p>
          <div className="mt-8 flex items-center justify-center gap-3">
            <Link href={cta} className="inline-flex items-center gap-2 rounded-full bg-ink px-6 py-3 text-sm font-medium text-white">
              Start now <Arrow />
            </Link>
            <a href="#pricing" className="rounded-full border border-line bg-white px-6 py-3 text-sm font-medium">
              See pricing
            </a>
          </div>
        </div>

        {/* Visual */}
        <div className="relative mx-auto mt-14 h-[460px] max-w-[1100px] sm:h-[500px]">
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1100 500" preserveAspectRatio="none" fill="none">
            <path d="M120 40 C 160 260, 330 300, 420 300" stroke="#d9d6cf" strokeWidth="1" />
            <path d="M980 70 C 960 250, 800 300, 690 290" stroke="#d9d6cf" strokeWidth="1" />
          </svg>

          {/* Left floating card */}
          <div className="floaty glass absolute left-[3%] top-[-10px] hidden w-[220px] rounded-3xl p-5 text-left shadow-float lg:block">
            <ServiceIcon name="mic" size={34} />
            <p className="mt-4 text-[15px] font-medium leading-snug">Just say it out loud.</p>
            <p className="mt-1.5 text-[13px] text-muted">Ask by voice on the way to a meeting. It understands you.</p>
          </div>

          {/* Right floating card */}
          <div className="floaty-slow glass absolute right-[3%] top-[20px] hidden w-[220px] rounded-3xl p-5 text-left shadow-float lg:block">
            <div className="flex -space-x-2">
              <ServiceIcon name="mail" size={30} />
              <ServiceIcon name="calendar" size={30} />
              <ServiceIcon name="whatsapp" size={30} />
            </div>
            <p className="mt-4 text-[15px] font-medium leading-snug">Every channel, one place.</p>
            <p className="mt-1.5 text-[13px] text-muted">Gmail and Calendar today, messengers next.</p>
          </div>

          {/* Center chat mock */}
          <div className="absolute bottom-0 left-1/2 w-[min(560px,92%)] -translate-x-1/2">
            <div className="rounded-t-[30px] border border-b-0 border-white bg-white p-6 shadow-float sm:p-8">
              <div className="flex items-center gap-2 text-[12px] text-muted">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Gmail and Calendar connected
              </div>
              <div className="mt-6 flex justify-end">
                <div className="rounded-2xl rounded-br-md bg-paper px-4 py-2.5 text-[14px]">How many emails did I get today?</div>
              </div>
              <div className="mt-4 flex gap-3">
                <Spark className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <p className="text-[14px] leading-relaxed">
                  You got <b>14 emails</b> today, 5 still unread. The important ones are from Aziz about the price list and
                  Bobur with a wholesale order.
                </p>
              </div>
              <div className="mt-5 flex justify-end">
                <div className="rounded-2xl rounded-br-md bg-paper px-4 py-2.5 text-[14px]">And how many calls are booked?</div>
              </div>
              <div className="mt-4 flex gap-3">
                <Spark className="mt-1 h-4 w-4 shrink-0 text-accent" />
                <p className="text-[14px] leading-relaxed">
                  <b>2 calls</b> today: Aziz Karimov at 10:00 and Bobur Tursunov at 15:30.
                </p>
              </div>
              <div className="mt-6 flex items-center gap-2 rounded-full border border-line px-4 py-2.5 text-[13px] text-muted">
                Ask anything about your business...
                <span className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-full bg-ink text-white">
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" strokeLinecap="round" /></svg>
                </span>
              </div>
            </div>
          </div>

          {/* Small floating stat cards */}
          <div className="floaty glass absolute left-[calc(50%-400px)] top-[200px] hidden items-center gap-3 rounded-2xl px-4 py-3 shadow-float md:flex">
            <ServiceIcon name="mail" size={32} />
            <div className="text-left">
              <p className="text-[13px] font-medium">Gmail</p>
              <p className="text-[12px] text-muted">14 new today</p>
            </div>
          </div>
          <div className="floaty-slow glass absolute right-[calc(50%-410px)] top-[230px] hidden items-center gap-3 rounded-2xl px-4 py-3 shadow-float md:flex">
            <ServiceIcon name="calendar" size={32} />
            <div className="text-left">
              <p className="text-[13px] font-medium">Calendar</p>
              <p className="text-[12px] text-muted">2 calls booked</p>
            </div>
          </div>

          <div className="absolute bottom-8 left-8 hidden text-left lg:block">
            <div className="mb-3 h-px w-10 bg-ink/30" />
            <p className="text-[13px] text-muted">
              Built for business owners
              <br />
              who live in their inbox.
            </p>
          </div>
          <div className="absolute bottom-8 right-8 hidden text-right lg:block">
            <Spark className="mb-3 ml-auto h-4 w-4" />
            <p className="text-[13px] text-muted">
              Fewer tabs.
              <br />
              More done.
            </p>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="px-2 py-24 sm:px-8">
        <p className="text-center text-[13px] uppercase tracking-[0.18em] text-muted">How it works</p>
        <h2 className="mt-3 text-center font-serif text-5xl">
          Three steps to a <em>calmer</em> day
        </h2>
        <div className="mt-14 grid gap-5 md:grid-cols-3">
          {[
            ["01", "Create your account", "Sign up with your email and choose the plan that fits your business."],
            ["02", "Connect your accounts", "One click for Gmail and Google Calendar. Messengers and ads are coming next."],
            ["03", "Just ask", "\u201cHow many emails did I get today?\u201d \u201cWho do I have calls with?\u201d Type it or say it."],
          ].map(([n, title, text]) => (
            <div key={n} className="rounded-[28px] bg-white p-7 shadow-soft">
              <span className="font-serif text-4xl text-ink/25">{n}</span>
              <h3 className="mt-6 text-lg font-medium">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Integrations */}
      <section id="integrations" className="rounded-[32px] bg-white px-6 py-20 shadow-soft sm:px-12">
        <div className="grid items-center gap-12 md:grid-cols-2">
          <div>
            <p className="text-[13px] uppercase tracking-[0.18em] text-muted">Integrations</p>
            <h2 className="mt-3 font-serif text-5xl leading-[1.02]">
              Connect once.
              <br />
              <em>Ask forever.</em>
            </h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-muted">
              Read-only access, encrypted tokens, and you can disconnect any account in one click.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ["mail", "Gmail", true],
                ["calendar", "Calendar", true],
                ["whatsapp", "WhatsApp", false],
                ["telegram", "Telegram", false],
                ["instagram", "Instagram", false],
                ["ads", "Facebook Ads", false],
              ] as const
            ).map(([icon, name, live]) => (
              <div key={name} className="flex flex-col items-start gap-4 rounded-2xl border border-line bg-[#fbfaf8] p-4">
                <ServiceIcon name={icon} />
                <div>
                  <p className="text-sm font-medium">{name}</p>
                  <p className={`text-xs ${live ? "text-emerald-600" : "text-muted"}`}>{live ? "Available" : "Coming soon"}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="px-2 py-24 sm:px-8">
        <p className="text-center text-[13px] uppercase tracking-[0.18em] text-muted">Pricing</p>
        <h2 className="mt-3 text-center font-serif text-5xl">
          Simple plans, <em>no surprises</em>
        </h2>
        <div className="mt-14">
          <PlanCards mode="link" />
        </div>
      </section>

      <footer className="flex flex-col items-center justify-between gap-3 border-t border-line px-2 py-8 text-[13px] text-muted sm:flex-row">
        <Logo />
        <p>
          © {new Date().getFullYear()} {BRAND}. All rights reserved.
        </p>
      </footer>
    </main>
  );
}
