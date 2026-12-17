import { timingSafeEqual } from "node:crypto";
import { handleTelegramUpdate, telegramConfigured, telegramWebhookSecret, type TgUpdate } from "@/lib/telegram";

function sameSecret(a: string | null, b: string) {
  if (!a || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Telegram Bot API webhook (business chats). Always answers 200 so Telegram doesn't retry forever. */
export async function POST(req: Request) {
  if (!telegramConfigured()) return new Response("Not configured", { status: 404 });
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), telegramWebhookSecret())) {
    return new Response("Forbidden", { status: 403 });
  }
  try {
    const update = (await req.json()) as TgUpdate;
    await handleTelegramUpdate(update);
  } catch (e) {
    console.error("telegram webhook error", e);
  }
  return new Response("ok");
}
