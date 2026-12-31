-- Sign up with a username. Passwords and confirmation live in auth.users.
-- Only the web server (service_role) reads or writes these tables. Browsers get nothing.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now()
);

-- One row for each username in use. user_id is empty when the email already had an account:
-- the person sees the same page as everyone else, and the row is removed after a day.
create table public.usernames (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  user_id uuid unique references auth.users (id) on delete cascade,
  email text not null check (email = lower(email)),
  -- Hashes of a secret cookie. The sign up browser may replace the account until it is confirmed.
  -- The login browser may only see the "confirm your email" page.
  signup_browser text not null,
  login_browser text,
  opened_at timestamptz not null default now(),
  mail_status text not null default 'waiting' check (mail_status in ('sent', 'failed', 'waiting')),
  created_at timestamptz not null default now()
);
create index on public.usernames (signup_browser);
create index on public.usernames (login_browser);
create index on public.usernames (email);

-- Links in confirmation emails. Only a hash is kept. A link is used up once the account is confirmed.
create table public.email_links (
  token_hash text primary key,
  username_id uuid not null references public.usernames (id) on delete cascade,
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index on public.email_links (username_id);

-- When each address last got an email, so nobody can be sent more than one a minute.
create table public.email_sends (
  email text primary key,
  sent_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.usernames enable row level security;
alter table public.email_links enable row level security;
alter table public.email_sends enable row level security;
revoke all on public.profiles, public.usernames, public.email_links, public.email_sends from anon, authenticated;
grant select, insert, update, delete
  on public.profiles, public.usernames, public.email_links, public.email_sends to service_role;

-- Reserves a username and returns the id of its row, or nothing when someone else has it.
create function public.claim_username(p_username text, p_email text, p_browser text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  held public.usernames;
  new_id uuid;
begin
  delete from public.usernames where user_id is null and created_at < now() - interval '1 day';
  delete from public.email_sends where sent_at < now() - interval '1 day';

  select * into held from public.usernames where username = p_username for update;
  if found then
    if held.signup_browser <> p_browser then return null; end if;
    if held.user_id is null then
      delete from public.usernames where id = held.id;
    else
      -- Also removes the username row and its links. A confirmed account is never touched.
      delete from auth.users where id = held.user_id and email_confirmed_at is null;
      if not found then return null; end if;
    end if;
  end if;

  insert into public.usernames (username, email, signup_browser)
  values (p_username, p_email, p_browser)
  on conflict (username) do nothing
  returning id into new_id;
  return new_id;
end $$;

-- Creates the profile together with the account, so neither can exist without the other.
create function public.attach_username() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.usernames set user_id = new.id
  where id = (new.raw_app_meta_data ->> 'username_id')::uuid and user_id is null;
  if not found then raise exception 'username is not reserved'; end if;
  insert into public.profiles (id, display_name) values (new.id, new.raw_user_meta_data ->> 'display_name');
  return new;
end $$;

-- Supabase inserts the account first and adds the app data in an update, in one transaction.
create trigger attach_username_on_insert after insert on auth.users
for each row when (new.raw_app_meta_data ? 'username_id')
execute function public.attach_username();
create trigger attach_username_on_update after update of raw_app_meta_data on auth.users
for each row when (new.raw_app_meta_data ? 'username_id' and not coalesce(old.raw_app_meta_data, '{}') ? 'username_id')
execute function public.attach_username();

-- What the "confirm your email" page shows to this browser.
create function public.pending_sign_up(p_browser text)
returns table (id uuid, email text, mail_status text, wait_seconds int, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.email, n.mail_status,
    greatest(0, ceil(60 - extract(epoch from now() - s.sent_at)))::int,
    u.email_confirmed_at is not null
  from public.usernames n
  left join auth.users u on u.id = n.user_id
  left join public.email_sends s on s.email = n.email
  where p_browser in (n.signup_browser, n.login_browser)
  order by n.opened_at desc
  limit 1
$$;

-- The real account behind an email address, if there is one.
create function public.account_by_email(p_email text)
returns table (id uuid, username text, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.username, u.email_confirmed_at is not null
  from public.usernames n join auth.users u on u.id = n.user_id
  where n.email = p_email
$$;

create function public.link_state(p_token_hash text)
returns table (username_id uuid, user_id uuid, usable boolean, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.user_id, l.expires_at > now() and u.email_confirmed_at is null,
    u.email_confirmed_at is not null
  from public.email_links l
  join public.usernames n on n.id = l.username_id
  join auth.users u on u.id = n.user_id
  where l.token_hash = p_token_hash
$$;

-- True when this address may get an email now. Asking also starts the next 60 seconds.
create function public.take_mail_slot(p_email text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_sends as s (email) values (p_email)
  on conflict (email) do update set sent_at = now() where s.sent_at <= now() - interval '60 seconds';
  return found;
end $$;

revoke execute on function
  public.claim_username(text, text, text), public.attach_username(), public.pending_sign_up(text),
  public.account_by_email(text), public.link_state(text), public.take_mail_slot(text)
from public, anon, authenticated;
grant execute on function
  public.claim_username(text, text, text), public.pending_sign_up(text),
  public.account_by_email(text), public.link_state(text), public.take_mail_slot(text)
to service_role;
