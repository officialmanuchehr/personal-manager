import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { notFound } from "next/navigation";
import postgres from "postgres";
import { requireUser } from "./auth";
import type { User } from "./db";

/** Admins are listed by email in ADMIN_EMAILS (comma separated). */
export function isAdmin(user: Pick<User, "email"> | null): boolean {
  if (!user) return false;
  const list = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(user.email.toLowerCase());
}

/** For admin pages: a signed-in admin, or a 404 for everyone else. */
export async function requireAdmin(): Promise<User> {
  const user = await requireUser();
  if (!isAdmin(user)) notFound();
  return user;
}

export type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  plan: string | null;
  created_at: string;
  messages_month: number;
  messages_total: number;
  conversations: number;
  last_active: string | null;
  providers: string[];
  demo_providers: string[];
  forms_connected: boolean;
  forms_month: number;
  telegram_on: boolean;
  telegram_month: number;
};

const g = globalThis as unknown as { __adminSql?: postgres.Sql };

export async function adminUsers(monthStart: Date): Promise<AdminUserRow[]> {
  const url = process.env.DATABASE_URL;
  if (url) {
    g.__adminSql ??= postgres(url, { prepare: false, max: 2 });
    const rows = await g.__adminSql<AdminUserRow[]>`
      select u.id, u.email, u.name, u.plan, u.created_at,
        (select count(*)::int from messages m where m.user_id = u.id and m.role = 'user' and m.created_at >= ${monthStart}) as messages_month,
        (select count(*)::int from messages m where m.user_id = u.id and m.role = 'user') as messages_total,
        (select count(*)::int from conversations c where c.user_id = u.id) as conversations,
        (select max(m.created_at) from messages m where m.user_id = u.id) as last_active,
        coalesce((select array_agg(c.provider) from connections c where c.user_id = u.id and not c.demo), '{}') as providers,
        coalesce((select array_agg(c.provider) from connections c where c.user_id = u.id and c.demo), '{}') as demo_providers,
        exists (select 1 from channel_tokens t where t.user_id = u.id and t.channel = 'form') as forms_connected,
        (select count(*)::int from inbox_items i where i.user_id = u.id and i.channel = 'form' and i.occurred_at >= ${monthStart}) as forms_month,
        exists (select 1 from channel_tokens t where t.user_id = u.id and ((t.channel = 'telegram_bc' and t.token not like 'off:%') or t.channel = 'telegram_botname')) as telegram_on,
        (select count(*)::int from inbox_items i where i.user_id = u.id and i.channel = 'telegram' and i.occurred_at >= ${monthStart}) as telegram_month
      from users u order by u.created_at desc limit 500`;
    return rows.map((r) => ({
      ...r,
      created_at: new Date(r.created_at).toISOString(),
      last_active: r.last_active ? new Date(r.last_active).toISOString() : null,
    }));
  }

  // Local development: read the JSON file store.
  type Row = { id: string; user_id: string; role?: string; provider?: string; demo?: boolean; created_at: string };
  let d: {
    users: User[];
    connections: Row[];
    conversations: Row[];
    messages: Row[];
    channel_tokens?: { user_id: string; channel: string; token: string }[];
    inbox_items?: { user_id: string; channel: string; occurred_at: string }[];
  };
  try {
    d = JSON.parse(await fs.readFile(path.join(process.cwd(), ".data", "db.json"), "utf8"));
  } catch {
    return [];
  }
  const iso = monthStart.toISOString();
  return d.users
    .slice()
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((u) => {
      const mine = d.messages.filter((m) => m.user_id === u.id);
      const asked = mine.filter((m) => m.role === "user");
      const conns = d.connections.filter((c) => c.user_id === u.id);
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        plan: u.plan,
        created_at: u.created_at,
        messages_month: asked.filter((m) => m.created_at >= iso).length,
        messages_total: asked.length,
        conversations: d.conversations.filter((c) => c.user_id === u.id).length,
        last_active: mine.length ? mine.map((m) => m.created_at).sort().at(-1)! : null,
        providers: conns.filter((c) => !c.demo).map((c) => c.provider!),
        demo_providers: conns.filter((c) => c.demo).map((c) => c.provider!),
        forms_connected: Boolean(d.channel_tokens?.some((t) => t.user_id === u.id && t.channel === "form")),
        forms_month: (d.inbox_items ?? []).filter((i) => i.user_id === u.id && i.channel === "form" && i.occurred_at >= iso).length,
        telegram_on: Boolean(d.channel_tokens?.some((t) => t.user_id === u.id && ((t.channel === "telegram_bc" && !t.token.startsWith("off:")) || t.channel === "telegram_botname"))),
        telegram_month: (d.inbox_items ?? []).filter((i) => i.user_id === u.id && i.channel === "telegram" && i.occurred_at >= iso).length,
      };
    });
}
