import "server-only";
import { randomBytes } from "node:crypto";
import { decrypt } from "./crypto";
import { db, type InboxItem, type NewInboxItem } from "./db";
import { formatInTz, startOfDayInTz, todayInTz } from "./time";
import { tg } from "./telegram";

/**
 * Telegram alerts for the business owner: a ping for every new lead, and a morning summary.
 * The owner turns them on by sending /start <code> to their own bot (or the platform bot).
 *
 * channel_tokens: telegram_alert_code  one-time code in that /start link
 * user_settings:  tg_alert_chat        owner's Telegram chat id
 *                 tg_alert_via         "own" (their bot) or "platform" (TELEGRAM_BOT_TOKEN)
 *                 tg_summary           "off" to skip the morning summary
 */

export async function alertCode(userId: string, fresh = false): Promise<string> {
  const existing = fresh ? null : await db().getChannelToken(userId, "telegram_alert_code");
  if (existing) return existing;
  const code = "a" + randomBytes(15).toString("base64url");
  await db().setChannelToken(userId, "telegram_alert_code", code);
  return code;
}

/** Called from the bot webhooks on "/start <code>". Returns true when the code was an alert code. */
export async function tryEnableAlerts(code: string, chatId: number, via: "own" | "platform", expectedUserId?: string) {
  const userId = await db().findUserByChannelToken("telegram_alert_code", code);
  if (!userId || (expectedUserId && userId !== expectedUserId)) return false;
  await db().setSetting(userId, "tg_alert_chat", String(chatId));
  await db().setSetting(userId, "tg_alert_via", via);
  return true;
}

export async function alertStatus(userId: string) {
  const [chat, via, summary] = await Promise.all([
    db().getSetting(userId, "tg_alert_chat"),
    db().getSetting(userId, "tg_alert_via"),
    db().getSetting(userId, "tg_summary"),
  ]);
  return { on: Boolean(chat), via: (via as "own" | "platform" | null) ?? null, summary: summary !== "off" };
}

export async function disableAlerts(userId: string) {
  await db().deleteSetting(userId, "tg_alert_chat");
  await db().deleteSetting(userId, "tg_alert_via");
}

/** Sends a message to the owner's Telegram. Never throws. */
export async function notifyOwner(userId: string, text: string): Promise<boolean> {
  try {
    const [chat, via] = await Promise.all([db().getSetting(userId, "tg_alert_chat"), db().getSetting(userId, "tg_alert_via")]);
    if (!chat) return false;
    let token = process.env.TELEGRAM_BOT_TOKEN;
    if (via === "own") {
      const enc = await db().getChannelToken(userId, "telegram_bot");
      if (!enc) return false;
      token = decrypt(enc);
    }
    if (!token) return false;
    await tg("sendMessage", { chat_id: Number(chat), text: text.slice(0, 4000), disable_web_page_preview: true }, token);
    return true;
  } catch (e) {
    console.error("notifyOwner failed", e);
    return false;
  }
}

const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Ping the owner about a new incoming lead or message. */
export async function alertNewItem(item: NewInboxItem) {
  if ((item.data as { outgoing?: boolean }).outgoing) return;
  const app = (process.env.APP_URL ?? "").replace(/\/$/, "");
  let text: string;
  if (item.channel === "form") {
    const d = item.data as { email?: string | null; phone?: string | null };
    const lines = [
      `🔔 Новая заявка с сайта${item.subject ? ` · ${item.subject}` : ""}`,
      `👤 ${item.sender_name ?? "Без имени"}`,
      d.phone ? `📞 ${d.phone}` : null,
      d.email ? `✉️ ${d.email}` : null,
      "",
      cut(item.body, 700),
    ];
    text = lines.filter((l) => l !== null).join("\n");
    if (app) text += `\n\n${app}/app/dashboards/form`;
  } else if (item.channel === "telegram") {
    text = `💬 Новое сообщение в Telegram\n👤 ${item.subject ?? item.sender_name ?? "Клиент"}${item.sender_contact ? ` (${item.sender_contact})` : ""}\n\n${cut(item.body, 700)}`;
    if (app) text += `\n\n${app}/app/dashboards/telegram`;
  } else return;
  await notifyOwner(item.user_id, text);
}

/** True when this chat had no other incoming message in the last 12 hours (so we alert once per conversation). */
export async function isFirstInConversation(userId: string, chatId: number, externalId: string) {
  const since = new Date(Date.now() - 12 * 3600e3);
  const recent = await db().listInboxItems(userId, "telegram", since, new Date(Date.now() + 60e3), 500);
  return !recent.some((i) => {
    const d = i.data as { chat_id?: number; outgoing?: boolean };
    return d.chat_id === chatId && !d.outgoing && i.external_id !== externalId;
  });
}

// ---------- Morning summary ----------

function waitingChats(items: InboxItem[]) {
  const latest = new Map<string, InboxItem>();
  for (const i of items) {
    const key = String((i.data as { chat_id?: number }).chat_id ?? i.subject);
    if (!latest.has(key)) latest.set(key, i); // items are newest first
  }
  return [...latest.values()].filter((i) => !(i.data as { outgoing?: boolean }).outgoing);
}

export async function morningSummary(userId: string, tz: string): Promise<string> {
  const today = todayInTz(tz);
  const y = new Date(startOfDayInTz(today, tz).getTime() - 12 * 3600e3);
  const yesterday = todayInTz(tz, y);
  const yStart = startOfDayInTz(yesterday, tz);
  const tStart = startOfDayInTz(today, tz);
  const weekAgo = new Date(Date.now() - 7 * 864e5);
  const [forms, tgY, tgWeek] = await Promise.all([
    db().listInboxItems(userId, "form", yStart, tStart, 100),
    db().listInboxItems(userId, "telegram", yStart, tStart, 500),
    db().listInboxItems(userId, "telegram", weekAgo, new Date(), 1000),
  ]);
  const tgIn = tgY.filter((i) => !(i.data as { outgoing?: boolean }).outgoing);
  const waiting = waitingChats(tgWeek);
  const lines = [`☀️ Доброе утро! Итоги за вчера:`, ``, `🌐 Заявки с сайта: ${forms.length}`, `💬 Сообщения в Telegram: ${tgIn.length}`];
  if (forms.length) {
    lines.push("", "Заявки:");
    for (const f of forms.slice(0, 5)) lines.push(`• ${f.sender_name ?? "Без имени"}${f.sender_contact ? ` — ${f.sender_contact}` : ""}`);
  }
  lines.push("", waiting.length ? `⏳ Ждут вашего ответа: ${waiting.length}` : "✅ Все клиенты получили ответ.");
  for (const w of waiting.slice(0, 5)) lines.push(`• ${w.subject ?? "Клиент"}: ${cut(w.body, 60)} (${formatInTz(new Date(w.occurred_at), tz, "ru-RU")})`);
  return lines.join("\n");
}

export async function sendMorningSummaries() {
  const subs = await db().listSettingsByKey("tg_alert_chat");
  let sent = 0;
  for (const s of subs) {
    if ((await db().getSetting(s.user_id, "tg_summary")) === "off") continue;
    const user = await db().getUserById(s.user_id);
    if (!user) continue;
    if (await notifyOwner(user.id, await morningSummary(user.id, user.timezone))) sent++;
  }
  return { subscribers: subs.length, sent };
}
