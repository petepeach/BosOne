-- Joining and leaving periods of a group. The web server takes p_user from the login, never from what was sent.
-- Both lock the group first, so changes to one group happen one after another and the last place goes to one person.
-- Anything else that changes the people, places or times of a group must lock its row in public.groups first too.

-- Puts a member in all of these periods, or in none. Gives the periods that refused, with the reason; no rows means joined.
-- A period the member is already in counts as done, so sending the same thing again changes nothing.
create function public.join_group(p_user uuid, p_group uuid, p_periods uuid[])
returns table (starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.groups g where g.id = p_group for update;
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
    select p.starts::time, p.ends::time, case when p.has_started then 'started' else 'full' end
    from (
      -- The clock now, not when this began: it may have waited for the lock
      select gp.*, (g.play_date + gp.starts) at time zone 'Asia/Bangkok' <= clock_timestamp() as has_started
      from public.group_periods gp join public.groups g on g.id = gp.group_id
      where gp.id = any (p_periods)
    ) p
    where not exists (select 1 from public.group_people m where m.period_id = p.id and m.user_id = p_user)
      and (p.has_started or (select count(*) from public.group_people m where m.period_id = p.id) >= p.capacity)
    order by p.starts;
  if found then return; end if;

  insert into public.group_people (period_id, user_id)
  select p.id, p_user from public.group_periods p where p.id = any (p_periods)
  on conflict (period_id, user_id) do nothing;
end $$;

-- Takes a member out of one period, or without p_period out of every period that has not started.
-- Answers 'left' (also when they were already out), 'started', or 'organizer', who stays in every period.
create function public.leave_group(p_user uuid, p_group uuid, p_period uuid default null) returns text
language plpgsql security definer set search_path = '' as $$
declare
  organizer uuid;
begin
  select g.organizer_id into organizer from public.groups g where g.id = p_group for update;
  if organizer = p_user then return 'organizer'; end if;

  delete from public.group_people m using public.group_periods p, public.groups g
  where p.id = m.period_id and g.id = p.group_id and g.id = p_group and m.user_id = p_user
    and (p_period is null or p.id = p_period)
    and (g.play_date + p.starts) at time zone 'Asia/Bangkok' > clock_timestamp();
  if not found and exists (
    select 1 from public.group_people m join public.group_periods p on p.id = m.period_id
    where p.group_id = p_group and m.user_id = p_user and (p_period is null or p.id = p_period)
  ) then
    return 'started';
  end if;
  return 'left';
end $$;

revoke execute on function public.join_group(uuid, uuid, uuid[]), public.leave_group(uuid, uuid, uuid)
from public, anon, authenticated;
grant execute on function public.join_group(uuid, uuid, uuid[]), public.leave_group(uuid, uuid, uuid) to service_role;
