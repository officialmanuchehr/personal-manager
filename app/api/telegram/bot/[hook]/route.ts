import { timingSafeEqual } from "node:crypto";
import { handleOwnBotUpdate, ownBotForHook, ownBotSecret, type TgUpdate } from "@/lib/telegram";

function sameSecret(a: string | null, b: string) {
  if (!a || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

/** Webhook for a user's own Telegram bot (token pasted in Connections). */
export async function POST(req: Request, { params }: { params: Promise<{ hook: string }> }) {
  const { hook } = await params;
  if (!/^[A-Za-z0-9_-]{16,80}$/.test(hook)) return new Response("Not found", { status: 404 });
  if (!sameSecret(req.headers.get("x-telegram-bot-api-secret-token"), ownBotSecret(hook))) {
    return new Response("Forbidden", { status: 403 });
  }
  const bot = await ownBotForHook(hook);
  if (!bot) return new Response("ok"); // bot was disconnected; acknowledge so Telegram stops retrying
  try {
    await handleOwnBotUpdate(bot.userId, bot.token, (await req.json()) as TgUpdate);
  } catch (e) {
    console.error("own telegram bot webhook error", e);
  }
  return new Response("ok");
}
