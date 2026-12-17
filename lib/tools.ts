import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { db, type Connection, type User } from "./db";
import { demoEmails, demoEvents } from "./demo-data";
import { googleGet } from "./google";
import { dayRange, formatInTz, isYmd, todayInTz } from "./time";

export const TOOLS: Anthropic.Tool[] = [
  {
    name: "count_emails",
    description:
      "Count emails the user received in Gmail between two dates (inclusive, in the user's time zone). " +
      "Returns the total, how many are unread, and how many are in the Primary tab (excluding promotions, social and updates). " +
      "Use for questions like 'how many emails did I get today?'.",
    input_schema: {
      type: "object",
      properties: {
        date_from: { type: "string", description: "First day, YYYY-MM-DD" },
        date_to: { type: "string", description: "Last day, YYYY-MM-DD. Omit for a single day." },
      },
      required: ["date_from"],
      additionalProperties: false,
    },
  },
  {
    name: "list_emails",
    description:
      "List recent emails the user received in Gmail between two dates, newest first, with sender, subject, time and a short snippet. " +
      "Use to tell the user who wrote, what is important, or to summarise the inbox.",
    input_schema: {
      type: "object",
      properties: {
        date_from: { type: "string", description: "First day, YYYY-MM-DD" },
        date_to: { type: "string", description: "Last day, YYYY-MM-DD. Omit for a single day." },
        unread_only: { type: "boolean", description: "Only unread emails" },
        primary_only: { type: "boolean", description: "Only the Primary tab (skip promotions and notifications)" },
        max_results: { type: "integer", description: "1 to 25, default 10" },
      },
      required: ["date_from"],
      additionalProperties: false,
    },
  },
  {
    name: "list_calendar_events",
    description:
      "List events on the user's primary Google Calendar between two dates (inclusive, user's time zone), in time order. " +
      "Each event says whether it looks like a call or meeting with other people (has a video link or other attendees). " +
      "Use for 'how many calls are booked today?', 'what's my schedule tomorrow?'.",
    input_schema: {
      type: "object",
      properties: {
        date_from: { type: "string", description: "First day, YYYY-MM-DD" },
        date_to: { type: "string", description: "Last day, YYYY-MM-DD. Omit for a single day." },
      },
      required: ["date_from"],
      additionalProperties: false,
    },
  },
  {
    name: "list_form_submissions",
    description:
      "Website form submissions (leads, contact requests, orders) between two dates (inclusive, user's time zone), newest first. " +
      "Returns the total count and the latest submissions with name, contact, form name, time and all fields. " +
      "Use for 'how many leads came from the website today?', 'who filled in the form?'.",
    input_schema: {
      type: "object",
      properties: {
        date_from: { type: "string", description: "First day, YYYY-MM-DD" },
        date_to: { type: "string", description: "Last day, YYYY-MM-DD. Omit for a single day." },
        max_results: { type: "integer", description: "1 to 25, default 10" },
      },
      required: ["date_from"],
      additionalProperties: false,
    },
  },
  {
    name: "list_chat_messages",
    description:
      "Messages in the user's business chats (Telegram) between two dates (inclusive, user's time zone), grouped by chat, newest chat first. " +
      "Each chat shows the client, the latest messages (yours marked from 'You') and whether it is waiting for your reply (the client wrote last). " +
      "Use for 'how many messages did I get on Telegram today?', 'who is waiting for an answer?', 'what did client X ask?'.",
    input_schema: {
      type: "object",
      properties: {
        channel: { type: "string", enum: ["telegram"], description: "Which messenger" },
        date_from: { type: "string", description: "First day, YYYY-MM-DD" },
        date_to: { type: "string", description: "Last day, YYYY-MM-DD. Omit for a single day." },
        waiting_only: { type: "boolean", description: "Only chats waiting for the user's reply" },
        max_chats: { type: "integer", description: "1 to 25, default 10" },
      },
      required: ["channel", "date_from"],
      additionalProperties: false,
    },
  },
];

type Input = Record<string, unknown>;
type Ctx = { user: User; google: Connection | null };

const NOT_CONNECTED =
  "Google is not connected. Tell the user to open Connections in the sidebar and connect Google (Gmail and Calendar).";

function range(input: Input, tz: string) {
  const from = isYmd(input.date_from) ? input.date_from : todayInTz(tz);
  const to = isYmd(input.date_to) ? input.date_to : undefined;
  return dayRange(from, to, tz);
}

const gmailQuery = (start: Date, end: Date, extra = "") =>
  `after:${Math.floor(start.getTime() / 1000)} before:${Math.floor(end.getTime() / 1000)} -in:sent -in:drafts -in:chats ${extra}`.trim();

async function gmailCount(conn: Connection, q: string): Promise<number> {
  let total = 0;
  let pageToken: string | undefined;
  for (let i = 0; i < 6; i++) {
    const p = new URLSearchParams({ q, maxResults: "500" });
    if (pageToken) p.set("pageToken", pageToken);
    const r = await googleGet<{ messages?: { id: string }[]; nextPageToken?: string }>(
      conn,
      `https://gmail.googleapis.com/gmail/v1/users/me/messages?${p}`,
    );
    total += r.messages?.length ?? 0;
    pageToken = r.nextPageToken;
    if (!pageToken) break;
  }
  return total;
}

async function countEmails(input: Input, { user, google }: Ctx) {
  const tz = user.timezone;
  const { start, end } = range(input, tz);
  if (google!.demo) {
    const now = new Date();
    const list = demoEmails(tz).filter((e) => e.at >= start && e.at < end && e.at <= now);
    return { total: list.length, unread: list.filter((e) => e.unread).length, primary: list.filter((e) => e.primary).length, demo_data: true };
  }
  const [total, unread, primary] = await Promise.all([
    gmailCount(google!, gmailQuery(start, end)),
    gmailCount(google!, gmailQuery(start, end, "is:unread")),
    gmailCount(google!, gmailQuery(start, end, "category:primary")),
  ]);
  return { total, unread, primary };
}

async function listEmails(input: Input, { user, google }: Ctx) {
  const tz = user.timezone;
  const { start, end } = range(input, tz);
  const max = Math.min(25, Math.max(1, Number(input.max_results) || 10));
  if (google!.demo) {
    const now = new Date();
    const list = demoEmails(tz)
      .filter((e) => e.at >= start && e.at < end && e.at <= now)
      .filter((e) => (input.unread_only ? e.unread : true) && (input.primary_only ? e.primary : true))
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, max)
      .map((e) => ({ from: e.from, subject: e.subject, time: formatInTz(e.at, tz), unread: e.unread, snippet: e.snippet }));
    return { emails: list, demo_data: true };
  }
  const extra = [input.unread_only ? "is:unread" : "", input.primary_only ? "category:primary" : ""].join(" ");
  const p = new URLSearchParams({ q: gmailQuery(start, end, extra), maxResults: String(max) });
  const r = await googleGet<{ messages?: { id: string }[] }>(google!, `https://gmail.googleapis.com/gmail/v1/users/me/messages?${p}`);
  const emails = await Promise.all(
    (r.messages ?? []).map(async ({ id }) => {
      const m = await googleGet<{
        snippet: string;
        internalDate: string;
        labelIds?: string[];
        payload: { headers: { name: string; value: string }[] };
      }>(
        google!,
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`,
      );
      const h = (n: string) => m.payload.headers.find((x) => x.name.toLowerCase() === n.toLowerCase())?.value ?? "";
      return {
        from: h("From"),
        subject: h("Subject"),
        time: formatInTz(new Date(Number(m.internalDate)), tz),
        unread: m.labelIds?.includes("UNREAD") ?? false,
        snippet: m.snippet.slice(0, 200),
      };
    }),
  );
  return { emails };
}

async function listEvents(input: Input, { user, google }: Ctx) {
  const tz = user.timezone;
  const { start, end } = range(input, tz);
  if (google!.demo) {
    const events = demoEvents(tz)
      .filter((e) => e.start >= start && e.start < end)
      .map((e) => ({
        title: e.title,
        start: formatInTz(e.start, tz),
        end: formatInTz(e.end, tz),
        attendees: e.attendees,
        video_link: e.link,
        looks_like_call: Boolean(e.link) || e.attendees > 1,
      }));
    return { events, demo_data: true };
  }
  const p = new URLSearchParams({
    timeMin: start.toISOString(),
    timeMax: end.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "100",
  });
  type Ev = {
    summary?: string;
    status?: string;
    start: { dateTime?: string; date?: string };
    end: { dateTime?: string; date?: string };
    attendees?: { self?: boolean; responseStatus?: string }[];
    hangoutLink?: string;
    location?: string;
    conferenceData?: { entryPoints?: { uri?: string; entryPointType?: string }[] };
  };
  const r = await googleGet<{ items?: Ev[] }>(
    google!,
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${p}`,
  );
  const events = (r.items ?? [])
    .filter((e) => e.status !== "cancelled")
    .map((e) => {
      const link =
        e.hangoutLink ??
        e.conferenceData?.entryPoints?.find((x) => x.entryPointType === "video")?.uri ??
        (e.location && /zoom\.us|meet\.google|teams\.microsoft/.test(e.location) ? e.location : null);
      const others = (e.attendees ?? []).filter((a) => !a.self).length;
      const allDay = !e.start.dateTime;
      return {
        title: e.summary ?? "(no title)",
        start: allDay ? `${e.start.date} (all day)` : formatInTz(new Date(e.start.dateTime!), tz),
        end: allDay ? e.end.date : formatInTz(new Date(e.end.dateTime!), tz),
        attendees: others,
        video_link: link,
        looks_like_call: !allDay && (Boolean(link) || others > 0),
      };
    });
  return { events };
}

async function listForms(input: Input, { user }: Ctx) {
  const tz = user.timezone;
  const { start, end } = range(input, tz);
  const max = Math.min(25, Math.max(1, Number(input.max_results) || 10));
  if (!(await db().getChannelToken(user.id, "form"))) {
    throw new Error("Website forms are not connected. Tell the user to open Connections and set up Website forms.");
  }
  const [total, items] = await Promise.all([
    db().countInboxItems(user.id, "form", start, end),
    db().listInboxItems(user.id, "form", start, end, max),
  ]);
  return {
    total,
    submissions: items.map((i) => ({
      form: i.subject,
      name: i.sender_name,
      contact: i.sender_contact,
      time: formatInTz(new Date(i.occurred_at), tz),
      fields: (i.data as { fields?: unknown }).fields ?? i.body,
    })),
  };
}

const CHANNEL_NAMES: Record<string, string> = { telegram: "Telegram" };

async function listChats(input: Input, { user }: Ctx) {
  const tz = user.timezone;
  const channel = String(input.channel ?? "telegram");
  if (!CHANNEL_NAMES[channel]) throw new Error(`Unknown channel ${channel}`);
  const { start, end } = range(input, tz);
  const max = Math.min(25, Math.max(1, Number(input.max_chats) || 10));
  if (channel === "telegram") {
    const { telegramConnected } = await import("./telegram");
    if (!(await telegramConnected(user.id))) {
      throw new Error("Telegram is not connected. Tell the user to open Connections and connect Telegram.");
    }
  }
  const items = await db().listInboxItems(user.id, channel, start, end, 500);
  type Chat = { chat: string; contact: string | null; incoming: number; last: string; waiting_for_reply: boolean; messages: { from: string; time: string; text: string }[] };
  const chats = new Map<string, Chat>();
  for (const i of items) {
    // items are newest first
    const d = i.data as { chat_id?: number; outgoing?: boolean };
    const key = String(d.chat_id ?? i.subject);
    let c = chats.get(key);
    if (!c) {
      c = { chat: i.subject ?? "Chat", contact: i.sender_contact, incoming: 0, last: formatInTz(new Date(i.occurred_at), tz), waiting_for_reply: !d.outgoing, messages: [] };
      chats.set(key, c);
    }
    if (!d.outgoing) c.incoming++;
    if (c.messages.length < 6) c.messages.unshift({ from: d.outgoing ? "You" : (i.sender_name ?? "Client"), time: formatInTz(new Date(i.occurred_at), tz), text: i.body.slice(0, 500) });
  }
  const all = [...chats.values()];
  const list = all.filter((c) => (input.waiting_only ? c.waiting_for_reply : true)).slice(0, max);
  return {
    channel: CHANNEL_NAMES[channel],
    incoming_messages: all.reduce((s, c) => s + c.incoming, 0),
    chats_total: all.length,
    chats_waiting_for_reply: all.filter((c) => c.waiting_for_reply).length,
    chats: list,
  };
}

const HANDLERS: Record<string, (input: Input, ctx: Ctx) => Promise<unknown>> = {
  count_emails: countEmails,
  list_emails: listEmails,
  list_calendar_events: listEvents,
  list_form_submissions: listForms,
  list_chat_messages: listChats,
};

const NEEDS_GOOGLE = new Set(["count_emails", "list_emails", "list_calendar_events"]);

export async function runTool(name: string, input: Input, user: User): Promise<{ content: string; isError: boolean }> {
  const handler = HANDLERS[name];
  if (!handler) return { content: `Unknown tool ${name}`, isError: true };
  const google = NEEDS_GOOGLE.has(name) ? await db().getConnection(user.id, "google") : null;
  if (NEEDS_GOOGLE.has(name) && !google) return { content: NOT_CONNECTED, isError: true };
  try {
    return { content: JSON.stringify(await handler(input, { user, google })), isError: false };
  } catch (e) {
    return { content: e instanceof Error ? e.message : String(e), isError: true };
  }
}
