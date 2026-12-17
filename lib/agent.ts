import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { Message, User } from "./db";
import { formatInTz, todayInTz } from "./time";
import { runTool, TOOLS } from "./tools";

export const aiConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

const MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
const MAX_STEPS = 8;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

function systemPrompt(user: User): string {
  const now = new Date();
  return [
    `You are the personal business manager of ${user.name}, a business owner. You talk with them in a chat app, by text or voice.`,
    `You can read their connected Gmail, Google Calendar, website form submissions (leads) and Telegram business chats with the tools. Use the tools whenever the question is about their emails, schedule, calls, meetings, leads or client messages; never guess numbers.`,
    `A "call" or "booked call" means a calendar event that looks like a call (looks_like_call true). Mention personal events only if asked.`,
    `Their time zone is ${user.timezone}. Right now it is ${formatInTz(now, user.timezone)} (today is ${todayInTz(user.timezone, now)}). Resolve "today", "tomorrow", "this week" in that time zone.`,
    `Answer first, in one or two short sentences, then add the few details that matter (names, times). Keep replies short and easy to read aloud: no tables, at most a short list.`,
    `Reply in the language the user writes in.`,
    `If a tool result has demo_data true, the account is a demo; answer normally, and mention once at the end that this is sample data.`,
    `You can only read data for now. If asked to send, reply, book or change something, say that this will come soon.`,
  ].join("\n");
}

/** Run one assistant turn. `history` ends with the new user message. */
export async function respond(user: User, history: Pick<Message, "role" | "content">[]): Promise<string> {
  if (!aiConfigured()) return demoRespond(user, history[history.length - 1].content);

  const messages: Anthropic.Beta.BetaMessageParam[] = history.map((m) => ({ role: m.role, content: m.content }));

  for (let step = 0; step < MAX_STEPS; step++) {
    const response = await anthropic().beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "low" },
      system: systemPrompt(user),
      tools: TOOLS as Anthropic.Beta.BetaTool[],
      messages,
    });

    if (response.stop_reason === "refusal") {
      return "Sorry, I can't help with that request.";
    }

    const text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("")
      .trim();

    if (response.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    if (response.stop_reason !== "tool_use") {
      return text || "Done.";
    }

    messages.push({ role: "assistant", content: response.content });
    const calls = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
    const results = await Promise.all(
      calls.map(async (c): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
        const r = await runTool(c.name, (c.input ?? {}) as Record<string, unknown>, user);
        return { type: "tool_result", tool_use_id: c.id, content: r.content, is_error: r.isError || undefined };
      }),
    );
    messages.push({ role: "user", content: results });
  }
  return "That took too many steps. Could you ask in a simpler way?";
}

// ---------- Demo mode (no Claude API key): simple keyword answers using the same tools ----------

async function demoRespond(user: User, text: string): Promise<string> {
  const t = text.toLowerCase();
  const today = todayInTz(user.timezone);
  const prefix = "(Demo mode: add ANTHROPIC_API_KEY for real AI answers.)\n\n";

  if (/(e-?mail|mail|inbox|почт|письм|имейл)/.test(t)) {
    const r = await runTool("count_emails", { date_from: today }, user);
    if (r.isError) return prefix + r.content;
    const d = JSON.parse(r.content) as { total: number; unread: number; primary: number };
    const list = await runTool("list_emails", { date_from: today, primary_only: true, max_results: 3 }, user);
    const top = (JSON.parse(list.content) as { emails: { from: string; subject: string }[] }).emails
      .map((e) => `• ${e.from.replace(/\s*<.*>/, "")}: ${e.subject}`)
      .join("\n");
    return `${prefix}You got ${d.total} emails today, ${d.unread} still unread. ${d.primary} are in Primary. Latest important ones:\n${top}`;
  }
  if (/(telegram|телеграм|messag|сообщ|чат|chat|waiting|ждут)/.test(t)) {
    const r = await runTool("list_chat_messages", { channel: "telegram", date_from: today, max_chats: 3 }, user);
    if (r.isError) return prefix + r.content;
    const d = JSON.parse(r.content) as { incoming_messages: number; chats_total: number; chats_waiting_for_reply: number; chats: { chat: string; waiting_for_reply: boolean; messages: { text: string }[] }[] };
    const lines = d.chats.map((c) => `• ${c.chat}${c.waiting_for_reply ? " (waiting for you)" : ""}: ${c.messages.at(-1)?.text ?? ""}`).join("\n");
    return `${prefix}${d.incoming_messages} Telegram messages today in ${d.chats_total} chats, ${d.chats_waiting_for_reply} waiting for your reply.${lines ? "\n" + lines : ""}`;
  }
  if (/(form|lead|website|site|заявк|лид|сайт|форм)/.test(t)) {
    const r = await runTool("list_form_submissions", { date_from: today, max_results: 3 }, user);
    if (r.isError) return prefix + r.content;
    const d = JSON.parse(r.content) as { total: number; submissions: { name: string | null; contact: string | null; form: string }[] };
    const lines = d.submissions.map((s) => `• ${s.name ?? "Someone"}${s.contact ? ` (${s.contact})` : ""}: ${s.form}`).join("\n");
    return `${prefix}${d.total} website form submissions today.${lines ? "\n" + lines : ""}`;
  }
  if (/(call|meeting|calendar|schedule|book|звон|встреч|календар|созвон)/.test(t)) {
    const r = await runTool("list_calendar_events", { date_from: today }, user);
    if (r.isError) return prefix + r.content;
    const d = JSON.parse(r.content) as { events: { title: string; start: string; looks_like_call: boolean }[] };
    const calls = d.events.filter((e) => e.looks_like_call);
    const lines = calls.map((e) => `• ${e.start.split(", ").pop()}: ${e.title}`).join("\n");
    return `${prefix}You have ${calls.length} calls booked today:\n${lines}`;
  }
  return `${prefix}Try asking "How many emails did I get today?" or "How many calls are booked today?"`;
}
