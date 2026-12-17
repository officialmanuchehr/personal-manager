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
}

const now = () => new Date().toISOString();

// ---------- Postgres (Supabase) ----------

class PgStore implements Store {
  private sql: postgres.Sql;
  constructor(url: string) {
    this.sql = postgres(url, { prepare: false, max: 5 });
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
}

// ---------- Local JSON file (development only) ----------

type FileData = {
  users: User[];
  connections: Connection[];
  conversations: Conversation[];
  messages: Message[];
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
