-- Admin can change every group, like its organizer.
-- The database now checks too who changes a group. The server can only call the functions below, which take the person
-- (from the login, never from what was sent) and then run the same function as before, with the same rules for everyone.

-- Locks a group for a change by this person, or refuses. Like every change, it locks the group first. Who is Admin is
-- read after that, so someone who lost the rights while waiting is refused.
create function public.lock_managed_group(p_user uuid, p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  organizer uuid;
begin
  select g.organizer_id into organizer from public.groups g where g.id = p_group for update;
  if organizer = p_user then return; end if;
  if organizer is null or not exists (select 1 from public.profiles p where p.id = p_user and p.is_admin) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
end $$;

create function public.add_guest(p_user uuid, p_group uuid, p_guest uuid, p_name text, p_periods uuid[])
returns table (starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  return query select r.* from public.add_guest(p_group, p_guest, p_name, p_periods) r;
end $$;

create function public.remove_person(p_user uuid, p_group uuid, p_place uuid, p_all boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  return public.remove_person(p_group, p_place, p_all);
end $$;

create function public.add_back(p_user uuid, p_group uuid, p_removed uuid, p_period uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  return public.add_back(p_group, p_removed, p_period);
end $$;

create function public.edit_group(
  p_user uuid, p_group uuid, p_seen timestamptz, p_name text, p_court bigint, p_date date,
  p_skill text, p_fee numeric, p_contact text, p_periods jsonb, p_confirmed uuid[]
) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  return public.edit_group(p_group, p_seen, p_name, p_court, p_date, p_skill, p_fee, p_contact, p_periods, p_confirmed);
end $$;

create function public.cancel_group(p_user uuid, p_group uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  return public.cancel_group(p_group);
end $$;

-- The functions without a person do not check who asks, so not even the server may call them any more.
revoke execute on function
  public.add_guest(uuid, uuid, text, uuid[]), public.remove_person(uuid, uuid, boolean), public.add_back(uuid, uuid, uuid),
  public.edit_group(uuid, timestamptz, text, bigint, date, text, numeric, text, jsonb, uuid[]), public.cancel_group(uuid)
from service_role;
revoke execute on function
  public.lock_managed_group(uuid, uuid), public.add_guest(uuid, uuid, uuid, text, uuid[]),
  public.remove_person(uuid, uuid, uuid, boolean), public.add_back(uuid, uuid, uuid, uuid),
  public.edit_group(uuid, uuid, timestamptz, text, bigint, date, text, numeric, text, jsonb, uuid[]), public.cancel_group(uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.add_guest(uuid, uuid, uuid, text, uuid[]), public.remove_person(uuid, uuid, uuid, boolean), public.add_back(uuid, uuid, uuid, uuid),
  public.edit_group(uuid, uuid, timestamptz, text, bigint, date, text, numeric, text, jsonb, uuid[]), public.cancel_group(uuid, uuid)
to service_role;
