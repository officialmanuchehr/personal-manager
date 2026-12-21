-- Feedback from users, and one-time password reset links.
create table if not exists feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  message text not null,
  page text,
  created_at timestamptz not null default now()
);
create table if not exists password_resets (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table feedback enable row level security;
alter table password_resets enable row level security;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'sogd_app') then
    grant select, insert, update, delete on feedback, password_resets to sogd_app;
    grant update (password_hash) on users to sogd_app;
  end if;
end $$;
