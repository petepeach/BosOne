-- What an Admin changed in the group of someone else, and when. Only Admin can read it, and it is kept for 1 year.
-- It is written by the same functions that make the change, so a change that fails leaves nothing behind.

create table public.admin_changes (
  id bigint generated always as identity primary key,
  group_id uuid not null references public.groups (id),
  -- Who it was. No name is copied here, so it is gone when that account is deleted. Whose group it is, is in the group.
  admin_id uuid references public.profiles (id) on delete set null,
  what text[] not null check (cardinality(what) > 0 and what <@ array[
    'details', 'period_added', 'period_changed', 'period_removed', 'cancelled',
    'person_added', 'person_removed', 'person_added_back', 'hidden', 'shown']),
  changed_at timestamptz not null default clock_timestamp()
);
create index on public.admin_changes (group_id);
create index on public.admin_changes (changed_at);
alter table public.admin_changes enable row level security;
-- Not even the server can touch it. It only calls the functions below.
revoke all on public.admin_changes from anon, authenticated, service_role;

-- Deletes what is older than 1 year. Rows that another transaction is busy with wait for the next time.
create function public.forget_old_admin_changes() returns void
language sql security definer set search_path = '' as $$
  delete from public.admin_changes where id in (
    select id from public.admin_changes where changed_at <= now() - interval '1 year' for update skip locked
  )
$$;
-- There is no clock that runs this by itself. It runs with every new group, and when an Admin reads the history.
create function public.forget_with_new_group() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.forget_old_admin_changes();
  return null;
end $$;
create trigger forget_old_admin_changes after insert on public.groups
for each statement execute function public.forget_with_new_group();

-- Call it after the change, in the same function, with the group locked. What someone does in their own group is not kept.
create function public.keep_admin_change(p_user uuid, p_group uuid, p_what text[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.admin_changes (group_id, admin_id, what)
  select g.id, p_user, p_what from public.groups g
  where g.id = p_group and g.organizer_id is distinct from p_user and cardinality(p_what) > 0
$$;

-- The history of one group, the newest first. The name is null when that Admin deleted their account.
create function public.admin_changes_of(p_user uuid, p_group uuid)
returns table (changed_at timestamptz, what text[], admin_name text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles p where p.id = p_user and p.is_admin) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform public.forget_old_admin_changes();
  return query
    select c.changed_at, c.what, p.display_name
    from public.admin_changes c left join public.profiles p on p.id = c.admin_id
    where c.group_id = p_group and c.changed_at > now() - interval '1 year'
    order by c.id desc;
end $$;

-- From here on: the same functions as before, and they keep what changed. Sending the same thing twice changes
-- nothing the second time, so that is not kept.

-- How many places are taken in a group. Call it with the group locked.
create function public.places_taken(p_group uuid) returns bigint
language sql security definer set search_path = '' as $$
  select count(*) from public.group_people m join public.group_periods p on p.id = m.period_id where p.group_id = p_group
$$;

create or replace function public.add_guest(p_user uuid, p_group uuid, p_guest uuid, p_name text, p_periods uuid[])
returns table (starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  before bigint;
begin
  perform public.lock_managed_group(p_user, p_group);
  before := public.places_taken(p_group);
  return query select r.* from public.add_guest(p_group, p_guest, p_name, p_periods) r;
  if public.places_taken(p_group) <> before then perform public.keep_admin_change(p_user, p_group, '{person_added}'); end if;
end $$;

create or replace function public.remove_person(p_user uuid, p_group uuid, p_place uuid, p_all boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  before bigint;
  answer text;
begin
  perform public.lock_managed_group(p_user, p_group);
  before := public.places_taken(p_group);
  answer := public.remove_person(p_group, p_place, p_all);
  if public.places_taken(p_group) <> before then perform public.keep_admin_change(p_user, p_group, '{person_removed}'); end if;
  return answer;
end $$;

create or replace function public.add_back(p_user uuid, p_group uuid, p_removed uuid, p_period uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  before bigint;
  answer text;
begin
  perform public.lock_managed_group(p_user, p_group);
  before := public.places_taken(p_group);
  answer := public.add_back(p_group, p_removed, p_period);
  if public.places_taken(p_group) <> before then perform public.keep_admin_change(p_user, p_group, '{person_added_back}'); end if;
  return answer;
end $$;

-- The periods that are not cancelled, each under its id. Call it with the group locked.
create function public.periods_now(p_group uuid) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(l.id, jsonb_build_array(l.starts, l.ends, l.courts, l.capacity)), '{}') from public.live_periods(p_group) l
$$;

create or replace function public.edit_group(
  p_user uuid, p_group uuid, p_seen timestamptz, p_name text, p_court bigint, p_date date,
  p_skill text, p_fee numeric, p_contact text, p_periods jsonb, p_confirmed uuid[]
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  old public.groups;
  made public.groups;
  old_periods jsonb;
  periods jsonb;
  answer jsonb;
begin
  perform public.lock_managed_group(p_user, p_group);
  select * into old from public.groups where id = p_group;
  old_periods := public.periods_now(p_group);
  answer := public.edit_group(p_group, p_seen, p_name, p_court, p_date, p_skill, p_fee, p_contact, p_periods, p_confirmed);
  if answer ->> 'answer' = 'saved' then
    select * into made from public.groups where id = p_group;
    periods := public.periods_now(p_group);
    perform public.keep_admin_change(p_user, p_group, array_remove(array[
      case when (made.name, made.court_id, made.play_date, made.skill_level, made.fee, made.contact)
        is distinct from (old.name, old.court_id, old.play_date, old.skill_level, old.fee, old.contact) then 'details' end,
      case when exists (select 1 from jsonb_object_keys(periods) k where not old_periods ? k) then 'period_added' end,
      case when exists (select 1 from jsonb_each(periods) n where old_periods ? n.key and old_periods -> n.key <> n.value) then 'period_changed' end,
      case when exists (select 1 from jsonb_object_keys(old_periods) k where not periods ? k) then 'period_removed' end
    ], null));
  end if;
  return answer;
end $$;

create or replace function public.cancel_group(p_user uuid, p_group uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  was_cancelled boolean;
  answer text;
begin
  perform public.lock_managed_group(p_user, p_group);
  select g.cancelled_at is not null into was_cancelled from public.groups g where g.id = p_group;
  answer := public.cancel_group(p_group);
  if answer = 'cancelled' and not was_cancelled then perform public.keep_admin_change(p_user, p_group, '{cancelled}'); end if;
  return answer;
end $$;

create or replace function public.set_group_hidden(p_user uuid, p_group uuid, p_hidden boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  if not exists (select 1 from public.profiles p where p.id = p_user and p.is_admin) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.live_periods(p_group) l where not l.has_started) then return 'locked'; end if;
  update public.groups set is_hidden = p_hidden where id = p_group and is_hidden <> p_hidden;
  if found then perform public.keep_admin_change(p_user, p_group, array[case when p_hidden then 'hidden' else 'shown' end]); end if;
  return 'done';
end $$;

revoke execute on function
  public.forget_old_admin_changes(), public.forget_with_new_group(), public.keep_admin_change(uuid, uuid, text[]),
  public.places_taken(uuid), public.periods_now(uuid), public.admin_changes_of(uuid, uuid)
from public, anon, authenticated, service_role;
grant execute on function public.admin_changes_of(uuid, uuid) to service_role;
