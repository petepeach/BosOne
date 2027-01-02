-- Wrong passwords: after a number of them for one username, nobody logs in with it for a while. The numbers are in lib/login-limits.ts.
-- It counts what was typed, also when nobody has that username, so waiting does not tell who has an account.
-- Only a hash is kept: people sometimes type their email or password in the wrong field.
create table public.login_tries (
  username_hash text primary key,
  tries int not null,
  -- The last one that counted. The wait, and the count, end a while after it.
  last_at timestamptz not null
);
create index on public.login_tries (last_at);
alter table public.login_tries enable row level security;
-- Not even the server touches it directly, only through the functions below
revoke all on public.login_tries from anon, authenticated, service_role;

create function public.login_key(p_username text) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(lower(p_username), 'UTF8')), 'hex') $$;

-- Ask this before looking at a password. True: go on, and it counts as wrong until forget_login_tries() says it was right.
-- It counts first, so passwords sent at the same moment cannot pass together. False: wait. Asking again does not make that longer.
create function public.take_login_try(p_username text, p_tries int, p_minutes int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  over timestamptz := clock_timestamp() - make_interval(mins => p_minutes);
begin
  delete from public.login_tries where username_hash in (
    select username_hash from public.login_tries where last_at <= over limit 100 for update skip locked
  );
  insert into public.login_tries as t (username_hash, tries, last_at) values (public.login_key(p_username), 1, clock_timestamp())
  on conflict (username_hash) do update
    set tries = case when t.last_at <= over then 1 else t.tries + 1 end, last_at = clock_timestamp()
    where t.last_at <= over or t.tries < p_tries;
  return found;
end $$;

-- The password was right.
create function public.forget_login_tries(p_username text) returns void
language sql security definer set search_path = '' as $$
  delete from public.login_tries where username_hash = public.login_key(p_username)
$$;

-- Nobody looked at the password, because something was broken. It does not count.
create function public.return_login_try(p_username text) returns void
language sql security definer set search_path = '' as $$
  update public.login_tries set tries = greatest(tries - 1, 0) where username_hash = public.login_key(p_username)
$$;

-- A deleted account leaves no count behind, and whoever takes the username next does not have to wait.
create function public.forget_tries_of_username() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.forget_login_tries(old.username);
  return null;
end $$;
create trigger forget_login_tries after delete on public.usernames
for each row when (old.user_id is not null) execute function public.forget_tries_of_username();

revoke execute on function
  public.login_key(text), public.take_login_try(text, int, int), public.forget_login_tries(text), public.return_login_try(text),
  public.forget_tries_of_username()
from public, anon, authenticated, service_role;
grant execute on function
  public.take_login_try(text, int, int), public.forget_login_tries(text), public.return_login_try(text)
to service_role;
