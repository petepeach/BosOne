-- Log in with LINE and Google. Supabase talks to them and keeps the account in auth.users, without an email.

-- Supabase must accept new accounts for this to work, so the rules about who gets one are here.
-- It also joins accounts with the same email by itself. Ours never join: each way to log in is its own account.
create function public.check_account() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.raw_app_meta_data ->> 'provider', '') like 'custom:%' then
    -- An email here could be joined to a username account later, or keep its owner from signing up.
    if new.email is not null and new.email <> '' then raise exception 'an outside account has no email'; end if;
  elsif tg_op = 'INSERT' and not exists (select from public.usernames where email = lower(new.email) and user_id is null) then
    -- Nobody gets an account around our sign up form.
    raise exception 'username is not reserved';
  end if;
  return new;
end $$;
create trigger check_account before insert or update of email on auth.users
for each row execute function public.check_account();

create function public.check_single_login() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from auth.identities where user_id = new.user_id) then
    raise exception 'an account has one way to log in';
  end if;
  return new;
end $$;
create trigger check_single_login before insert on auth.identities
for each row execute function public.check_single_login();

-- Someone who agrees at LINE or Google but never gets back to us leaves an unfinished login behind, with their
-- account and the key LINE or Google gave. Supabase does not remove it together with the account, so we do.
create function public.forget_unfinished_logins() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.flow_state where user_id = old.id;
  return old;
end $$;
create trigger forget_unfinished_logins after delete on auth.users
for each row execute function public.forget_unfinished_logins();

-- The LINE or Google account behind a session that has not ended, also before its owner has chosen a name.
-- Until then there is no profile, so session_member() gives nobody.
create function public.session_outside_account(p_token_hash text)
returns table (id uuid, way text, given_name text, named boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, substr(u.raw_app_meta_data ->> 'provider', 8),
    coalesce(u.raw_user_meta_data ->> 'name', u.raw_user_meta_data ->> 'full_name', ''), p.id is not null
  from public.sessions s
  join auth.users u on u.id = s.user_id
  left join public.profiles p on p.id = u.id
  where s.token_hash = p_token_hash and s.expires_at > now() and u.raw_app_meta_data ->> 'provider' like 'custom:%'
$$;

revoke execute on function
  public.check_account(), public.check_single_login(), public.forget_unfinished_logins(),
  public.session_outside_account(text)
from public, anon, authenticated;
grant execute on function public.session_outside_account(text) to service_role;
