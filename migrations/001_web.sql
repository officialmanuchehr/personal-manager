-- Web app tables. Run once in Supabase: SQL Editor -> New query -> paste -> Run.
create extension if not exists pgcrypto;

create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  password_hash text not null,
  plan text check (plan in ('starter', 'business', 'pro')),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table if not exists connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  account_email text,
  access_token_enc text,
  refresh_token_enc text,
  expires_at bigint,
  scopes text,
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, provider)
);

create table if not exists conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_user_idx on conversations (user_id, updated_at desc);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references conversations(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists messages_conv_idx on messages (conversation_id, created_at);
create index if not exists messages_user_idx on messages (user_id, created_at);

-- The app connects with the server-side connection string; keep these tables away from the public API.
alter table users enable row level security;
alter table connections enable row level security;
alter table conversations enable row level security;
alter table messages enable row level security;
