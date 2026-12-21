import type { Metadata } from "next";
import { Cormorant, Inter, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { BRAND } from "@/lib/brand";
import { getLang } from "@/lib/i18n";

const inter = Inter({ subsets: ["latin", "cyrillic"], variable: "--font-inter" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument" });
// Instrument Serif has no Cyrillic; the browser takes Russian letters from Cormorant.
const cyr = Cormorant({ subsets: ["cyrillic"], weight: "500", style: ["normal", "italic"], variable: "--font-cyr" });

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return lang === "ru"
    ? {
        title: `${BRAND}: ваш AI-менеджер для бизнеса`,
        description: "Все заявки и сообщения из сайта, Telegram и почты в одном месте. Спросите голосом или текстом.",
      }
    : {
        title: `${BRAND}: your AI business manager`,
        description: "Every lead and message from your website, Telegram and email in one place. Ask by voice or text.",
      };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className={`${inter.variable} ${serif.variable} ${cyr.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
