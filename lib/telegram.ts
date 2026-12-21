import "server-only";
import { createHmac } from "node:crypto";
import { authSecret, decrypt, encrypt } from "./crypto";
import { db } from "./db";
import { appUrl } from "./google";
import { alertNewItem, isFirstInConversation, tryEnableAlerts } from "./alerts";

/**
 * Telegram Business: one platform bot (token in TELEGRAM_BOT_TOKEN) that each user adds in
 * Telegram Settings > Telegram Business > Chatbots. Telegram then forwards their business chats
 * to our webhook. Needs Telegram Premium on the user's side.
 *
 * channel_tokens rows used:
 *   telegram_link  one-time code for the t.me/<bot>?start=<code> link that proves who the Telegram user is
 *   telegram       the user's Telegram user id
 *   telegram_bc    the business connection id ("off:<id>" when paused or removed)
 *
 * A user can also bring their own bot (paste its BotFather token in Connections):
 *   telegram_bot      their bot token, encrypted
 *   telegram_hook     random id in their webhook URL /api/telegram/bot/<hook>
 *   telegram_botname  their bot's @username
 * Their bot then receives (a) direct messages clients send to the bot and (b) business chats,
 * if they add the bot under Telegram Business > Chatbots. No separate linking step is needed.
 */

const API = () => (process.env.TELEGRAM_API_BASE ?? "https://api.telegram.org").replace(/\/$/, "");

export const telegramConfigured = () => Boolean(process.env.TELEGRAM_BOT_TOKEN);

/** Secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token, derived so no extra env var is needed. */
export const telegramWebhookSecret = () =>
  createHmac("sha256", authSecret()).update("telegram-webhook").digest("base64url").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);

export const telegramWebhookUrl = () => `${appUrl()}/api/telegram/webhook`;

export async function tg<T = unknown>(method: string, body: Record<string, unknown> = {}, token = process.env.TELEGRAM_BOT_TOKEN): Promise<T> {
  const r = await fetch(`${API()}/bot${token}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const j = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!j.ok) throw new Error(`Telegram ${method} failed: ${j.description ?? r.status}`);
  return j.result as T;
}

const g = globalThis as unknown as { __tgBot?: string };

export async function botUsername(): Promise<string | null> {
  if (!telegramConfigured()) return null;
  if (g.__tgBot) return g.__tgBot;
  try {
    const me = await tg<{ username: string }>("getMe");
    g.__tgBot = me.username;
    return me.username;
  } catch {
    return null;
  }
}

export const UPDATES = ["message", "business_connection", "business_message", "edited_business_message"];

export async function registerTelegramWebhook() {
  await tg("setWebhook", {
    url: telegramWebhookUrl(),
    secret_token: telegramWebhookSecret(),
    allowed_updates: UPDATES,
    drop_pending_updates: false,
  });
}

/** Makes sure the platform bot's webhook points here; cheap when it already does. */
export async function ensureTelegramWebhook() {
  if (!telegramConfigured()) return;
  try {
    const info = await telegramWebhookInfo();
    if (info.url !== telegramWebhookUrl()) await registerTelegramWebhook();
  } catch (e) {
    console.error("ensureTelegramWebhook failed", e);
  }
}

export async function telegramWebhookInfo() {
  return tg<{ url: string; pending_update_count: number; last_error_message?: string; last_error_date?: number }>("getWebhookInfo");
}

export type TgStatus = { linked: boolean; business: "none" | "on" | "off"; ownBot: string | null };

export async function telegramStatus(userId: string): Promise<TgStatus> {
  const [tgId, bc, ownBot] = await Promise.all([
    db().getChannelToken(userId, "telegram"),
    db().getChannelToken(userId, "telegram_bc"),
    db().getChannelToken(userId, "telegram_botname"),
  ]);
  return { linked: Boolean(tgId), business: !bc ? "none" : bc.startsWith("off:") ? "off" : "on", ownBot };
}

/** True when Telegram messages can arrive for this user (platform business link or their own bot). */
export async function telegramConnected(userId: string): Promise<boolean> {
  const s = await telegramStatus(userId);
  return s.business === "on" || Boolean(s.ownBot);
}

// ---------- User's own bot ----------

export const ownBotSecret = (hook: string) =>
  createHmac("sha256", authSecret()).update("telegram-own-bot:" + hook).digest("base64url").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64);

export const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,50}$/;

/** Checks the token with Telegram, points the bot's webhook at us and saves it. Returns the bot's @username. */
export async function connectOwnBot(userId: string, token: string, hook: string): Promise<string> {
  const me = await tg<{ username: string; can_connect_to_business?: boolean }>("getMe", {}, token);
  await tg(
    "setWebhook",
    { url: `${appUrl()}/api/telegram/bot/${hook}`, secret_token: ownBotSecret(hook), allowed_updates: UPDATES },
    token,
  );
  await db().setChannelToken(userId, "telegram_bot", encrypt(token));
  await db().setChannelToken(userId, "telegram_hook", hook);
  await db().setChannelToken(userId, "telegram_botname", me.username);
  return me.username;
}

export async function disconnectOwnBot(userId: string) {
  const enc = await db().getChannelToken(userId, "telegram_bot");
  if (enc) {
    try {
      await tg("deleteWebhook", {}, decrypt(enc));
    } catch {}
  }
  for (const c of ["telegram_bot", "telegram_hook", "telegram_botname"]) await db().deleteChannelToken(userId, c);
  const bc = await db().getChannelToken(userId, "telegram_bc");
  if (bc?.startsWith("own:")) await db().deleteChannelToken(userId, "telegram_bc");
}

export async function ownBotForHook(hook: string): Promise<{ userId: string; token: string } | null> {
  const userId = await db().findUserByChannelToken("telegram_hook", hook);
  if (!userId) return null;
  const enc = await db().getChannelToken(userId, "telegram_bot");
  return enc ? { userId, token: decrypt(enc) } : null;
}

// ---------- Update handling ----------

type TgUser = { id: number; first_name?: string; last_name?: string; username?: string };
type TgChat = { id: number; type: string; title?: string; first_name?: string; last_name?: string; username?: string };
type TgMessage = {
  message_id: number;
  date: number;
  chat: TgChat;
  from?: TgUser;
  text?: string;
  caption?: string;
  business_connection_id?: string;
  photo?: unknown;
  voice?: unknown;
  video?: unknown;
  video_note?: unknown;
  document?: { file_name?: string };
  sticker?: { emoji?: string };
  contact?: { phone_number?: string; first_name?: string };
  location?: unknown;
};
type TgBusinessConnection = { id: string; user: TgUser; user_chat_id: number; is_enabled: boolean };
export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  business_connection?: TgBusinessConnection;
  business_message?: TgMessage;
  edited_business_message?: TgMessage;
};

const fullName = (u?: { first_name?: string; last_name?: string }) => [u?.first_name, u?.last_name].filter(Boolean).join(" ") || null;

function messageBody(m: TgMessage): string {
  if (m.text) return m.text;
  const kind = m.photo
    ? "[photo]"
    : m.voice
      ? "[voice message]"
      : m.video || m.video_note
        ? "[video]"
        : m.document
          ? `[file${m.document.file_name ? ": " + m.document.file_name : ""}]`
          : m.sticker
            ? `[sticker ${m.sticker.emoji ?? ""}]`.replace(" ]", "]")
            : m.contact
              ? `[contact ${m.contact.first_name ?? ""} ${m.contact.phone_number ?? ""}]`
              : m.location
                ? "[location]"
                : "[message]";
  return m.caption ? `${kind} ${m.caption}` : kind;
}

async function reply(chatId: number, text: string, token?: string) {
  try {
    await tg("sendMessage", { chat_id: chatId, text }, token);
  } catch (e) {
    console.error("telegram reply failed", e);
  }
}

async function onPrivateMessage(m: TgMessage) {
  if (m.chat.type !== "private" || !m.from) return;
  const code = /^\/start\s+([A-Za-z0-9_-]{16,80})$/.exec(m.text?.trim() ?? "")?.[1];
  if (code && (await tryEnableAlerts(code, m.chat.id, "platform"))) {
    await reply(m.chat.id, ALERTS_ON);
    return;
  }
  if (!code) {
    await reply(m.chat.id, "Hi! I'm your business assistant bot. To connect, open Connections in the app and press Connect Telegram.");
    return;
  }
  const userId = await db().findUserByChannelToken("telegram_link", code);
  if (!userId) {
    await reply(m.chat.id, "This link has expired. Open Connections in the app and press Connect Telegram again.");
    return;
  }
  const other = await db().findUserByChannelToken("telegram", String(m.from.id));
  if (other && other !== userId) {
    await reply(m.chat.id, "This Telegram account is already linked to another account in the app.");
    return;
  }
  await db().setChannelToken(userId, "telegram", String(m.from.id));
  const bot = await botUsername();
  await reply(
    m.chat.id,
    `Linked! Last step: open Telegram Settings > Telegram Business > Chatbots, add @${bot ?? "this bot"} and choose which chats it can see. ` +
      `New messages from your clients will then appear in the app.`,
  );
}

async function onBusinessConnection(c: TgBusinessConnection) {
  const userId = await db().findUserByChannelToken("telegram", String(c.user.id));
  if (!userId) {
    await reply(c.user_chat_id, "Please link your account first: open Connections in the app and press Connect Telegram.");
    return;
  }
  await db().setChannelToken(userId, "telegram_bc", c.is_enabled ? c.id : `off:${c.id}`);
  if (c.is_enabled) await reply(c.user_chat_id, "Connected. I'll keep track of your business chats from now on.");
}

async function onBusinessMessage(m: TgMessage, knownUserId?: string) {
  if (!m.business_connection_id) return;
  const userId = knownUserId ?? (await db().findUserByChannelToken("telegram_bc", m.business_connection_id));
  if (!userId) return;
  const ownerTgId = await db().getChannelToken(userId, "telegram");
  const outgoing = Boolean(m.from && String(m.from.id) === ownerTgId);
  const client = m.chat; // in a business chat, the chat is the client
  const item = {
    user_id: userId,
    channel: "telegram",
    external_id: `${m.chat.id}:${m.message_id}`,
    sender_name: outgoing ? "You" : fullName(m.from) ?? fullName(client),
    sender_contact: client.username ? `@${client.username}` : null,
    subject: client.title ?? fullName(client) ?? (client.username ? `@${client.username}` : "Telegram chat"),
    body: messageBody(m).slice(0, 4000),
    data: { chat_id: m.chat.id, from_id: m.from?.id ?? null, outgoing },
    occurred_at: new Date(m.date * 1000).toISOString(),
  };
  const stored = await db().addInboxItem(item);
  if (stored && !outgoing && (await isFirstInConversation(userId, m.chat.id, item.external_id))) await alertNewItem(item);
}

const ALERTS_ON =
  "✅ Уведомления включены. Я буду присылать сюда каждую новую заявку и сообщение, а утром — сводку.\n\n" +
  "✅ Alerts are on. New leads and messages will come here, plus a morning summary.";

// ---------- Own bot auto-replies ----------

const DEFAULTS = {
  ru: {
    greeting: "Здравствуйте! 👋 Спасибо, что написали нам. Чем можем помочь? Напишите, что вам нужно, и оставьте, пожалуйста, имя и номер телефона.",
    thanks: "Спасибо! Мы передали вашу заявку менеджеру. Он скоро свяжется с вами.",
  },
  en: {
    greeting: "Hello! 👋 Thanks for writing to us. How can we help? Tell us what you need, and please leave your name and phone number.",
    thanks: "Thank you! We've passed your request to our manager. They will get in touch with you soon.",
  },
};

export async function botTexts(userId: string) {
  const [greeting, thanks, on, lang] = await Promise.all([
    db().getSetting(userId, "tg_greeting"),
    db().getSetting(userId, "tg_thanks"),
    db().getSetting(userId, "tg_autoreply"),
    db().getSetting(userId, "lang"),
  ]);
  const d = DEFAULTS[lang === "en" ? "en" : "ru"];
  return { greeting: greeting ?? d.greeting, thanks: thanks ?? d.thanks, enabled: on !== "off" };
}

/** Thanks a client once per conversation: only when they haven't written in the last 12 hours. */
async function isNewConversation(userId: string, chatId: number, messageId: number) {
  const since = new Date(Date.now() - 12 * 3600e3);
  const recent = await db().listInboxItems(userId, "telegram", since, new Date(Date.now() + 60e3), 500);
  return !recent.some((i) => {
    const d = i.data as { chat_id?: number; outgoing?: boolean; via?: string };
    return d.chat_id === chatId && d.via === "bot" && !d.outgoing && i.external_id !== `bot:${chatId}:${messageId}`;
  });
}

/** Updates for a user's own bot: the user is already known from the webhook URL. */
export async function handleOwnBotUpdate(userId: string, token: string, u: TgUpdate) {
  if (u.business_connection) {
    const c = u.business_connection;
    try {
      await db().setChannelToken(userId, "telegram", String(c.user.id));
    } catch {
      // this Telegram account is already linked to another app account; keep going with the connection id
    }
    await db().setChannelToken(userId, "telegram_bc", c.is_enabled ? `own:${c.id}` : `off:${c.id}`);
    if (c.is_enabled) await reply(c.user_chat_id, "Connected. I'll keep track of your business chats from now on.", token);
    return;
  }
  if (u.business_message) return onBusinessMessage(u.business_message, userId);
  const m = u.message;
  if (!m || m.chat.type !== "private" || !m.from) return;
  const texts = await botTexts(userId);
  const startCode = /^\/start\s+([A-Za-z0-9_-]{16,80})$/.exec(m.text?.trim() ?? "")?.[1];
  if (startCode && (await tryEnableAlerts(startCode, m.chat.id, "own", userId))) {
    await reply(m.chat.id, ALERTS_ON, token);
    return;
  }
  if (/^\/start\b/.test(m.text ?? "")) {
    // a client opening the bot: greet them and ask what they need
    if (texts.enabled) await reply(m.chat.id, texts.greeting, token);
    return;
  }
  const firstInConversation = texts.enabled && (await isNewConversation(userId, m.chat.id, m.message_id));
  const item = {
    user_id: userId,
    channel: "telegram",
    external_id: `bot:${m.chat.id}:${m.message_id}`,
    sender_name: fullName(m.from),
    sender_contact: m.from.username ? `@${m.from.username}` : null,
    subject: fullName(m.chat) ?? (m.chat.username ? `@${m.chat.username}` : "Telegram chat"),
    body: messageBody(m).slice(0, 4000),
    data: { chat_id: m.chat.id, from_id: m.from.id, outgoing: false, via: "bot" },
    occurred_at: new Date(m.date * 1000).toISOString(),
  };
  const stored = await db().addInboxItem(item);
  if (stored && firstInConversation) await reply(m.chat.id, texts.thanks, token);
  if (stored && (await isFirstInConversation(userId, m.chat.id, item.external_id))) await alertNewItem(item);
}

export async function handleTelegramUpdate(u: TgUpdate) {
  if (u.business_connection) return onBusinessConnection(u.business_connection);
  if (u.business_message) return onBusinessMessage(u.business_message);
  if (u.message) return onPrivateMessage(u.message);
}
