-- Admin can hide a group, such as one with a bad name, and show it again. People in the group still open it.

alter table public.groups add column is_hidden boolean not null default false;

-- Only Admin, also when they do not organize the group. The organizer cannot.
-- Answers 'done' (also the second time), or 'locked' when every period has started or the group is cancelled.
-- It leaves edited_at alone: nothing changed for the people in the group, and a form that is open can still be saved.
create function public.set_group_hidden(p_user uuid, p_group uuid, p_hidden boolean) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform public.lock_managed_group(p_user, p_group);
  if not exists (select 1 from public.profiles p where p.id = p_user and p.is_admin) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if not exists (select 1 from public.live_periods(p_group) l where not l.has_started) then return 'locked'; end if;
  update public.groups set is_hidden = p_hidden where id = p_group;
  return 'done';
end $$;

-- Joining: the same function as before, behind a check. For someone who may not see a hidden group, it does not exist.
-- Who may see it is the same as in accessTo in lib/server/group-views.ts.
alter function public.join_group(uuid, uuid, uuid[]) rename to join_visible_group;

create function public.join_group(p_user uuid, p_group uuid, p_periods uuid[])
returns table (starts time, ends time, reason text)
language plpgsql security definer set search_path = '' as $$
declare
  made public.groups;
begin
  select * into made from public.groups g where g.id = p_group for update;
  if made.is_hidden and made.organizer_id is distinct from p_user
    and not exists (select 1 from public.profiles p where p.id = p_user and p.is_admin)
    and not exists (
      select 1 from public.group_people m join public.group_periods p on p.id = m.period_id
      where p.group_id = p_group and m.user_id = p_user
        -- A cancelled period no longer counts for someone who was taken out of another one
        and (p.cancelled_at is null or not exists (
          select 1 from public.group_removed r join public.group_periods o on o.id = r.period_id
          where o.group_id = p_group and r.user_id = p_user and r.blocks
        ))
    )
  then
    raise exception 'unknown_group' using errcode = '42501';
  end if;
  return query select r.* from public.join_visible_group(p_user, p_group, p_periods) r;
end $$;

revoke execute on function public.join_visible_group(uuid, uuid, uuid[]) from service_role;
revoke execute on function public.join_group(uuid, uuid, uuid[]), public.set_group_hidden(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.join_group(uuid, uuid, uuid[]), public.set_group_hidden(uuid, uuid, boolean) to service_role;
