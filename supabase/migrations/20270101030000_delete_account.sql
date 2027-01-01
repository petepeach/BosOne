-- Deletes an account with everything that names its owner: all of it, or nothing.
-- Answers 'deleted', or 'in_use' when something must be settled first, such as a group of this person.
-- Tables that point to auth.users or profiles with "on delete cascade" are emptied by themselves.
create function public.delete_account(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  address text;
begin
  select lower(email) into address from auth.users where id = p_user for update;
  if not found then return 'deleted'; end if;

  -- The login history of Supabase keeps the email too.
  delete from auth.audit_log_entries
  where payload ->> 'actor_id' = p_user::text or payload -> 'traits' ->> 'user_id' = p_user::text
    or lower(payload ->> 'actor_username') = address or lower(payload -> 'traits' ->> 'user_email') = address;
  -- Emails for a new password are counted under their own name, see lib/server/reset.ts.
  delete from public.email_sends where email in (address, 'reset:' || address);
  -- Usernames that were reserved by signing up again with this email
  delete from public.usernames where email = address and user_id is null;
  delete from auth.users where id = p_user;
  return 'deleted';
exception
  -- Everything above is undone.
  when foreign_key_violation then return 'in_use';
end $$;

revoke execute on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;
