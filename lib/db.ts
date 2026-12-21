import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import postgres from "postgres";

export type User = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  plan: string | null;
  timezone: string;
  created_at: string;
};

export type Connection = {
  id: string;
  user_id: string;
  provider: string;
  account_email: string | null;
  access_token_enc: string | null;
  refresh_token_enc: string | null;
  expires_at: number | null;
  scopes: string | null;
  demo: boolean;
  created_at: string;
};

export type Conversation = {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
};

export type Message = {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

export type InboxItem = {
  id: string;
  user_id: string;
  channel: string;
  external_id: string | null;
  sender_name: string | null;
  sender_contact: string | null;
  subject: string | null;
  body: string;
  data: Record<string, unknown>;
  occurred_at: string;
  created_at: string;
};

export type NewInboxItem = Omit<InboxItem, "id" | "created_at" | "occurred_at"> & { occurred_at?: string };

export type Feedback = { id: string; user_id: string | null; user_name: string | null; user_email: string | null; message: string; page: string | null; created_at: string };

export interface Store {
  createUser(u: { email: string; name: string; password_hash: string; timezone: string }): Promise<User>;
  getUserByEmail(email: string): Promise<User | null>;
  getUserById(id: string): Promise<User | null>;
  setPlan(userId: string, plan: string): Promise<void>;

  listConnections(userId: string): Promise<Connection[]>;
  getConnection(userId: string, provider: string): Promise<Connection | null>;
  upsertConnection(c: Omit<Connection, "id" | "created_at">): Promise<void>;
  updateTokens(id: string, access_token_enc: string, expires_at: number): Promise<void>;
  deleteConnection(userId: string, provider: string): Promise<void>;

  createConversation(userId: string, title: string): Promise<Conversation>;
  getConversation(userId: string, id: string): Promise<Conversation | null>;
  listConversations(userId: string, limit: number): Promise<Conversation[]>;
  touchConversation(id: string): Promise<void>;
  deleteConversation(userId: string, id: string): Promise<void>;

  addMessage(m: Omit<Message, "id" | "created_at">): Promise<Message>;
  listMessages(conversationId: string, limit: number): Promise<Message[]>;
  countUserMessagesSince(userId: string, since: Date): Promise<number>;

  getChannelToken(userId: string, channel: string): Promise<string | null>;
  setChannelToken(userId: string, channel: string, token: string): Promise<void>;
  findUserByChannelToken(channel: string, token: string): Promise<string | null>;
  deleteChannelToken(userId: string, channel: string): Promise<void>;
  getSetting(userId: string, key: string): Promise<string | null>;
  setSetting(userId: string, key: string, value: string): Promise<void>;
  listSettingsByKey(key: string): Promise<{ user_id: string; value: string }[]>;
  deleteSetting(userId: string, key: string): Promise<void>;
  setPassword(userId: string, passwordHash: string): Promise<void>;
  createPasswordReset(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  /** Marks the reset used and returns its user, or null if unknown, used or expired. */
  usePasswordReset(tokenHash: string): Promise<string | null>;
  addFeedback(f: { user_id: string; message: string; page: string | null }): Promise<void>;
  listFeedback(limit: number): Promise<Feedback[]>;
  /** Returns false when an item with the same external_id already exists. */
  addInboxItem(item: NewInboxItem): Promise<boolean>;
  listInboxItems(userId: string, channel: string, from: Date, to: Date, limit: number): Promise<InboxItem[]>;
  countInboxItems(userId: string, channel: string, from: Date, to: Date): Promise<number>;
}

const now = () => new Date().toISOString();

// ---------- Postgres (Supabase) ----------

/**
 * Supabase pooler notes (learned the hard way):
 * - Transaction mode (port 6543) hangs with postgres.js when queries run in parallel on one
 *   connection (pipelining): backends sit in ClientRead until the function times out.
 * - Session mode (port 5432) allows only ~15 clients in total, and every warm Vercel
 *   instance holds its own. So: session mode, one connection per instance, released fast.
 */
export function pgUrl(url: string): string {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith(".pooler.supabase.com") && u.port === "6543") u.port = "5432";
    return u.toString();
  } catch {
    return url;
  }
}

export function pgClient(url: string, max = 1): postgres.Sql {
  return postgres(pgUrl(url), { prepare: false, max, idle_timeout: 5, max_lifetime: 60 * 5, connect_timeout: 10 });
}

class PgStore implements Store {
  private sql: postgres.Sql;
  constructor(url: string) {
    this.sql = pgClient(url);
  }
  async createUser(u: { email: string; name: string; password_hash: string; timezone: string }) {
    const [row] = await this.sql<User[]>`
      insert into users (email, name, password_hash, timezone)
      values (${u.email}, ${u.name}, ${u.password_hash}, ${u.timezone}) returning *`;
    return row;
  }
  async getUserByEmail(email: string) {
    const [row] = await this.sql<User[]>`select * from users where email = ${email}`;
    return row ?? null;
  }
  async getUserById(id: string) {
    const [row] = await this.sql<User[]>`select * from users where id = ${id}`;
    return row ?? null;
  }
  async setPlan(userId: string, plan: string) {
    await this.sql`update users set plan = ${plan} where id = ${userId}`;
  }
  async listConnections(userId: string) {
    return await this.sql<Connection[]>`select * from connections where user_id = ${userId}`;
  }
  async getConnection(userId: string, provider: string) {
    const [row] = await this.sql<Connection[]>`
      select * from connections where user_id = ${userId} and provider = ${provider}`;
    return row ? { ...row, expires_at: row.expires_at === null ? null : Number(row.expires_at) } : null;
  }
  async upsertConnection(c: Omit<Connection, "id" | "created_at">) {
    await this.sql`
      insert into connections (user_id, provider, account_email, access_token_enc, refresh_token_enc, expires_at, scopes, demo)
      values (${c.user_id}, ${c.provider}, ${c.account_email}, ${c.access_token_enc}, ${c.refresh_token_enc}, ${c.expires_at}, ${c.scopes}, ${c.demo})
      on conflict (user_id, provider) do update set
        account_email = excluded.account_email,
        access_token_enc = excluded.access_token_enc,
        refresh_token_enc = coalesce(excluded.refresh_token_enc, connections.refresh_token_enc),
        expires_at = excluded.expires_at,
        scopes = excluded.scopes,
        demo = excluded.demo`;
  }
  async updateTokens(id: string, access_token_enc: string, expires_at: number) {
    await this.sql`update connections set access_token_enc = ${access_token_enc}, expires_at = ${expires_at} where id = ${id}`;
  }
  async deleteConnection(userId: string, provider: string) {
    await this.sql`delete from connections where user_id = ${userId} and provider = ${provider}`;
  }
  async createConversation(userId: string, title: string) {
    const [row] = await this.sql<Conversation[]>`
      insert into conversations (user_id, title) values (${userId}, ${title}) returning *`;
    return row;
  }
  async getConversation(userId: string, id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const [row] = await this.sql<Conversation[]>`
      select * from conversations where id = ${id} and user_id = ${userId}`;
    return row ?? null;
  }
  async listConversations(userId: string, limit: number) {
    return await this.sql<Conversation[]>`
      select * from conversations where user_id = ${userId} order by updated_at desc limit ${limit}`;
  }
  async touchConversation(id: string) {
    await this.sql`update conversations set updated_at = now() where id = ${id}`;
  }
  async deleteConversation(userId: string, id: string) {
    await this.sql`delete from conversations where id = ${id} and user_id = ${userId}`;
  }
  async addMessage(m: Omit<Message, "id" | "created_at">) {
    const [row] = await this.sql<Message[]>`
      insert into messages (conversation_id, user_id, role, content)
      values (${m.conversation_id}, ${m.user_id}, ${m.role}, ${m.content}) returning *`;
    return row;
  }
  async listMessages(conversationId: string, limit: number) {
    const rows = await this.sql<Message[]>`
      select * from messages where conversation_id = ${conversationId}
      order by created_at desc limit ${limit}`;
    return rows.reverse();
  }
  async countUserMessagesSince(userId: string, since: Date) {
    const [row] = await this.sql<{ n: number }[]>`
      select count(*)::int as n from messages
      where user_id = ${userId} and role = 'user' and created_at >= ${since}`;
    return row.n;
  }
  async getChannelToken(userId: string, channel: string) {
    const [row] = await this.sql<{ token: string }[]>`
      select token from channel_tokens where user_id = ${userId} and channel = ${channel}`;
    return row?.token ?? null;
  }
  async setChannelToken(userId: string, channel: string, token: string) {
    await this.sql`
      insert into channel_tokens (user_id, channel, token) values (${userId}, ${channel}, ${token})
      on conflict (user_id, channel) do update set token = excluded.token, created_at = now()`;
  }
  async findUserByChannelToken(channel: string, token: string) {
    const [row] = await this.sql<{ user_id: string }[]>`
      select user_id from channel_tokens where channel = ${channel} and token = ${token}`;
    return row?.user_id ?? null;
  }
  async getSetting(userId: string, key: string) {
    const [row] = await this.sql<{ value: string }[]>`select value from user_settings where user_id = ${userId} and key = ${key}`;
    return row?.value ?? null;
  }
  async setSetting(userId: string, key: string, value: string) {
    await this.sql`
      insert into user_settings (user_id, key, value) values (${userId}, ${key}, ${value})
      on conflict (user_id, key) do update set value = excluded.value, updated_at = now()`;
  }
  async listSettingsByKey(key: string) {
    return [...(await this.sql<{ user_id: string; value: string }[]>`select user_id, value from user_settings where key = ${key}`)];
  }
  async deleteSetting(userId: string, key: string) {
    await this.sql`delete from user_settings where user_id = ${userId} and key = ${key}`;
  }
  async setPassword(userId: string, passwordHash: string) {
    await this.sql`update users set password_hash = ${passwordHash} where id = ${userId}`;
  }
  async createPasswordReset(userId: string, tokenHash: string, expiresAt: Date) {
    await this.sql`insert into password_resets (token_hash, user_id, expires_at) values (${tokenHash}, ${userId}, ${expiresAt})`;
  }
  async usePasswordReset(tokenHash: string) {
    const [row] = await this.sql<{ user_id: string }[]>`
      update password_resets set used_at = now()
      where token_hash = ${tokenHash} and used_at is null and expires_at > now()
      returning user_id`;
    return row?.user_id ?? null;
  }
  async addFeedback(f: { user_id: string; message: string; page: string | null }) {
    await this.sql`insert into feedback (user_id, message, page) values (${f.user_id}, ${f.message}, ${f.page})`;
  }
  async listFeedback(limit: number) {
    const rows = await this.sql<Feedback[]>`
      select f.id, f.user_id, u.name as user_name, u.email as user_email, f.message, f.page, f.created_at
      from feedback f left join users u on u.id = f.user_id order by f.created_at desc limit ${limit}`;
    return rows.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
  }
  async deleteChannelToken(userId: string, channel: string) {
    await this.sql`delete from channel_tokens where user_id = ${userId} and channel = ${channel}`;
  }
  async addInboxItem(i: NewInboxItem) {
    const rows = await this.sql`
      insert into inbox_items (user_id, channel, external_id, sender_name, sender_contact, subject, body, data, occurred_at)
      values (${i.user_id}, ${i.channel}, ${i.external_id}, ${i.sender_name}, ${i.sender_contact}, ${i.subject}, ${i.body},
              ${this.sql.json(i.data as postgres.JSONValue)}, ${i.occurred_at ?? new Date().toISOString()})
      on conflict do nothing returning id`;
    return rows.length > 0;
  }
  async listInboxItems(userId: string, channel: string, from: Date, to: Date, limit: number) {
    const rows = await this.sql<InboxItem[]>`
      select * from inbox_items
      where user_id = ${userId} and channel = ${channel} and occurred_at >= ${from} and occurred_at < ${to}
      order by occurred_at desc limit ${limit}`;
    return rows.map((r) => ({ ...r, occurred_at: new Date(r.occurred_at).toISOString(), created_at: new Date(r.created_at).toISOString() }));
  }
  async countInboxItems(userId: string, channel: string, from: Date, to: Date) {
    const [row] = await this.sql<{ n: number }[]>`
      select count(*)::int as n from inbox_items
      where user_id = ${userId} and channel = ${channel} and occurred_at >= ${from} and occurred_at < ${to}`;
    return row.n;
  }
}

// ---------- Local JSON file (development only) ----------

type FileData = {
  users: User[];
  connections: Connection[];
  conversations: Conversation[];
  messages: Message[];
  channel_tokens?: { user_id: string; channel: string; token: string }[];
  inbox_items?: InboxItem[];
  settings?: { user_id: string; key: string; value: string }[];
  password_resets?: { token_hash: string; user_id: string; expires_at: string; used_at: string | null }[];
  feedback?: { id: string; user_id: string; message: string; page: string | null; created_at: string }[];
};

class FileStore implements Store {
  private file = path.join(process.cwd(), ".data", "db.json");
  private queue: Promise<unknown> = Promise.resolve();

  private async read(): Promise<FileData> {
    try {
      return JSON.parse(await fs.readFile(this.file, "utf8"));
    } catch {
      return { users: [], connections: [], conversations: [], messages: [] };
    }
  }
  private async write(d: FileData) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    await fs.writeFile(this.file, JSON.stringify(d, null, 2));
  }
  /** Serialize read-modify-write cycles. */
  private tx<T>(fn: (d: FileData) => T | Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const d = await this.read();
      const out = await fn(d);
      await this.write(d);
      return out;
    });
    this.queue = run.catch(() => undefined);
    return run;
  }

  createUser(u: { email: string; name: string; password_hash: string; timezone: string }) {
    return this.tx((d) => {
      if (d.users.some((x) => x.email === u.email)) throw new Error("duplicate email");
      const user: User = { id: randomUUID(), plan: null, created_at: now(), ...u };
      d.users.push(user);
      return user;
    });
  }
  async getUserByEmail(email: string) {
    return (await this.read()).users.find((u) => u.email === email) ?? null;
  }
  async getUserById(id: string) {
    return (await this.read()).users.find((u) => u.id === id) ?? null;
  }
  setPlan(userId: string, plan: string) {
    return this.tx((d) => {
      const u = d.users.find((x) => x.id === userId);
      if (u) u.plan = plan;
    });
  }
  async listConnections(userId: string) {
    return (await this.read()).connections.filter((c) => c.user_id === userId);
  }
  async getConnection(userId: string, provider: string) {
    return (await this.read()).connections.find((c) => c.user_id === userId && c.provider === provider) ?? null;
  }
  upsertConnection(c: Omit<Connection, "id" | "created_at">) {
    return this.tx((d) => {
      const i = d.connections.findIndex((x) => x.user_id === c.user_id && x.provider === c.provider);
      if (i >= 0) {
        const prev = d.connections[i];
        d.connections[i] = { ...prev, ...c, refresh_token_enc: c.refresh_token_enc ?? prev.refresh_token_enc };
      } else {
        d.connections.push({ id: randomUUID(), created_at: now(), ...c });
      }
    });
  }
  updateTokens(id: string, access_token_enc: string, expires_at: number) {
    return this.tx((d) => {
      const c = d.connections.find((x) => x.id === id);
      if (c) Object.assign(c, { access_token_enc, expires_at });
    });
  }
  deleteConnection(userId: string, provider: string) {
    return this.tx((d) => {
      d.connections = d.connections.filter((c) => !(c.user_id === userId && c.provider === provider));
    });
  }
  createConversation(userId: string, title: string) {
    return this.tx((d) => {
      const c: Conversation = { id: randomUUID(), user_id: userId, title, created_at: now(), updated_at: now() };
      d.conversations.push(c);
      return c;
    });
  }
  async getConversation(userId: string, id: string) {
    return (await this.read()).conversations.find((c) => c.id === id && c.user_id === userId) ?? null;
  }
  async listConversations(userId: string, limit: number) {
    return (await this.read()).conversations
      .filter((c) => c.user_id === userId)
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, limit);
  }
  touchConversation(id: string) {
    return this.tx((d) => {
      const c = d.conversations.find((x) => x.id === id);
      if (c) c.updated_at = now();
    });
  }
  deleteConversation(userId: string, id: string) {
    return this.tx((d) => {
      d.conversations = d.conversations.filter((c) => !(c.id === id && c.user_id === userId));
      d.messages = d.messages.filter((m) => m.conversation_id !== id);
    });
  }
  addMessage(m: Omit<Message, "id" | "created_at">) {
    return this.tx((d) => {
      const msg: Message = { id: randomUUID(), created_at: now(), ...m };
      d.messages.push(msg);
      return msg;
    });
  }
  async listMessages(conversationId: string, limit: number) {
    return (await this.read()).messages.filter((m) => m.conversation_id === conversationId).slice(-limit);
  }
  async countUserMessagesSince(userId: string, since: Date) {
    const iso = since.toISOString();
    return (await this.read()).messages.filter((m) => m.user_id === userId && m.role === "user" && m.created_at >= iso)
      .length;
  }
  async getChannelToken(userId: string, channel: string) {
    return (await this.read()).channel_tokens?.find((t) => t.user_id === userId && t.channel === channel)?.token ?? null;
  }
  setChannelToken(userId: string, channel: string, token: string) {
    return this.tx((d) => {
      d.channel_tokens = (d.channel_tokens ?? []).filter((t) => !(t.user_id === userId && t.channel === channel));
      d.channel_tokens.push({ user_id: userId, channel, token });
    });
  }
  async findUserByChannelToken(channel: string, token: string) {
    return (await this.read()).channel_tokens?.find((t) => t.channel === channel && t.token === token)?.user_id ?? null;
  }
  async getSetting(userId: string, key: string) {
    return (await this.read()).settings?.find((x) => x.user_id === userId && x.key === key)?.value ?? null;
  }
  setSetting(userId: string, key: string, value: string) {
    return this.tx((d) => {
      d.settings = (d.settings ?? []).filter((x) => !(x.user_id === userId && x.key === key));
      d.settings.push({ user_id: userId, key, value });
    });
  }
  async listSettingsByKey(key: string) {
    return ((await this.read()).settings ?? []).filter((x) => x.key === key).map(({ user_id, value }) => ({ user_id, value }));
  }
  deleteSetting(userId: string, key: string) {
    return this.tx((d) => {
      d.settings = (d.settings ?? []).filter((x) => !(x.user_id === userId && x.key === key));
    });
  }
  setPassword(userId: string, passwordHash: string) {
    return this.tx((d) => {
      const u = d.users.find((x) => x.id === userId);
      if (u) u.password_hash = passwordHash;
    });
  }
  createPasswordReset(userId: string, tokenHash: string, expiresAt: Date) {
    return this.tx((d) => {
      (d.password_resets ??= []).push({ token_hash: tokenHash, user_id: userId, expires_at: expiresAt.toISOString(), used_at: null });
    });
  }
  usePasswordReset(tokenHash: string) {
    return this.tx((d) => {
      const r = (d.password_resets ?? []).find((x) => x.token_hash === tokenHash && !x.used_at && x.expires_at > now());
      if (!r) return null;
      r.used_at = now();
      return r.user_id;
    });
  }
  addFeedback(f: { user_id: string; message: string; page: string | null }) {
    return this.tx((d) => {
      (d.feedback ??= []).push({ id: randomUUID(), ...f, created_at: now() });
    });
  }
  async listFeedback(limit: number) {
    const d = await this.read();
    return (d.feedback ?? [])
      .slice()
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, limit)
      .map((f) => {
        const u = d.users.find((x) => x.id === f.user_id);
        return { ...f, user_name: u?.name ?? null, user_email: u?.email ?? null };
      });
  }
  deleteChannelToken(userId: string, channel: string) {
    return this.tx((d) => {
      d.channel_tokens = (d.channel_tokens ?? []).filter((t) => !(t.user_id === userId && t.channel === channel));
    });
  }
  addInboxItem(i: NewInboxItem) {
    return this.tx((d) => {
      d.inbox_items ??= [];
      if (i.external_id && d.inbox_items.some((x) => x.user_id === i.user_id && x.channel === i.channel && x.external_id === i.external_id)) {
        return false;
      }
      d.inbox_items.push({ id: randomUUID(), created_at: now(), ...i, occurred_at: i.occurred_at ?? now() });
      return true;
    });
  }
  private async inboxRange(userId: string, channel: string, from: Date, to: Date) {
    const a = from.toISOString();
    const b = to.toISOString();
    return ((await this.read()).inbox_items ?? [])
      .filter((x) => x.user_id === userId && x.channel === channel && x.occurred_at >= a && x.occurred_at < b)
      .sort((x, y) => y.occurred_at.localeCompare(x.occurred_at));
  }
  async listInboxItems(userId: string, channel: string, from: Date, to: Date, limit: number) {
    return (await this.inboxRange(userId, channel, from, to)).slice(0, limit);
  }
  async countInboxItems(userId: string, channel: string, from: Date, to: Date) {
    return (await this.inboxRange(userId, channel, from, to)).length;
  }
}

const g = globalThis as unknown as { __store?: Store };

export function db(): Store {
  if (!g.__store) {
    const url = process.env.DATABASE_URL;
    if (!url && process.env.NODE_ENV === "production" && !process.env.ALLOW_FILE_DB) {
      throw new Error("DATABASE_URL must be set in production");
    }
    g.__store = url ? new PgStore(url) : new FileStore();
  }
  return g.__store;
}
