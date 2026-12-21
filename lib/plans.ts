export type PlanId = "starter" | "business" | "pro";

type Text = { ru: string; en: string };

export type Plan = {
  id: PlanId;
  name: string;
  price: number;
  tagline: Text;
  monthlyMessages: number;
  features: (Text & { soon?: boolean })[];
  highlight?: boolean;
};

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: 20,
    tagline: { ru: "Для тех, кто ведёт бизнес один.", en: "For solo founders who want nothing to slip." },
    monthlyMessages: 300,
    features: [
      { ru: "Формы сайта и Telegram", en: "Website forms and Telegram" },
      { ru: "Уведомления о заявках в Telegram", en: "Lead alerts in Telegram" },
      { ru: "Чат текстом или голосом", en: "Chat by text or voice" },
      { ru: "300 AI-сообщений в месяц", en: "300 AI messages a month" },
    ],
  },
  {
    id: "business",
    name: "Business",
    price: 49,
    tagline: { ru: "Для владельцев, которые продают в нескольких каналах.", en: "For owners running sales across channels." },
    monthlyMessages: 1500,
    highlight: true,
    features: [
      { ru: "Всё из Starter", en: "Everything in Starter" },
      { ru: "1 500 AI-сообщений в месяц", en: "1,500 AI messages a month" },
      { ru: "Утренняя сводка каждый день", en: "Morning summary every day" },
      { ru: "WhatsApp и Instagram", en: "WhatsApp and Instagram", soon: true },
      { ru: "Gmail и Google Календарь", en: "Gmail and Google Calendar", soon: true },
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: 99,
    tagline: { ru: "Для команд, которым нужен один помощник на всё.", en: "For teams that want one assistant for everything." },
    monthlyMessages: 5000,
    features: [
      { ru: "Всё из Business", en: "Everything in Business" },
      { ru: "5 000 AI-сообщений в месяц", en: "5,000 AI messages a month" },
      { ru: "Отчёты по рекламе Facebook и Instagram", en: "Facebook and Instagram Ads reports", soon: true },
      { ru: "Приоритетная поддержка", en: "Priority support" },
    ],
  },
];

export function getPlan(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
