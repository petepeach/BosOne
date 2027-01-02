-- Deleting an account also settles the groups of that person. Until now an account with a group could not be deleted.

-- A group stays when its organizer is gone, for the people who played in it.
alter table public.groups alter column organizer_id drop not null;
-- A place of someone who deleted their account: nothing says who it was, only whether they organized the group.
alter table public.group_people
  add column deleted_role text check (deleted_role in ('member', 'organizer')),
  drop constraint group_people_check,
  add constraint group_people_one_person check (num_nonnulls(user_id, guest_id, deleted_role) = 1);

-- The same as before, and: a group without an organizer is still a group. Admin gets the answer that it is over.
create or replace function public.lock_managed_group(p_user uuid, p_group uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  organizer uuid;
begin
  select g.organizer_id into organizer from public.groups g where g.id = p_group for update;
  if found and (organizer = p_user or exists (select 1 from public.profiles p where p.id = p_user and p.is_admin)) then return; end if;
  raise exception 'not_allowed' using errcode = '42501';
end $$;

-- Every group that names this person: they organize it, are in it, or were taken out of it
create function public.groups_naming(p_user uuid) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select id from public.groups where organizer_id = p_user
  union select p.group_id from public.group_people m join public.group_periods p on p.id = m.period_id where m.user_id = p_user
  union select p.group_id from public.group_removed r join public.group_periods p on p.id = r.period_id where r.user_id = p_user
$$;

-- Cancels what has not started of the groups this person organizes, and takes them out of what has not started of others.
-- Then it takes their name and contact out of what is left. False when something changed meanwhile: undo it and try again.
-- Call it from delete_account only, with every group of the person locked.
create function public.leave_every_group(p_user uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  made public.groups;
  begun jsonb;
  ended uuid[];
  answer text;
begin
  for made in select * from public.groups g where g.organizer_id = p_user order by g.id loop
    -- The whole group, or once a period has started only the others: the same as when the organizer does it
    if exists (select 1 from public.live_periods(made.id) where not has_started) and public.cancel_group(made.id) = 'started' then
      select jsonb_agg(jsonb_build_object('id', l.id, 'start', l.starts, 'end', l.ends, 'courts', l.courts, 'capacity', l.capacity))
          filter (where l.has_started),
        array_agg(l.id) filter (where not l.has_started)
      into begun, ended from public.live_periods(made.id) l;
      answer := public.edit_group(made.id, made.edited_at, made.name, made.court_id, made.play_date,
        made.skill_level, made.fee, made.contact, begun, ended) ->> 'answer';
      -- Another period has started just now
      if answer not in ('saved', 'locked') then return false; end if;
    end if;
  end loop;

  perform public.leave_group(p_user, id) from public.groups_naming(p_user) id order by id;

  update public.group_people m
  set user_id = null, deleted_role = case when g.organizer_id = p_user then 'organizer' else 'member' end
  from public.group_periods p join public.groups g on g.id = p.group_id
  where p.id = m.period_id and m.user_id = p_user;
  update public.groups set organizer_id = null, contact = null where organizer_id = p_user;
  return true;
end $$;

-- Deletes an account with everything that names its owner, and settles their groups: all of it, or nothing.
-- Tables that point to auth.users or profiles with "on delete cascade" are emptied by themselves.
create or replace function public.delete_account(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  address text;
  locked uuid[];
  settled boolean := false;
begin
  select lower(email) into address from auth.users where id = p_user for update;
  if not found then return 'deleted'; end if;

  for attempt in 1 .. 5 loop
    begin
      -- Locks the groups first, like every change to a group, and always in this order: two people who are in each
      -- other's groups can delete their accounts at the same moment.
      locked := array(select g.id from public.groups g where g.id in (select public.groups_naming(p_user)) order by g.id for update);
      -- From here on nobody can put this person in a group: that waits for this row, and then finds nobody.
      perform 1 from public.profiles where id = p_user for update;
      -- A group they got into before that lock is not locked. Locking it now would break the order, so start again.
      settled := not exists (select 1 from public.groups_naming(p_user) id where id <> all (locked)) and public.leave_every_group(p_user);
      if not settled then raise exception 'try_again' using errcode = 'BOS01'; end if;
      exit;
    exception when sqlstate 'BOS01' then null; -- undoes this try and lets go of its locks
    end;
  end loop;
  if not settled then raise exception 'groups_keep_changing'; end if;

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
end $$;

revoke execute on function public.groups_naming(uuid), public.leave_every_group(uuid) from public, anon, authenticated, service_role;
