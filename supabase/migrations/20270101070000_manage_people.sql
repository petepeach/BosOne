-- The organizer adds people by typing a name, takes people out of periods, and adds them back.
-- Like joining, every change locks the group first, so the places can never run over.
-- The web server checks who asks (accessTo in lib/server/group-views.ts) before it calls these functions.

-- A person without an account, known by a typed name. The same one can be in several periods of the group.
create table public.group_guests (
  -- Made by the form. Sending the same form twice adds one person.
  id uuid primary key,
  group_id uuid not null references public.groups (id) on delete cascade,
  -- As long as the name of an account. lib/manage-rules.ts has the same limit.
  name text not null check (btrim(name) <> '' and char_length(name) <= 30)
);
create index on public.group_guests (group_id);

-- A place belongs to a member or to a guest
alter table public.group_people
  alter column user_id drop not null,
  add column guest_id uuid references public.group_guests (id) on delete cascade,
  add check (num_nonnulls(user_id, guest_id) = 1),
  add unique (period_id, guest_id);
create index on public.group_people (guest_id);

-- Who was taken out of which period. Not in group_people, so that everything that counts people or asks
-- who is in a group stays right by itself. The id is the one of the place they had.
create table public.group_removed (
  id uuid primary key,
  period_id uuid not null references public.group_periods (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  guest_id uuid references public.group_guests (id) on delete cascade,
  -- This person cannot join any period of the group. False once the organizer added them back to another one.
  blocks boolean not null default true,
  removed_at timestamptz not null default now(),
  check (num_nonnulls(user_id, guest_id) = 1),
  unique (period_id, user_id),
  unique (period_id, guest_id)
);
create index on public.group_removed (user_id);
create index on public.group_removed (guest_id);

alter table public.group_guests enable row level security;
alter table public.group_removed enable row level security;
revoke all on public.group_guests, public.group_removed from anon, authenticated;
grant select, insert, update, delete on public.group_guests, public.group_removed to service_role;

-- Which of these periods have no room for one more, or have started. Call it with the group locked.
create function public.closed_periods(p_group uuid, p_periods uuid[])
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
    select p.id, p.starts::time, p.ends::time, case when p.has_started then 'started' else 'full' end
    from (
      -- The clock now, not when this began: it may have waited for the lock
      select gp.*, (g.play_date + gp.starts) at time zone 'Asia/Bangkok' <= clock_timestamp() as has_started
      from public.group_periods gp join public.groups g on g.id = gp.group_id
      where gp.id = any (p_periods)
    ) p
    where p.has_started or (select count(*) from public.group_people m where m.period_id = p.id) >= p.capacity
    order by p.starts;
end $$;

-- The same as before, and: someone who was taken out cannot join any period until they are added back.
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
      case when c.reason = 'started' then 'started' when blocked then 'removed' else c.reason end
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

-- Puts a typed name in all of these periods, or in none. Gives the periods that refused; no rows means added.
create function public.add_guest(p_group uuid, p_guest uuid, p_name text, p_periods uuid[])
returns table (starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups g where g.id = p_group for update;
  -- The answer got lost and the form was sent again
  if exists (select 1 from public.group_guests g where g.id = p_guest and g.group_id = p_group) then return; end if;

  return query select c.starts, c.ends, c.reason from public.closed_periods(p_group, p_periods) c;
  if found then return; end if;

  insert into public.group_guests (id, group_id, name) values (p_guest, p_group, p_name);
  insert into public.group_people (period_id, guest_id)
  select p.id, p_guest from public.group_periods p where p.id = any (p_periods);
end $$;

-- Takes the person with this place out of its period, or with p_all out of every period that has not started.
-- Answers 'removed' (also the second time), 'started', 'organizer', who stays in every period, or 'gone' when they left.
create function public.remove_person(p_group uuid, p_place uuid, p_all boolean) returns text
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

  with taken as (
    delete from public.group_people m using public.group_periods p, public.groups g
    where p.id = m.period_id and g.id = p.group_id and g.id = p_group
      and (m.user_id = place.user_id or m.guest_id = place.guest_id)
      and (p_all or m.id = p_place)
      and (g.play_date + p.starts) at time zone 'Asia/Bangkok' > clock_timestamp()
    returning m.id, m.period_id, m.user_id, m.guest_id
  )
  insert into public.group_removed (id, period_id, user_id, guest_id)
  select t.id, t.period_id, t.user_id, t.guest_id from taken t;
  return case when found then 'removed' else 'started' end;
end $$;

-- Puts someone who was taken out in one period, not always the same one. After that they can join the others again.
-- Answers 'added', 'full', 'started', or 'gone' when there is nobody to add back.
create function public.add_back(p_group uuid, p_removed uuid, p_period uuid) returns text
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
  elsif refused = 'started' then
    return refused;
  end if;

  delete from public.group_removed r
  where r.period_id = p_period and (r.user_id = person.user_id or r.guest_id = person.guest_id);
  update public.group_removed r set blocks = false from public.group_periods p
  where p.id = r.period_id and p.group_id = p_group and (r.user_id = person.user_id or r.guest_id = person.guest_id);
  return 'added';
end $$;

-- The same as before, and: sending the form of a group again also changes nothing once the organizer typed a name
-- or took someone out. Before, only other members counted.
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
    if exists (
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
  public.closed_periods(uuid, uuid[]), public.add_guest(uuid, uuid, text, uuid[]),
  public.remove_person(uuid, uuid, boolean), public.add_back(uuid, uuid, uuid)
from public, anon, authenticated;
grant execute on function
  public.add_guest(uuid, uuid, text, uuid[]), public.remove_person(uuid, uuid, boolean), public.add_back(uuid, uuid, uuid)
to service_role;
