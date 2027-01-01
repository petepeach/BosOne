-- Who is logged in. One row for each browser, so logging out on one leaves the others alone.
-- Only the web server (service_role) reads or writes it. Browsers hold a secret cookie, we keep its hash.
create table public.sessions (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index on public.sessions (user_id);
create index on public.sessions (expires_at);

alter table public.sessions enable row level security;
revoke all on public.sessions from anon, authenticated;
grant select, insert, update, delete on public.sessions to service_role;

-- The person behind a session that has not ended.
create function public.session_member(p_token_hash text)
returns table (id uuid, display_name text, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, n.username
  from public.sessions s
  join public.profiles p on p.id = s.user_id
  left join public.usernames n on n.user_id = s.user_id
  where s.token_hash = p_token_hash and s.expires_at > now()
$$;

revoke execute on function public.session_member(text) from public, anon, authenticated;
grant execute on function public.session_member(text) to service_role;
