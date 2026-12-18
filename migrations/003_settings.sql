-- Small per-user settings (for example the Telegram bot's greeting and reply texts).
create table if not exists user_settings (
  user_id uuid not null references users(id) on delete cascade,
  key text not null,
  value text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table user_settings enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'sogd_app') then
    grant select, insert, update, delete on user_settings to sogd_app;
  end if;
end $$;
