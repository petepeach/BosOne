-- Hiding a group: only Admin, and nobody outside a hidden group can join it.
begin;
select plan(36);

-- 0 organizes, 1 is in it, 2 is a member outside, 3 is Admin, 4 was taken out, 5 is in a cancelled period
insert into public.usernames (username, email, signup_browser)
select 'hide' || n, 'hide' || n || '@example.com', 'test' from generate_series(0, 5) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'hide' || n || '@example.com',
  jsonb_build_object('username_id', (select id from public.usernames where username = 'hide' || n)), jsonb_build_object('display_name', 'Test')
from generate_series(0, 5) n;
insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'Test' from generate_series(0, 5) n
on conflict do nothing;
insert into public.courts (name, district, address, checked_on) values ('test hide', 'พระนคร', 'test', '2026-01-01');
create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000e' || n)::uuid $$;
update public.profiles set is_admin = true where id = pg_temp.who(3);

-- Three periods with the organizer in them. The last one is cancelled.
create function pg_temp.make(days int) returns uuid language plpgsql as $$
declare g uuid;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date)
  values (pg_temp.who(0), gen_random_uuid(), 'Test', (select id from public.courts where name = 'test hide'), (now() at time zone 'Asia/Bangkok')::date + days)
  returning id into g;
  insert into public.group_periods (group_id, starts, ends, courts, capacity, cancelled_at)
  values (g, '19:00', '20:00', 1, 9, null), (g, '20:00', '21:00', 1, 9, null), (g, '21:00', '22:00', 1, 9, now());
  insert into public.group_people (period_id, user_id) select id, pg_temp.who(0) from public.group_periods where group_id = g;
  return g;
end $$;
create temp table t (name text primary key, id uuid);
insert into t values ('ours', pg_temp.make(1)), ('past', pg_temp.make(-1)), ('gone', pg_temp.make(1));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
create function pg_temp.p(nth int) returns uuid language sql as $$
  select id from public.group_periods where group_id = pg_temp.g('ours') order by starts offset nth - 1 limit 1 $$;
create function pg_temp.hide(who int, n text, yes boolean default true) returns text language sql as $$
  select public.set_group_hidden(pg_temp.who(who), pg_temp.g(n), yes) $$;
create function pg_temp.hidden(n text) returns boolean language sql as $$ select is_hidden from public.groups where id = pg_temp.g(n) $$;
create function pg_temp.join(who int, nth int default 2) returns text language sql as $$
  select coalesce(string_agg(reason, ','), 'joined') from public.join_group(pg_temp.who(who), pg_temp.g('ours'), array[pg_temp.p(nth)]) $$;
create function pg_temp.places(who int) returns int language sql as $$
  select count(*)::int from public.group_people m join public.group_periods p on p.id = m.period_id where p.group_id = pg_temp.g('ours') and m.user_id = pg_temp.who(who) $$;
insert into public.group_people (period_id, user_id) values (pg_temp.p(1), pg_temp.who(1)), (pg_temp.p(3), pg_temp.who(4)), (pg_temp.p(3), pg_temp.who(5));
insert into public.group_removed (id, period_id, user_id) values (gen_random_uuid(), pg_temp.p(1), pg_temp.who(4));

-- Who can call what
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r, unnest(array['public.set_group_hidden(uuid,uuid,boolean)', 'public.join_group(uuid,uuid,uuid[])', 'public.join_visible_group(uuid,uuid,uuid[])']) f;
select ok(has_function_privilege('service_role', f, 'execute'), 'the server can run ' || f)
from unnest(array['public.set_group_hidden(uuid,uuid,boolean)', 'public.join_group(uuid,uuid,uuid[])']) f;
select ok(not has_function_privilege('service_role', 'public.join_visible_group(uuid,uuid,uuid[])', 'execute'), 'the server cannot join around the check');
select is(pg_temp.hidden('ours'), false, 'a new group is not hidden');

-- Only Admin
select throws_ok(format('select pg_temp.hide(%s, ''ours'')', n), '42501', 'not_allowed', 'AC-GS-023-2: ' || who || ' cannot hide')
from (values (0, 'the organizer'), (1, 'a player'), (2, 'a member outside')) x (n, who);
select throws_ok('select public.set_group_hidden(null, pg_temp.g(''ours''), true)', '42501', 'not_allowed', 'AC-GS-023-2: nobody in particular cannot hide');
select throws_ok('select public.set_group_hidden(pg_temp.who(3), gen_random_uuid(), true)', '42501', 'not_allowed', 'a group that does not exist');
select is(pg_temp.hidden('ours'), false, 'AC-GS-023-2: and nothing changed');
select is(pg_temp.hide(3, 'ours'), 'done', 'AC-GS-023-1: Admin hides the group of someone else');
select is(pg_temp.hide(3, 'ours'), 'done', 'twice is fine');
select is(pg_temp.hidden('ours'), true, 'AC-GS-023-1: it is hidden');
select is((select edited_at from public.groups where id = pg_temp.g('ours')), null, 'the people in it see no change');
select throws_ok('select pg_temp.hide(0, ''ours'', false)', '42501', 'not_allowed', 'AC-GS-023-2: the organizer cannot show it again');

-- Joining a hidden group
select throws_ok(format('select pg_temp.join(%s)', n), '42501', 'unknown_group', 'AC-GS-023-1: ' || who || ' cannot join')
from (values (2, 'a member outside'), (4, 'someone who was taken out, with only a cancelled period left')) x (n, who);
select throws_ok('select public.join_group(null, pg_temp.g(''ours''), array[pg_temp.p(2)])', '42501', 'unknown_group', 'nobody in particular cannot join');
select is(pg_temp.places(2), 0, 'AC-GS-023-1: and has no place');
select is(pg_temp.join(1), 'joined', 'AC-GS-023-3: a player joins another period');
select is(pg_temp.join(5), 'joined', 'AC-GS-023-3: also when their own period was cancelled');
select is(pg_temp.join(3), 'joined', 'Admin joins');
select is(public.leave_group(pg_temp.who(1), pg_temp.g('ours')), 'left', 'a player leaves every period');
select throws_ok('select pg_temp.join(1)', '42501', 'unknown_group', 'and is outside from then on');

-- Showing it again
select is(pg_temp.hide(3, 'ours', false), 'done', 'AC-GS-023-4: Admin shows it again');
select is(pg_temp.join(2), 'joined', 'AC-GS-023-4: everyone can join again');
select is(pg_temp.join(4), 'removed', 'who was taken out still cannot');

-- Only for reading
select is(pg_temp.hide(3, 'past'), 'locked', 'not when every period has started');
update public.groups set cancelled_at = now() where id = pg_temp.g('gone');
select is(pg_temp.hide(3, 'gone'), 'locked', 'not when the group is cancelled');
update public.profiles set is_admin = false where id = pg_temp.who(3);
select throws_ok('select pg_temp.hide(3, ''ours'')', '42501', 'not_allowed', 'not any more, once the rights are gone');
select * from finish();
rollback;
