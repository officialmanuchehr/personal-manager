import { translator } from "@/lib/i18n";
import { LangSwitch } from "./LangSwitch";
import { Logo, Spark } from "./ui";

export async function AuthShell({ title, subtitle, children }: { title: React.ReactNode; subtitle: string; children: React.ReactNode }) {
  const t = await translator();
  return (
    <main className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-6 py-6 sm:px-12">
        <div className="flex items-center justify-between">
          <Logo />
          <LangSwitch lang={t.lang} />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-12">
          <h1 className="font-serif text-5xl leading-none">{title}</h1>
          <p className="mb-8 mt-3 text-[15px] text-muted">{subtitle}</p>
          {children}
        </div>
      </div>
      <div className="relative m-3 hidden overflow-hidden rounded-[32px] bg-ink p-12 text-white lg:flex lg:flex-col lg:justify-end">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-accent/30 blur-3xl" />
        <div className="absolute -left-10 bottom-40 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="glass relative mb-10 max-w-sm rounded-3xl p-6 text-ink shadow-float">
          <div className="flex justify-end">
            <div className="rounded-2xl rounded-br-md bg-paper px-4 py-2 text-sm">{t("Что у меня сегодня?", "What does my day look like?")}</div>
          </div>
          <div className="mt-4 flex gap-3 text-sm leading-relaxed">
            <Spark className="mt-1 h-4 w-4 shrink-0 text-accent" />
            <p>{t("5 новых заявок, 2 клиента ждут ответа. Первый звонок в 10:00 с Азизом.", "5 new leads, 2 clients waiting for a reply. Your first call is at 10:00 with Aziz.")}</p>
          </div>
        </div>
        <p className="relative font-serif text-5xl leading-[1.02]">
          {t("Меньше хаоса.", "Less chaos.")}
          <br />
          <em>{t("Больше ясности.", "More clarity.")}</em>
        </p>
      </div>
    </main>
  );
}
