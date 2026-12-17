-- Inbox for every incoming channel (website forms now; Telegram, WhatsApp, Instagram next).

-- One secret webhook token per user per channel (e.g. the website form endpoint).
create table if not exists channel_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  channel text not null,
  token text not null unique,
  created_at timestamptz not null default now(),
  unique (user_id, channel)
);

create table if not exists inbox_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  channel text not null,               -- 'form' | 'telegram' | 'whatsapp' | 'instagram'
  external_id text,                    -- id on the source platform, for de-duplication
  sender_name text,
  sender_contact text,                 -- email, phone or @handle
  subject text,                        -- form name / chat title
  body text not null default '',
  data jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists inbox_items_user_idx on inbox_items (user_id, channel, occurred_at desc);
create unique index if not exists inbox_items_external_uidx on inbox_items (user_id, channel, external_id) where external_id is not null;

alter table channel_tokens enable row level security;
alter table inbox_items enable row level security;

-- The app's own database login (see 001). Ignored if the role does not exist.
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'sogd_app') then
    grant select, insert, update, delete on channel_tokens, inbox_items to sogd_app;
  end if;
end $$;
