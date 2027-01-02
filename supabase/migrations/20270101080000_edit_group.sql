-- The organizer edits a group and its periods, or cancels the group, before it starts.
-- Like joining, every change locks the group first, so nobody can join while the places or times change.
-- The web server checks who asks (accessTo in lib/server/group-views.ts) before it calls these functions.

alter table public.groups
  -- The last change to the group or its periods. Adding or taking out people does not count. Null: never changed.
  add column edited_at timestamptz,
  add column cancelled_at timestamptz;
-- A period that others had joined stays when it is taken away, so they can read what happened. It never opens again.
alter table public.group_periods add column cancelled_at timestamptz;

-- Cancelled periods are not in the way of others. Checked at the end of an edit, so two periods can change places.
alter table public.group_periods drop constraint group_periods_no_overlap;
alter table public.group_periods add constraint group_periods_no_overlap exclude using gist (
  group_id with =,
  int4range(extract(epoch from starts)::int, extract(epoch from ends)::int) with &&
) where (cancelled_at is null) deferrable initially immediate;
-- That index no longer has every period, and every page with groups looks up all periods of a group
create index group_periods_group_id_idx on public.group_periods (group_id);

-- The same as before, without the places of cancelled periods.
create or replace function public.check_group_places() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One change at a time for each group, so two changes cannot pass the check together
  perform 1 from public.groups where id in (select group_id from changed) order by id for update;
  if exists (
    select 1 from public.group_periods
    where group_id in (select group_id from changed) and cancelled_at is null
    group by group_id having sum(capacity) > 100
  ) then
    raise exception 'too_many_places' using errcode = '23514';
  end if;
  return null;
end $$;

create or replace function public.is_same_group(
  made public.groups, p_name text, p_court bigint, p_date date, p_skill text, p_fee numeric, p_contact text, p_periods jsonb
) returns boolean
language sql stable set search_path = '' as $$
  select (made.name, made.court_id, made.play_date, made.skill_level, made.fee, made.contact)
    is not distinct from (p_name, p_court, p_date, p_skill, p_fee, p_contact)
  and (
    select array_agg((starts, ends, courts, capacity)::text order by starts)
    from public.group_periods where group_id = made.id and cancelled_at is null
  ) is not distinct from (
    select array_agg((starts, ends, courts, capacity)::text order by starts)
    from (
      select (p ->> 'start')::time(0) starts, (p ->> 'end')::time(0) ends, (p ->> 'courts')::int courts, (p ->> 'capacity')::int capacity
      from jsonb_array_elements(p_periods) p
    ) sent
  )
$$;

-- The periods of a group that are not cancelled, and whether each has started by now. Call it with the group locked.
create function public.live_periods(p_group uuid)
returns table (id uuid, starts time, ends time, courts int, capacity int, has_started boolean)
language sql security definer set search_path = '' as $$
  -- The clock now, not when the transaction began: it may have waited for the lock
  select p.id, p.starts, p.ends, p.courts, p.capacity, (g.play_date + p.starts) at time zone 'Asia/Bangkok' <= clock_timestamp()
  from public.group_periods p join public.groups g on g.id = p.group_id
  where g.id = p_group and g.cancelled_at is null and p.cancelled_at is null
$$;

-- Changes a group and its periods, all or nothing. p_periods is every period it should have, as in create_group, with the
-- "id" of those it has already. A period that is left out is taken away: it disappears when only the organizer is in it,
-- and else it is cancelled.
-- p_seen is edited_at from when the person opened the form, so nobody writes over a change they have not seen.
-- p_confirmed are the periods that may be cancelled although others are in them.
-- Gives {"answer": ...}: "saved"; "locked" when the group is cancelled or every period has started; "stale" when it changed
-- since p_seen; "started" when it changes something that is fixed once a period has started; "start_passed" and
-- "court_unavailable"; "too_few" with the "periods" that have more people than places; "confirm" with the "periods" to ask about.
create function public.edit_group(
  p_group uuid, p_seen timestamptz, p_name text, p_court bigint, p_date date,
  p_skill text, p_fee numeric, p_contact text, p_periods jsonb, p_confirmed uuid[] default '{}'
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  made public.groups;
  sent_ids uuid[];
  gone uuid[];
  found_periods jsonb;
begin
  select * into made from public.groups g where g.id = p_group for update;
  if not exists (select 1 from public.live_periods(p_group) where not has_started) then return '{"answer": "locked"}'; end if;
  -- Nothing to change. Also when it was saved, the answer got lost, and the same form came again.
  if public.is_same_group(made, p_name, p_court, p_date, p_skill, p_fee, p_contact, p_periods) then return '{"answer": "saved"}'; end if;

  if coalesce(jsonb_array_length(p_periods), 0) = 0 then
    raise exception 'no_periods' using errcode = '23514';
  end if;
  select coalesce(array_agg((p ->> 'id')::uuid) filter (where p ->> 'id' is not null), '{}') into sent_ids from jsonb_array_elements(p_periods) p;
  if cardinality(sent_ids) <> (select count(distinct x) from unnest(sent_ids) x) then
    raise exception 'same_period_twice' using errcode = '23514';
  end if;
  if made.edited_at is distinct from p_seen
    or exists (select 1 from unnest(sent_ids) x where x not in (select id from public.live_periods(p_group))) then
    return '{"answer": "stale"}';
  end if;

  if exists (select 1 from public.live_periods(p_group) where has_started) and (
    (made.name, made.court_id, made.play_date) is distinct from (p_name, p_court, p_date)
    or exists (
      select 1 from public.live_periods(p_group) l where l.has_started and not exists (
        select 1 from jsonb_array_elements(p_periods) p
        where (p ->> 'id')::uuid = l.id and (p ->> 'start')::time(0) = l.starts and (p ->> 'end')::time(0) = l.ends
          and (p ->> 'courts')::int = l.courts and (p ->> 'capacity')::int = l.capacity
      )
    )
  ) then
    return '{"answer": "started"}';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_periods) p
    where (p_date + (p ->> 'start')::time) at time zone 'Asia/Bangkok' <= clock_timestamp()
      and not exists (select 1 from public.live_periods(p_group) l where l.has_started and l.id = (p ->> 'id')::uuid)
  ) then
    return '{"answer": "start_passed"}';
  end if;
  -- A court that was hidden later may stay, but not be chosen
  if p_court is distinct from made.court_id then
    perform 1 from public.courts where id = p_court and not is_hidden for share;
    if not found then return '{"answer": "court_unavailable"}'; end if;
  end if;

  select jsonb_agg(jsonb_build_object('id', full_one.id, 'people', full_one.people)) into found_periods from (
    select (p ->> 'id')::uuid as id, (p ->> 'capacity')::int as capacity,
      (select count(*) from public.group_people m where m.period_id = (p ->> 'id')::uuid) as people
    from jsonb_array_elements(p_periods) p where p ->> 'id' is not null
  ) full_one where full_one.people > full_one.capacity;
  if found_periods is not null then return jsonb_build_object('answer', 'too_few', 'periods', found_periods); end if;

  select coalesce(array_agg(l.id), '{}') into gone from public.live_periods(p_group) l where l.id <> all (sent_ids);
  select jsonb_agg(jsonb_build_object('id', asked.id, 'starts', asked.starts, 'ends', asked.ends, 'people', asked.others) order by asked.starts)
  into found_periods from (
    select l.*, (select count(*) from public.group_people m where m.period_id = l.id and m.user_id is distinct from made.organizer_id) as others
    from public.live_periods(p_group) l where l.id = any (gone)
  ) asked where asked.others > 0 and asked.id <> all (coalesce(p_confirmed, '{}'));
  if found_periods is not null then return jsonb_build_object('answer', 'confirm', 'periods', found_periods); end if;

  set constraints public.group_periods_no_overlap deferred;
  delete from public.group_periods d where d.id = any (gone)
    and not exists (select 1 from public.group_people m where m.period_id = d.id and m.user_id is distinct from made.organizer_id)
    -- It also stays when it is the only thing that keeps someone who was taken out from joining again
    and not exists (
      select 1 from public.group_removed r where r.period_id = d.id and r.blocks and r.user_id is not null and not exists (
        select 1 from public.group_removed other join public.group_periods p on p.id = other.period_id
        where p.group_id = p_group and p.id <> all (gone) and other.user_id = r.user_id and other.blocks
      )
    );
  update public.group_periods set cancelled_at = clock_timestamp() where id = any (gone);

  update public.group_periods old
  set starts = sent.starts, ends = sent.ends, courts = sent.courts, capacity = sent.capacity
  from (
    select (p ->> 'id')::uuid id, (p ->> 'start')::time(0) starts, (p ->> 'end')::time(0) ends, (p ->> 'courts')::int courts, (p ->> 'capacity')::int capacity
    from jsonb_array_elements(p_periods) p where p ->> 'id' is not null
  ) sent where sent.id = old.id;
  with added as (
    insert into public.group_periods (group_id, starts, ends, courts, capacity)
    select p_group, (p ->> 'start')::time, (p ->> 'end')::time, (p ->> 'courts')::int, (p ->> 'capacity')::int
    from jsonb_array_elements(p_periods) p where p ->> 'id' is null
    returning id
  )
  insert into public.group_people (period_id, user_id) select id, made.organizer_id from added;
  set constraints public.group_periods_no_overlap immediate;

  update public.groups set name = p_name, court_id = p_court, play_date = p_date, skill_level = p_skill, fee = p_fee, contact = p_contact,
    edited_at = clock_timestamp() where id = p_group;
  return '{"answer": "saved"}';
end $$;

-- Cancels a whole group, for good. Answers 'cancelled' (also the second time), or 'started' once its first period has begun.
create function public.cancel_group(p_group uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups g where g.id = p_group for update;
  if not found then raise exception 'unknown_group' using errcode = '23514'; end if;
  if exists (select 1 from public.live_periods(p_group) where has_started) then return 'started'; end if;
  update public.groups set cancelled_at = clock_timestamp() where id = p_group and cancelled_at is null;
  return 'cancelled';
end $$;

-- From here on: the same functions as before, and nothing works any more in a cancelled group or period.

create or replace function public.closed_periods(p_group uuid, p_periods uuid[])
returns table (id uuid, starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(cardinality(p_periods), 0) = 0 then
    raise exception 'no_periods' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(p_periods) wanted (id)
    where not exists (select 1 from public.group_periods p where p.id = wanted.id and p.group_id = p_group)
  ) then
    raise exception 'unknown_period' using errcode = '23514';
  end if;
  return query
    select p.id, p.starts::time, p.ends::time,
      case when l.id is null then 'cancelled' when l.has_started then 'started' else 'full' end
    from public.group_periods p left join public.live_periods(p_group) l on l.id = p.id
    where p.id = any (p_periods)
      and (l.id is null or l.has_started or (select count(*) from public.group_people m where m.period_id = p.id) >= p.capacity)
    order by p.starts;
end $$;

create or replace function public.join_group(p_user uuid, p_group uuid, p_periods uuid[])
returns table (starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  blocked boolean;
begin
  perform 1 from public.groups g where g.id = p_group for update;
  blocked := exists (
    select 1 from public.group_removed r join public.group_periods p on p.id = r.period_id
    where p.group_id = p_group and r.user_id = p_user and r.blocks
  );
  perform public.closed_periods(p_group, p_periods); -- refuses nonsense, also an empty list

  return query
    select p.starts::time, p.ends::time,
      case when c.reason in ('cancelled', 'started') then c.reason when blocked then 'removed' else c.reason end
    from public.group_periods p left join public.closed_periods(p_group, p_periods) c on c.id = p.id
    where p.id = any (p_periods) and (blocked or c.id is not null)
      and not exists (select 1 from public.group_people m where m.period_id = p.id and m.user_id = p_user)
    order by p.starts;
  if found then return; end if;

  insert into public.group_people (period_id, user_id)
  select p.id, p_user from public.group_periods p where p.id = any (p_periods)
  on conflict (period_id, user_id) do nothing;
  delete from public.group_removed r where r.user_id = p_user and r.period_id = any (p_periods);
end $$;

-- Answers 'left' (also when they were already out), 'started', 'cancelled', or 'organizer', who stays in every period.
create or replace function public.leave_group(p_user uuid, p_group uuid, p_period uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  organizer uuid;
begin
  select g.organizer_id into organizer from public.groups g where g.id = p_group for update;
  if organizer = p_user then return 'organizer'; end if;

  delete from public.group_people m using public.live_periods(p_group) l
  where l.id = m.period_id and not l.has_started and m.user_id = p_user and (p_period is null or l.id = p_period);
  if found then return 'left'; end if;
  if exists (
    select 1 from public.group_people m join public.live_periods(p_group) l on l.id = m.period_id
    where m.user_id = p_user and (p_period is null or l.id = p_period)
  ) then
    return 'started';
  end if;
  return case when exists (
    select 1 from public.group_people m join public.group_periods p on p.id = m.period_id
    where p.group_id = p_group and m.user_id = p_user and (p_period is null or p.id = p_period)
  ) then 'cancelled' else 'left' end;
end $$;

-- Answers 'removed' (also the second time), 'started', 'cancelled', 'organizer', who stays in every period, or 'gone' when they left.
create or replace function public.remove_person(p_group uuid, p_place uuid, p_all boolean) returns text
language plpgsql security definer set search_path = '' as $$
declare
  organizer uuid;
  place public.group_people;
begin
  select g.organizer_id into organizer from public.groups g where g.id = p_group for update;
  select m.* into place from public.group_people m join public.group_periods p on p.id = m.period_id
  where m.id = p_place and p.group_id = p_group;
  if not found then
    return case when exists (
      select 1 from public.group_removed r join public.group_periods p on p.id = r.period_id
      where r.id = p_place and p.group_id = p_group
    ) then 'removed' else 'gone' end;
  end if;
  if place.user_id = organizer then return 'organizer'; end if;
  if not exists (select 1 from public.live_periods(p_group) l where l.id = place.period_id) then return 'cancelled'; end if;

  with taken as (
    delete from public.group_people m using public.live_periods(p_group) l
    where l.id = m.period_id and not l.has_started
      and (m.user_id = place.user_id or m.guest_id = place.guest_id)
      and (p_all or m.id = p_place)
    returning m.id, m.period_id, m.user_id, m.guest_id
  )
  insert into public.group_removed (id, period_id, user_id, guest_id)
  select t.id, t.period_id, t.user_id, t.guest_id from taken t;
  return case when found then 'removed' else 'started' end;
end $$;

-- Answers 'added', 'full', 'started', 'cancelled', or 'gone' when there is nobody to add back.
create or replace function public.add_back(p_group uuid, p_removed uuid, p_period uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare
  person public.group_removed;
  refused text;
begin
  perform 1 from public.groups g where g.id = p_group for update;
  select r.* into person from public.group_removed r join public.group_periods p on p.id = r.period_id
  where r.id = p_removed and p.group_id = p_group;
  if not found then return 'gone'; end if;

  select c.reason into refused from public.closed_periods(p_group, array[p_period]) c;
  if not exists (
    select 1 from public.group_people m
    where m.period_id = p_period and (m.user_id = person.user_id or m.guest_id = person.guest_id)
  ) then
    if refused is not null then return refused; end if;
    insert into public.group_people (period_id, user_id, guest_id) values (p_period, person.user_id, person.guest_id);
  elsif refused in ('started', 'cancelled') then
    return refused;
  end if;

  delete from public.group_removed r
  where r.period_id = p_period and (r.user_id = person.user_id or r.guest_id = person.guest_id);
  update public.group_removed r set blocks = false from public.group_periods p
  where p.id = r.period_id and p.group_id = p_group and (r.user_id = person.user_id or r.guest_id = person.guest_id);
  return 'added';
end $$;

-- Sending the first form of a group again also changes nothing once the group was edited or cancelled.
create or replace function public.create_group(
  p_organizer uuid, p_request uuid, p_name text, p_court bigint, p_date date,
  p_skill text, p_fee numeric, p_contact text, p_periods jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  made public.groups;
  new_id uuid;
begin
  -- Before the other checks: a second try must find the group, even if it has started by now
  select * into made from public.groups where organizer_id = p_organizer and request_id = p_request for update;
  if found and public.is_same_group(made, p_name, p_court, p_date, p_skill, p_fee, p_contact, p_periods) then
    return made.id;
  end if;

  if coalesce(jsonb_array_length(p_periods), 0) = 0 then
    raise exception 'no_periods' using errcode = '23514';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_periods) p
    where (p_date + (p ->> 'start')::time) at time zone 'Asia/Bangkok' <= now()
  ) then
    raise exception 'start_passed' using errcode = '23514';
  end if;
  perform 1 from public.courts where id = p_court and not is_hidden for share;
  if not found then raise exception 'court_unavailable' using errcode = '23514'; end if;

  if made.id is null then
    insert into public.groups (organizer_id, request_id, name, court_id, play_date, skill_level, fee, contact)
    values (p_organizer, p_request, p_name, p_court, p_date, p_skill, p_fee, p_contact)
    on conflict (organizer_id, request_id) do nothing
    returning id into new_id;
    if new_id is null then
      -- The same form, sent twice at the same moment
      select * into strict made from public.groups where organizer_id = p_organizer and request_id = p_request for update;
      if public.is_same_group(made, p_name, p_court, p_date, p_skill, p_fee, p_contact, p_periods) then
        return made.id;
      end if;
    end if;
  end if;

  if made.id is not null then
    new_id := made.id;
    -- Joining adds people to a period, so nobody can join while the periods are locked
    perform 1 from public.group_periods where group_id = new_id for update;
    if made.edited_at is not null or made.cancelled_at is not null or exists (
      select 1 from public.group_people g join public.group_periods p on p.id = g.period_id
      where p.group_id = new_id and g.user_id is distinct from p_organizer
    ) or exists (
      select 1 from public.group_removed r join public.group_periods p on p.id = r.period_id where p.group_id = new_id
    ) then
      raise exception 'people_joined' using errcode = '23514', detail = new_id::text;
    end if;
    update public.groups set name = p_name, court_id = p_court, play_date = p_date,
      skill_level = p_skill, fee = p_fee, contact = p_contact where id = new_id;
    delete from public.group_periods where group_id = new_id;
  end if;

  with added as (
    insert into public.group_periods (group_id, starts, ends, courts, capacity)
    select new_id, (p ->> 'start')::time, (p ->> 'end')::time, (p ->> 'courts')::int, (p ->> 'capacity')::int
    from jsonb_array_elements(p_periods) p
    returning id
  )
  insert into public.group_people (period_id, user_id) select id, p_organizer from added;
  return new_id;
end $$;

revoke execute on function
  public.live_periods(uuid), public.cancel_group(uuid),
  public.edit_group(uuid, timestamptz, text, bigint, date, text, numeric, text, jsonb, uuid[])
from public, anon, authenticated;
grant execute on function
  public.cancel_group(uuid), public.edit_group(uuid, timestamptz, text, bigint, date, text, numeric, text, jsonb, uuid[])
to service_role;
