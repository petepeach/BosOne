-- Admin adds, changes, hides and shows courts.

-- The development team makes someone Admin, see README.md. There is no screen for it.
alter table public.profiles add column is_admin boolean not null default false;

-- The same as before, and whether the person is Admin.
drop function public.session_member(text);
create function public.session_member(p_token_hash text)
returns table (id uuid, display_name text, username text, is_admin boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, n.username, p.is_admin
  from public.sessions s
  join public.profiles p on p.id = s.user_id
  left join public.usernames n on n.user_id = s.user_id
  where s.token_hash = p_token_hash and s.expires_at > now()
$$;

-- The web server may read all courts, for the Admin pages. It changes them only through the functions below,
-- which check again that the person is Admin.
grant select on public.courts to service_role;

-- How court names are compared: capitals and extra spaces do not matter.
create function public.plain_name(p_name text) returns text
language sql immutable set search_path = '' as $$
  select lower(btrim(regexp_replace(normalize(p_name, NFKC), '\s+', ' ', 'g')))
$$;

-- Adds a court (p_id is empty) or changes one, and returns its id.
-- lib/court-form.ts turns what was typed into the phone and hours formats that are checked here.
create function public.save_court(
  p_admin uuid, p_id bigint, p_name text, p_district text, p_address text, p_checked_on date,
  p_phone text, p_opening_hours text, p_price text, p_latitude double precision, p_longitude double precision,
  p_same_name_ok boolean
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  hours constant text := '([01]\d|2[0-3]):[0-5]\d–(([01]\d|2[0-3]):[0-5]\d|24:00)';
  days constant text := '(จ|อ|พ|พฤ|ศ|ส|อา)\.(-(จ|อ|พ|พฤ|ศ|ส|อา)\.)?';
  saved bigint;
begin
  if not exists (select 1 from public.profiles where id = p_admin and is_admin) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_checked_on > public.thai_day(now()) then
    raise exception 'future_date' using errcode = '23514';
  end if;
  if p_phone !~ '^(02-\d{3}-\d{4}|0[689]\d-\d{3}-\d{4})$' then
    raise exception 'bad_phone' using errcode = '23514';
  end if;
  if p_opening_hours !~ format('^(%1$s|%2$s %1$s(, %2$s %1$s)*)$', hours, days) then
    raise exception 'bad_hours' using errcode = '23514';
  end if;
  if not coalesce(p_same_name_ok, false) and exists (
    select 1 from public.courts
    where district = p_district and public.plain_name(name) = public.plain_name(p_name) and id is distinct from p_id
  ) then
    raise exception 'same_name' using errcode = '23505';
  end if;

  if p_id is null then
    insert into public.courts
      (name, district, address, checked_on, phone, opening_hours, price, latitude, longitude)
    values
      (p_name, p_district, p_address, p_checked_on, p_phone, p_opening_hours, p_price, p_latitude, p_longitude)
    returning id into saved;
  else
    update public.courts set
      name = p_name, district = p_district, address = p_address, checked_on = p_checked_on, phone = p_phone,
      opening_hours = p_opening_hours, price = p_price, latitude = p_latitude, longitude = p_longitude
    where id = p_id
    returning id into saved;
    if saved is null then raise exception 'no_court' using errcode = 'P0002'; end if;
  end if;
  return saved;
end $$;

-- Hides a court from everyone but Admin, or shows it again. Nothing is ever deleted.
create function public.set_court_hidden(p_admin uuid, p_id bigint, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.profiles where id = p_admin and is_admin) then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  update public.courts set is_hidden = p_hidden where id = p_id;
  if not found then raise exception 'no_court' using errcode = 'P0002'; end if;
end $$;

revoke execute on function
  public.session_member(text), public.plain_name(text),
  public.save_court(uuid, bigint, text, text, text, date, text, text, text, double precision, double precision, boolean),
  public.set_court_hidden(uuid, bigint, boolean)
from public, anon, authenticated;
grant execute on function
  public.session_member(text),
  public.save_court(uuid, bigint, text, text, text, date, text, text, text, double precision, double precision, boolean),
  public.set_court_hidden(uuid, bigint, boolean)
to service_role;
