-- Two limits on signing up. The numbers are in lib/signup-limits.ts.

-- Removes username accounts that never confirmed their email, so the username and email are free again.
-- Confirmed accounts, and accounts made in another way (they may have no email at all), are never touched.
create function public.delete_unconfirmed(p_hours int) returns void
language sql security definer set search_path = '' as $$
  delete from auth.users u using public.usernames n
  where n.user_id = u.id and u.email_confirmed_at is null
    and n.created_at <= now() - make_interval(hours => p_hours)
$$;

-- How many emails an address got on the day of sent_at, in Thai time.
alter table public.email_sends add column sent_count int not null default 1;

create function public.thai_day(p_time timestamptz) returns date
language sql stable set search_path = '' as $$ select (p_time at time zone 'Asia/Bangkok')::date $$;

-- True when this address may get an email now. Asking also starts the next 60 seconds and counts for today.
drop function public.take_mail_slot(text);
create function public.take_mail_slot(p_email text, p_per_day int) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.email_sends as s (email) values (p_email)
  on conflict (email) do update set
    sent_at = now(),
    sent_count = case when public.thai_day(s.sent_at) = public.thai_day(now()) then s.sent_count + 1 else 1 end
  where s.sent_at <= now() - interval '60 seconds'
    and (public.thai_day(s.sent_at) <> public.thai_day(now()) or s.sent_count < p_per_day);
  return found;
end $$;

-- The email could not be sent: it does not count, and the person may try again at once.
create function public.return_mail_slot(p_email text) returns void
language sql security definer set search_path = '' as $$
  update public.email_sends
  set sent_count = sent_count - 1,
    -- Stays on the same day, so the count of that day is kept
    sent_at = greatest(sent_at - interval '60 seconds', public.thai_day(sent_at)::timestamp at time zone 'Asia/Bangkok')
  where email = p_email
$$;

-- The same as before, and how many emails the address got today.
drop function public.pending_sign_up(text);
create function public.pending_sign_up(p_browser text)
returns table (id uuid, email text, mail_status text, wait_seconds int, sent_today int, confirmed boolean)
language sql stable security definer set search_path = '' as $$
  select n.id, n.email, n.mail_status,
    greatest(0, ceil(60 - extract(epoch from now() - s.sent_at)))::int,
    case when public.thai_day(s.sent_at) = public.thai_day(now()) then s.sent_count else 0 end,
    u.email_confirmed_at is not null
  from public.usernames n
  left join auth.users u on u.id = n.user_id
  left join public.email_sends s on s.email = n.email
  where p_browser in (n.signup_browser, n.login_browser)
  order by n.opened_at desc
  limit 1
$$;

revoke execute on function
  public.delete_unconfirmed(int), public.thai_day(timestamptz), public.take_mail_slot(text, int),
  public.return_mail_slot(text), public.pending_sign_up(text)
from public, anon, authenticated;
grant execute on function
  public.delete_unconfirmed(int), public.take_mail_slot(text, int),
  public.return_mail_slot(text), public.pending_sign_up(text)
to service_role;
