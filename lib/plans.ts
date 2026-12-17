export type PlanId = "starter" | "business" | "pro";

export type Plan = {
  id: PlanId;
  name: string;
  price: number;
  tagline: string;
  monthlyMessages: number;
  features: { text: string; soon?: boolean }[];
  highlight?: boolean;
};

export const PLANS: Plan[] = [
  {
    id: "starter",
    name: "Starter",
    price: 20,
    tagline: "For solo founders who want a calmer inbox.",
    monthlyMessages: 300,
    features: [
      { text: "Gmail and Google Calendar" },
      { text: "Chat by text or voice" },
      { text: "300 AI messages a month" },
      { text: "Daily summary on request" },
    ],
  },
  {
    id: "business",
    name: "Business",
    price: 49,
    tagline: "For owners running sales across channels.",
    monthlyMessages: 1500,
    highlight: true,
    features: [
      { text: "Everything in Starter" },
      { text: "1,500 AI messages a month" },
      { text: "WhatsApp, Telegram and Instagram", soon: true },
      { text: "Morning brief every day", soon: true },
    ],
  },
  {
    id: "pro",
    name: "Pro",
    price: 99,
    tagline: "For teams that want one assistant for everything.",
    monthlyMessages: 5000,
    features: [
      { text: "Everything in Business" },
      { text: "5,000 AI messages a month" },
      { text: "Facebook and Instagram Ads reports", soon: true },
      { text: "Priority support" },
    ],
  },
];

export function getPlan(id: string | null | undefined): Plan | undefined {
  return PLANS.find((p) => p.id === id);
}
