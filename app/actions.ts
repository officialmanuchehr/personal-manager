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

const emailOk = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

export async function signup(_: FormState, form: FormData): Promise<FormState> {
  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const tzRaw = String(form.get("timezone") ?? "UTC");
  if (!name) return { error: "Please enter your name.", email, name };
  if (!emailOk(email)) return { error: "Please enter a valid email.", email, name };
  if (password.length < 8) return { error: "Password must be at least 8 characters.", email, name };
  if (await db().getUserByEmail(email)) return { error: "An account with this email already exists. Log in instead.", email, name };
  const user = await db().createUser({
    name,
    email,
    password_hash: await bcrypt.hash(password, 10),
    timezone: isValidTz(tzRaw) ? tzRaw : "UTC",
  });
  await startSession(user.id);
  redirect("/plans");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = await db().getUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return { error: "Wrong email or password.", email };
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
