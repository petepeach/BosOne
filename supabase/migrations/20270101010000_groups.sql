-- Groups that play together on one day, in one or more periods.
-- Only the web server (service_role) reads or writes these tables. Browsers get nothing.
-- groups.contact is for people in the group and Admin only. Never send it to anyone else.

create extension if not exists btree_gist with schema extensions;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references public.profiles (id),
  -- Made by the form. Sending the same form twice gives one group.
  request_id uuid not null,
  name text not null check (btrim(name) <> '' and char_length(name) <= 60),
  court_id bigint not null references public.courts (id),
  -- Day and times in Thailand. Every period is on this day.
  play_date date not null,
  skill_level text check (skill_level in ('มือใหม่', 'พอเล่นได้', 'กลาง', 'เก่ง', 'ทุกระดับ')),
  -- Baht for one person, the same in every period
  fee numeric(8, 2) check (fee >= 0),
  contact text check (btrim(contact) <> '' and char_length(contact) <= 200),
  created_at timestamptz not null default now(),
  unique (organizer_id, request_id)
);
create index on public.groups (court_id);
create index on public.groups (play_date);

create table public.group_periods (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  starts time(0) not null,
  ends time(0) not null check (ends < '24:00'),
  courts int not null check (courts between 1 and 999),
  -- The organizer is one of them
  capacity int not null check (capacity between 2 and 100),
  check (ends > starts),
  -- Periods of a group may touch, but not overlap
  constraint group_periods_no_overlap exclude using gist (
    group_id with =,
    int4range(extract(epoch from starts)::int, extract(epoch from ends)::int) with &&
  )
);

-- Who is in each period. The organizer is in all of them.
create table public.group_people (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.group_periods (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  joined_at timestamptz not null default now(),
  unique (period_id, user_id)
);
create index on public.group_people (user_id);

alter table public.groups enable row level security;
alter table public.group_periods enable row level security;
alter table public.group_people enable row level security;
revoke all on public.groups, public.group_periods, public.group_people from anon, authenticated;
grant select, insert, update, delete on public.groups, public.group_periods, public.group_people to service_role;
-- The organizer's page shows the name of the court, also when it was hidden later
grant select on public.courts to service_role;

-- All periods of a group together have at most 100 places.
create function public.check_group_places() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- One change at a time for each group, so two changes cannot pass the check together
  perform 1 from public.groups where id in (select group_id from changed) order by id for update;
  if exists (
    select 1 from public.group_periods
    where group_id in (select group_id from changed)
    group by group_id having sum(capacity) > 100
  ) then
    raise exception 'too_many_places' using errcode = '23514';
  end if;
  return null;
end $$;
create trigger check_places_on_insert after insert on public.group_periods
referencing new table as changed for each statement execute function public.check_group_places();
create trigger check_places_on_update after update on public.group_periods
referencing new table as changed for each statement execute function public.check_group_places();

-- Creates a group with its periods and puts the organizer in each one, all or nothing.
-- p_periods: [{"start": "19:00", "end": "20:00", "courts": 3, "capacity": 20}]
create function public.create_group(
  p_organizer uuid, p_request uuid, p_name text, p_court bigint, p_date date,
  p_skill text, p_fee numeric, p_contact text, p_periods jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  new_id uuid;
begin
  -- Before the other checks: a second try must find the group, even if it has started by now
  select id into new_id from public.groups where organizer_id = p_organizer and request_id = p_request;
  if found then return new_id; end if;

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

  insert into public.groups (organizer_id, request_id, name, court_id, play_date, skill_level, fee, contact)
  values (p_organizer, p_request, p_name, p_court, p_date, p_skill, p_fee, p_contact)
  on conflict (organizer_id, request_id) do nothing
  returning id into new_id;
  if new_id is null then
    -- The same form, sent twice at the same moment
    select id into strict new_id from public.groups where organizer_id = p_organizer and request_id = p_request;
    return new_id;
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
  public.check_group_places(), public.create_group(uuid, uuid, text, bigint, date, text, numeric, text, jsonb)
from public, anon, authenticated;
grant execute on function
  public.create_group(uuid, uuid, text, bigint, date, text, numeric, text, jsonb)
to service_role;
