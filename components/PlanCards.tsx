import Link from "next/link";
import { type Lang, pick } from "@/lib/lang";
import { PLANS } from "@/lib/plans";
import { Arrow, Check } from "./ui";

/** mode "link": marketing page, buttons go to sign-up. mode "choose": buttons submit the plan. */
export function PlanCards({
  mode,
  action,
  current,
  lang,
}: {
  lang: Lang;
  mode: "link" | "choose";
  action?: (form: FormData) => Promise<void>;
  current?: string | null;
}) {
  const t = (ru: string, en: string) => pick(lang, ru, en);
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {PLANS.map((p) => {
        const dark = p.highlight;
        const isCurrent = current === p.id;
        const btn = `mt-8 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-medium transition ${
          dark ? "bg-white text-ink hover:bg-white/90" : "bg-ink text-white hover:bg-ink/85"
        }`;
        return (
          <div
            key={p.id}
            className={`relative flex flex-col rounded-[28px] p-7 shadow-soft ${dark ? "bg-ink text-white" : "bg-white"}`}
          >
            {dark && (
              <span className="absolute right-6 top-6 rounded-full bg-white/15 px-3 py-1 text-xs">{t("Популярный", "Most popular")}</span>
            )}
            <h3 className="text-lg font-medium">{p.name}</h3>
            <p className={`mt-1 text-sm ${dark ? "text-white/60" : "text-muted"}`}>{p.tagline[lang]}</p>
            <div className="mt-6 flex items-baseline gap-1">
              <span className="font-serif text-6xl leading-none">${p.price}</span>
              <span className={`text-sm ${dark ? "text-white/60" : "text-muted"}`}>{t("/ мес", "/ month")}</span>
            </div>
            <ul className="mt-6 space-y-3 text-sm">
              {p.features.map((f) => (
                <li key={f.en} className="flex items-start gap-2.5">
                  <Check className={`mt-0.5 ${dark ? "text-white" : "text-ink"}`} />
                  <span className={f.soon ? (dark ? "text-white/55" : "text-muted") : ""}>
                    {f[lang]}
                    {f.soon && (
                      <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] ${dark ? "bg-white/10" : "bg-paper"}`}>{t("скоро", "soon")}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex-1" />
            {mode === "link" ? (
              <Link href={`/signup?plan=${p.id}`} className={btn}>
                {t("Начать с", "Start with")} {p.name} <Arrow />
              </Link>
            ) : (
              <form action={action}>
                <input type="hidden" name="plan" value={p.id} />
                <button className={btn} disabled={isCurrent}>
                  {isCurrent ? t("Ваш тариф", "Your current plan") : <>{t("Выбрать", "Choose")} {p.name} <Arrow /></>}
                </button>
              </form>
            )}
          </div>
        );
      })}
    </div>
  );
}
