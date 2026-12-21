"use server";

import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { currentUser, endSession, requireUser, startSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { getPlan } from "@/lib/plans";
import { isValidTz } from "@/lib/time";

export type FormState = { error?: string; email?: string; name?: string } | undefined;

async function T() {
  const { translator } = await import("@/lib/i18n");
  return translator();
}

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const tzRaw = String(form.get("timezone") ?? "UTC");
  const t = await T();
  if (!name) return { error: t("Введите имя.", "Please enter your name."), email, name };
  if (!emailOk(email)) return { error: t("Введите правильный email.", "Please enter a valid email."), email, name };
  if (password.length < 8) return { error: t("Пароль должен быть не короче 8 символов.", "Password must be at least 8 characters."), email, name };
  if (await db().getUserByEmail(email))
    return { error: t("Аккаунт с этим email уже есть. Войдите.", "An account with this email already exists. Log in instead."), email, name };
  const user = await db().createUser({
    name,
    email,
    password_hash: await bcrypt.hash(password, 10),
    timezone: isValidTz(tzRaw) ? tzRaw : "UTC",
  });
  await db().setSetting(user.id, "lang", t.lang);
  await startSession(user.id);
  redirect("/plans");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = await db().getUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return { error: (await T())("Неверный email или пароль.", "Wrong email or password."), email };
  }
  await startSession(user.id);
  redirect(user.plan ? "/app" : "/plans");
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function choosePlan(form: FormData) {
  const user = await requireUser();
  const plan = getPlan(String(form.get("plan")));
  if (!plan) redirect("/plans");
  // Billing is not connected yet: choosing a plan activates it right away.
  await db().setPlan(user.id, plan.id);
  redirect("/app");
}

export async function disconnect(form: FormData) {
  const user = await requireUser();
  await db().deleteConnection(user.id, String(form.get("provider")));
  revalidatePath("/app/connections");
}

export async function connectDemo() {
  const user = await requireUser();
  await db().upsertConnection({
    user_id: user.id,
    provider: "google",
    account_email: user.email,
    access_token_enc: null,
    refresh_token_enc: null,
    expires_at: null,
    scopes: null,
    demo: true,
  });
  revalidatePath("/app", "layout");
}

export async function deleteConversation(form: FormData) {
  const user = await currentUser();
  if (!user) redirect("/login");
  await db().deleteConversation(user.id, String(form.get("id")));
  revalidatePath("/app", "layout");
  redirect("/app");
}

/** Create (or replace) the secret URL the user's website posts its forms to. */
export async function setupForms() {
  const user = await requireUser();
  await db().setChannelToken(user.id, "form", randomBytes(24).toString("base64url"));
  revalidatePath("/app", "layout");
}

export async function setupTelegram() {
  const user = await requireUser();
  await db().setChannelToken(user.id, "telegram_link", randomBytes(18).toString("base64url"));
  const { ensureTelegramWebhook } = await import("@/lib/telegram");
  await ensureTelegramWebhook();
  revalidatePath("/app", "layout");
}

/** Admin only: point the Telegram bot's webhook at this app. */
export async function connectTelegramWebhook() {
  const { requireAdmin } = await import("@/lib/admin");
  await requireAdmin();
  const { registerTelegramWebhook } = await import("@/lib/telegram");
  let result = "ok";
  try {
    await registerTelegramWebhook();
  } catch (e) {
    result = e instanceof Error ? e.message.slice(0, 200) : "failed";
  }
  redirect(`/admin?telegram=${encodeURIComponent(result)}`);
}

/** Connect the user's own Telegram bot from the token BotFather gave them. */
export async function saveTelegramBot(form: FormData) {
  const user = await requireUser();
  const token = String(form.get("token") ?? "").trim();
  const { TOKEN_RE, connectOwnBot } = await import("@/lib/telegram");
  if (!TOKEN_RE.test(token)) redirect("/app/connections?error=tg_token_format#telegram");
  const hook = (await db().getChannelToken(user.id, "telegram_hook")) ?? randomBytes(18).toString("base64url");
  let ok = true;
  try {
    await connectOwnBot(user.id, token, hook);
  } catch (e) {
    console.error("connect own bot failed", e);
    ok = false;
  }
  revalidatePath("/app", "layout");
  redirect(ok ? "/app/connections?connected=telegram#telegram" : "/app/connections?error=tg_token_rejected#telegram");
}

export async function removeTelegramBot() {
  const user = await requireUser();
  const { disconnectOwnBot } = await import("@/lib/telegram");
  await disconnectOwnBot(user.id);
  revalidatePath("/app", "layout");
}

export async function saveBotTexts(form: FormData) {
  const user = await requireUser();
  const clean = (k: string) => String(form.get(k) ?? "").trim().slice(0, 1000);
  const greeting = clean("greeting");
  const thanks = clean("thanks");
  if (greeting) await db().setSetting(user.id, "tg_greeting", greeting);
  if (thanks) await db().setSetting(user.id, "tg_thanks", thanks);
  await db().setSetting(user.id, "tg_autoreply", form.get("enabled") ? "on" : "off");
  revalidatePath("/app/connections");
  redirect("/app/connections?saved=bot#telegram");
}

// ---------- Telegram alerts ----------

export async function alertsTest() {
  const user = await requireUser();
  const { notifyOwner } = await import("@/lib/alerts");
  const ok = await notifyOwner(user.id, "🔔 Тестовое уведомление. Всё работает!\n🔔 Test alert. It works!");
  redirect(`/app/connections?alerts=${ok ? "test_ok" : "test_failed"}#alerts`);
}

export async function alertsOff() {
  const user = await requireUser();
  const { disableAlerts, alertCode } = await import("@/lib/alerts");
  await disableAlerts(user.id);
  await alertCode(user.id, true);
  revalidatePath("/app/connections");
}

export async function alertsSummary(form: FormData) {
  const user = await requireUser();
  await db().setSetting(user.id, "tg_summary", form.get("summary") ? "on" : "off");
  redirect("/app/connections?alerts=saved#alerts");
}

// ---------- Password reset ----------

async function makeResetLink(userId: string) {
  const { createHash } = await import("node:crypto");
  const { appUrl } = await import("@/lib/google");
  const token = randomBytes(32).toString("base64url");
  await db().createPasswordReset(userId, createHash("sha256").update(token).digest("hex"), new Date(Date.now() + 48 * 3600e3));
  return `${appUrl()}/reset/${token}`;
}

/** Admin: create a one-time reset link to send to a user by hand. */
export async function adminResetLink(form: FormData) {
  const { requireAdmin } = await import("@/lib/admin");
  await requireAdmin();
  const userId = String(form.get("userId") ?? "");
  if (!(await db().getUserById(userId))) redirect("/admin");
  const link = await makeResetLink(userId);
  redirect(`/admin?reset_for=${encodeURIComponent(userId)}&reset_link=${encodeURIComponent(link)}#users`);
}

export type ResetState = { error?: string; sent?: boolean } | undefined;

/** Forgot password: sends the link to the user's Telegram if they turned alerts on. Same answer either way. */
export async function forgotPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!emailOk(email)) return { error: (await T())("Введите email, с которым вы регистрировались.", "Enter the email you signed up with.") };
  const user = await db().getUserByEmail(email);
  if (user) {
    const { notifyOwner } = await import("@/lib/alerts");
    const link = await makeResetLink(user.id);
    await notifyOwner(user.id, `🔑 Ссылка для смены пароля (действует 48 часов):\n${link}\n\nPassword reset link (valid 48 hours). If you didn't ask for it, ignore this message.`);
  }
  return { sent: true };
}

export async function resetPassword(_: ResetState, form: FormData): Promise<ResetState> {
  const { createHash } = await import("node:crypto");
  const token = String(form.get("token") ?? "");
  const password = String(form.get("password") ?? "");
  const t = await T();
  if (password.length < 8) return { error: t("Пароль должен быть не короче 8 символов.", "Password must be at least 8 characters.") };
  const userId = await db().usePasswordReset(createHash("sha256").update(token).digest("hex"));
  if (!userId) return { error: t("Ссылка устарела или уже использована. Запросите новую.", "This link has expired or was already used. Ask for a new one.") };
  await db().setPassword(userId, await bcrypt.hash(password, 10));
  await startSession(userId);
  redirect("/app");
}

// ---------- Feedback ----------

export async function sendFeedback(_: { ok?: boolean; error?: string } | undefined, form: FormData) {
  const user = await requireUser();
  const message = String(form.get("message") ?? "").trim().slice(0, 4000);
  const page = String(form.get("page") ?? "").slice(0, 200) || null;
  if (message.length < 3) return { error: (await T())("Напишите хотя бы пару слов.", "Write a few words first.") };
  await db().addFeedback({ user_id: user.id, message, page });
  const { notifyOwner } = await import("@/lib/alerts");
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  for (const email of admins) {
    const admin = await db().getUserByEmail(email);
    if (admin) await notifyOwner(admin.id, `📝 Отзыв от ${user.name} (${user.email})${page ? ` · ${page}` : ""}:\n\n${message}`);
  }
  return { ok: true };
}

export async function setLang(lang: "ru" | "en") {
  const { cookies } = await import("next/headers");
  const value = lang === "en" ? "en" : "ru";
  (await cookies()).set("lang", value, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  const user = await currentUser();
  if (user) await db().setSetting(user.id, "lang", value);
}
