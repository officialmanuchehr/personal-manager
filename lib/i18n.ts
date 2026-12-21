import "server-only";
import { cookies } from "next/headers";

export type Lang = "ru" | "en";
export const DEFAULT_LANG: Lang = "ru";

export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("lang")?.value;
  return v === "en" || v === "ru" ? v : DEFAULT_LANG;
}

/** Server components: const t = await translator(); t("Привет", "Hello") */
export async function translator() {
  const lang = await getLang();
  return Object.assign((ru: string, en: string) => (lang === "ru" ? ru : en), { lang });
}

export function dateLocale(lang: Lang) {
  return lang === "ru" ? "ru-RU" : "en-GB";
}
