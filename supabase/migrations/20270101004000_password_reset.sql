-- Links in "forgot password" emails. Only a hash is kept.
-- Only the web server (service_role) reads or writes this table. Browsers get nothing.
create table public.reset_links (
  token_hash text primary key,
  username_id uuid not null references public.usernames (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 hour',
  used_at timestamptz
);
create index on public.reset_links (username_id);
create index on public.reset_links (created_at);

alter table public.reset_links enable row level security;
revoke all on public.reset_links from anon, authenticated;
grant select, insert, update, delete on public.reset_links to service_role;
