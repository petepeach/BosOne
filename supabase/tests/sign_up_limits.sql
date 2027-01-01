begin;
select plan(18);

select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array['public.delete_unconfirmed(int)', 'public.return_mail_slot(text)', 'public.pending_sign_up(text)']) f;

-- Accounts that never confirmed: name, hours since signing up, confirmed?
create temp table t (name text, hours numeric, confirmed boolean);
insert into t values ('waiting_old', 24, false), ('waiting_new', 23.9, false), ('confirmed_old', 999, true);
create function pg_temp.sign_up(who text) returns void language plpgsql as $$
declare claim uuid := public.claim_username(who, who || '@example.com', 'browser');
begin
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
  values (gen_random_uuid(), who || '@example.com', jsonb_build_object('username_id', claim), '{"display_name":"Test"}');
end $$;
select pg_temp.sign_up(name) from t;
update auth.users u set email_confirmed_at = now() from t where t.confirmed and u.email = t.name || '@example.com';
update public.usernames n set created_at = now() - t.hours * interval '1 hour' from t where n.username = t.name;
-- Someone who came another way, long ago, and has no confirmed email
insert into auth.users (id, raw_app_meta_data, raw_user_meta_data, created_at)
values (gen_random_uuid(), '{"provider":"custom:line"}', '{"name":"other"}', now() - interval '1 year');

select public.delete_unconfirmed(24);
select results_eq($$select username from public.usernames where username in (select name from t) order by 1$$,
  $$values ('confirmed_old'), ('waiting_new')$$, 'only the old account that never confirmed is removed');
select results_eq(
  $$select coalesce(email, raw_user_meta_data ->> 'name')::text from auth.users
    where email in (select name || '@example.com' from t) or raw_user_meta_data ->> 'name' = 'other' order by 1$$,
  $$values ('confirmed_old@example.com'), ('other'), ('waiting_new@example.com')$$,
  'confirmed accounts and accounts made in another way stay');
select is((select count(*)::int from public.profiles p join auth.users u on u.id = p.id where u.email = 'confirmed_old@example.com'), 1,
  'the confirmed account keeps its profile');
select lives_ok($$select pg_temp.sign_up('waiting_old')$$, 'the username and email can be used again');

-- Emails for each address
create function pg_temp.ask() returns boolean language plpgsql as $$
begin
  -- A minute later, still today
  update public.email_sends set sent_at = greatest(now() - interval '61 seconds',
    (now() at time zone 'Asia/Bangkok')::date::timestamp at time zone 'Asia/Bangkok') where email = 'm@example.com';
  return public.take_mail_slot('m@example.com', 10);
end $$;
create temp table asked as select n, pg_temp.ask() as ok from generate_series(1, 11) n;
-- The first minute after midnight cannot fit this test
select is((select count(*)::int from asked where ok), 10, 'ten emails a day');
select is((select ok from asked where n = 11), false, 'not the eleventh');
select is(public.take_mail_slot('someone@example.com', 10), true, 'other addresses are not affected');
insert into public.usernames (username, email, signup_browser) values ('mailed', 'm@example.com', 'full-browser');
select is((select sent_today from public.pending_sign_up('full-browser')), 10, 'the page knows how many were sent today');
select public.return_mail_slot('m@example.com');
select is(pg_temp.ask(), true, 'an email that failed does not count');
select is(pg_temp.ask(), false, 'and only that one');
update public.email_sends set sent_at = now() - interval '1 day' where email = 'm@example.com';
select is((select sent_today from public.pending_sign_up('full-browser')), 0, 'a new day starts at zero');
select is(public.take_mail_slot('m@example.com', 10), true, 'and emails are sent again');

select * from finish();
rollback;
