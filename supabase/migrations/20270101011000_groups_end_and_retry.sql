-- A period may end at 24:00. It still cannot pass midnight, because it must end after it starts.
alter table public.group_periods drop constraint group_periods_ends_check;

-- The same as before, and: sending a form again after changing it changes the group it already made.
-- This happens when the group was saved but the answer got lost, so the person saw an error and went on typing.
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
      where p.group_id = new_id and g.user_id <> p_organizer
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

-- Whether a saved group is exactly what the form says
create function public.is_same_group(
  made public.groups, p_name text, p_court bigint, p_date date, p_skill text, p_fee numeric, p_contact text, p_periods jsonb
) returns boolean
language sql stable set search_path = '' as $$
  select (made.name, made.court_id, made.play_date, made.skill_level, made.fee, made.contact)
    is not distinct from (p_name, p_court, p_date, p_skill, p_fee, p_contact)
  and (
    select array_agg((starts, ends, courts, capacity)::text order by starts)
    from public.group_periods where group_id = made.id
  ) is not distinct from (
    select array_agg((starts, ends, courts, capacity)::text order by starts)
    from (
      select (p ->> 'start')::time(0) starts, (p ->> 'end')::time(0) ends, (p ->> 'courts')::int courts, (p ->> 'capacity')::int capacity
      from jsonb_array_elements(p_periods) p
    ) sent
  )
$$;
revoke execute on function
  public.is_same_group(public.groups, text, bigint, date, text, numeric, text, jsonb)
from public, anon, authenticated;
