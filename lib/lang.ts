// Shared by client components (no server-only imports).
export type Lang = "ru" | "en";
export const pick = (lang: Lang, ru: string, en: string) => (lang === "ru" ? ru : en);
