-- The organizer adds, removes and adds back people. Many people at the same moment are in e2e/manage-rules.spec.ts.
begin;
select plan(60);

insert into public.usernames (username, email, signup_browser)
select 'manage' || n, 'manage' || n || '@example.com', 'test' from generate_series(0, 4) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000d' || n)::uuid, 'manage' || n || '@example.com',
  jsonb_build_object('username_id', (select id from public.usernames where username = 'manage' || n)),
  jsonb_build_object('display_name', 'Test')
from generate_series(0, 4) n;
insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-0000000000d' || n)::uuid, 'Test' from generate_series(0, 4) n
on conflict do nothing;
insert into public.courts (name, district, address, checked_on) values ('test manage', 'พระนคร', 'test', '2026-01-01');

create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000d' || n)::uuid $$;
-- A group of person 0. Each period is [start, end, capacity].
create function pg_temp.make(days int, periods text[][]) returns uuid language plpgsql as $$
declare g uuid; p uuid; i int;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date)
  values (pg_temp.who(0), gen_random_uuid(), 'Test', (select id from public.courts where name = 'test manage'),
    (now() at time zone 'Asia/Bangkok')::date + days) returning id into g;
  for i in 1 .. array_length(periods, 1) loop
    insert into public.group_periods (group_id, starts, ends, courts, capacity)
    values (g, periods[i][1]::time, periods[i][2]::time, 1, periods[i][3]::int) returning id into p;
    insert into public.group_people (period_id, user_id) values (p, pg_temp.who(0));
  end loop;
  return g;
end $$;
create temp table t (name text primary key, id uuid);
insert into t values
  ('two', pg_temp.make(1, array[['19:00', '20:00', '3'], ['20:00', '22:00', '4']])),
  ('one', pg_temp.make(1, array[['19:00', '20:00', '2']])),
  ('three', pg_temp.make(1, array[['18:00', '19:00', '9'], ['19:00', '20:00', '9'], ['20:00', '21:00', '9']])),
  ('half', pg_temp.make(0, array[['00:00', '23:59:58', '9'], ['23:59:58', '23:59:59', '9']])),
  ('past', pg_temp.make(-1, array[['19:00', '20:00', '9']]));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
create function pg_temp.p(n text, nth int) returns uuid language sql as $$
  select id from public.group_periods where group_id = pg_temp.g(n) order by starts offset nth - 1 limit 1 $$;
create function pg_temp.ps(n text, nths int[]) returns uuid[] language sql as $$
  select coalesce(array_agg(pg_temp.p(n, x)), '{}') from unnest(nths) x $$;
-- A guest is written as a number from 10
create function pg_temp.guest(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.join(who int, n text, variadic nths int[]) returns text language sql as $$
  select coalesce(string_agg(to_char(starts, 'HH24:MI') || ' ' || reason, ', '), '')
  from public.join_group(pg_temp.who(who), pg_temp.g(n), pg_temp.ps(n, nths)) $$;
create function pg_temp.add(guest int, n text, variadic nths int[]) returns text language sql as $$
  select coalesce(string_agg(to_char(starts, 'HH24:MI') || ' ' || reason, ', '), '')
  from public.add_guest(pg_temp.g(n), pg_temp.guest(guest), 'Guest', pg_temp.ps(n, nths)) $$;
-- Places someone has, or had before they were taken out
create function pg_temp.place(who int, n text, nth int) returns uuid language sql as $$
  select id from public.group_people where period_id = pg_temp.p(n, nth) and (user_id is null) = (who >= 10)
    and coalesce(user_id, guest_id) = case when who >= 10 then pg_temp.guest(who) else pg_temp.who(who) end $$;
create function pg_temp.was(who int, n text, nth int) returns uuid language sql as $$
  select id from public.group_removed where period_id = pg_temp.p(n, nth) and (user_id is null) = (who >= 10)
    and coalesce(user_id, guest_id) = case when who >= 10 then pg_temp.guest(who) else pg_temp.who(who) end $$;
create function pg_temp.remove(who int, n text, nth int, every boolean default false) returns text language sql as $$
  select public.remove_person(pg_temp.g(n), pg_temp.place(who, n, nth), every) $$;
create function pg_temp.back(who int, n text, was_in int, nth int) returns text language sql as $$
  select public.add_back(pg_temp.g(n), pg_temp.was(who, n, was_in), pg_temp.p(n, nth)) $$;
-- How many are in each period, with * where this person is, - where they were taken out, and ( ) when that no longer blocks them
create function pg_temp.state(who int, n text) returns text language sql as $$
  select string_agg((select count(*) from public.group_people m where m.period_id = p.id)
    || case when pg_temp.place(who, n, nth::int) is not null then '*' else '' end
    || coalesce((select case when r.blocks then '-' else '(-)' end from public.group_removed r where r.id = pg_temp.was(who, n, nth::int)), ''), ' ' order by nth)
  from (select id, row_number() over (order by starts) nth from public.group_periods where group_id = pg_temp.g(n)) p $$;

select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r, unnest(array['public.closed_periods(uuid,uuid[])',
  'public.add_guest(uuid,uuid,text,uuid[])', 'public.remove_person(uuid,uuid,boolean)', 'public.add_back(uuid,uuid,uuid)']) f;
select ok(not has_function_privilege('service_role', f, 'execute'), 'the server cannot run ' || f || ', which does not ask who it is for')
from unnest(array['public.add_guest(uuid,uuid,text,uuid[])', 'public.remove_person(uuid,uuid,boolean)', 'public.add_back(uuid,uuid,uuid)']) f;
select ok(not has_table_privilege(r, x, 'select, insert, update, delete'), r || ' cannot touch ' || x)
from unnest(array['anon', 'authenticated']) r, unnest(array['public.group_guests', 'public.group_removed']) x;
select ok(bool_and(relrowsecurity), 'row level security is on') from pg_class where oid in ('public.group_guests'::regclass, 'public.group_removed'::regclass);

-- Adding
select is(pg_temp.add(10, 'two', 1, 2), '', 'AC-GS-029-1: adds a name to two periods');
select is(pg_temp.state(10, 'two'), '2* 2*', 'AC-GS-014-1, 029-1: one place in each');
select is(pg_temp.add(10, 'two', 1, 2) || pg_temp.state(10, 'two'), '2* 2*', 'the same form sent twice adds one person');
select is(pg_temp.add(11, 'two', 1) || pg_temp.state(11, 'two'), '3* 2', 'AC-GS-014-3: the same name can be added again');
select is(pg_temp.add(12, 'two', 1, 2), '19:00 full', 'AC-GS-017-1, 029-3: no room in one');
select is(pg_temp.state(12, 'two'), '3 2', 'so the name is in neither');
select is(pg_temp.add(12, 'two', 2), '', 'AC-GS-029-3: the period with room takes it');
select is(pg_temp.join(1, 'two', 1), '19:00 full', 'AC-GS-017-2: typed names take places, so a member cannot join');
select throws_ok($$select public.add_guest(pg_temp.g('two'), pg_temp.guest(13), 'Guest', '{}')$$, '23514', 'no_periods', 'AC-GS-029-2: no periods');
select throws_ok($$select public.add_guest(pg_temp.g('two'), pg_temp.guest(13), 'Guest', array[pg_temp.p('one', 1)])$$,
  '23514', 'unknown_period', 'a period of another group');
select throws_ok(format('select public.add_guest(pg_temp.g(%L), pg_temp.guest(13), %L, pg_temp.ps(%L, %L))', 'three', x, 'three', '{1}'),
  '23514', null, 'AC-GS-014-2, 014-4: refuses the name "' || x || '"') from unnest(array['', '  ', repeat('ก', 31)]) x;
select lives_ok(format('select public.add_guest(pg_temp.g(%L), pg_temp.guest(14), %L, pg_temp.ps(%L, %L))', 'three', repeat('ก', 30), 'three', '{1}'),
  'AC-GS-014-4: 30 letters are fine');
select is(pg_temp.add(15, 'half', 1, 2) || ' / ' || pg_temp.add(15, 'past', 1), '00:00 started / 19:00 started', 'AC-GS-021-3, 029-7: not after the start');

-- Removing
select is(pg_temp.join(1, 'three', 1, 2, 3), '', 'a member joins three periods');
select is(pg_temp.remove(1, 'three', 1), 'removed', 'AC-GS-029-4: out of one period');
select is(pg_temp.state(1, 'three'), '2- 2* 2*', 'AC-GS-015-2, 029-4: the place is free and the others stay');
select is(pg_temp.join(1, 'three', 1), '18:00 removed', 'AC-GS-010-7: cannot join again');
select is(public.leave_group(pg_temp.who(1), pg_temp.g('three'), pg_temp.p('three', 2)), 'left', 'can still leave the others');
select is(pg_temp.join(1, 'three', 2, 3), '19:00 removed', 'AC-GS-029-4: and cannot join those again either');
select is(public.remove_person(pg_temp.g('three'), pg_temp.was(1, 'three', 1), false), 'removed', 'removing twice is fine');
select is(pg_temp.back(1, 'three', 1, 2) || ' ' || pg_temp.state(1, 'three'), 'added 2(-) 2* 2*', 'AC-GS-029-6: back in another period');
select is(pg_temp.join(1, 'three', 1) || pg_temp.state(1, 'three'), '3* 2* 2*', 'AC-GS-029-6: and can join the others again, which clears it');
select is(pg_temp.remove(1, 'three', 2, true) || ' ' || pg_temp.state(1, 'three'), 'removed 2- 1- 1-', 'AC-GS-029-5: out of every period');
select is(pg_temp.back(1, 'three', 3, 3) || ' ' || pg_temp.state(1, 'three'), 'added 2(-) 1(-) 2*', 'AC-GS-016-1: back in one');
select is(pg_temp.remove(1, 'three', 3) || ' ' || pg_temp.join(1, 'three', 1), 'removed 18:00 removed', 'taken out again, so blocked again');
select is(pg_temp.remove(0, 'three', 1) || ' ' || pg_temp.remove(0, 'three', 1, true), 'organizer organizer', 'AC-GS-015-5: never the organizer');
select is(pg_temp.state(0, 'three'), '2* 1* 1*', 'AC-GS-015-5: who is still in every period');
select is(public.remove_person(pg_temp.g('one'), pg_temp.place(10, 'two', 1), true), 'gone', 'a place in another group');
select is(pg_temp.state(10, 'two'), '3* 3*', 'which changes nothing');
select is(pg_temp.remove(10, 'two', 1, true) || ' ' || pg_temp.state(10, 'two'), 'removed 2- 2-', 'AC-GS-015-6: a typed name too');

-- Adding back
select is(pg_temp.join(2, 'two', 1) || pg_temp.back(10, 'two', 1, 1), 'full', 'AC-GS-016-2: no room to add back');
select is(pg_temp.back(10, 'two', 1, 2) || ' ' || pg_temp.state(10, 'two'), 'added 3(-) 3*', 'the other period has room');
select is(public.add_back(pg_temp.g('one'), pg_temp.was(10, 'two', 1), pg_temp.p('one', 1)), 'gone', 'someone of another group');
select throws_ok($$select public.add_back(pg_temp.g('two'), pg_temp.was(10, 'two', 1), pg_temp.p('one', 1))$$, '23514', 'unknown_period', 'into a period of another group');

-- A period that has started
insert into public.group_people (period_id, user_id) select pg_temp.p('half', x), pg_temp.who(3) from generate_series(1, 2) x;
select is(pg_temp.remove(3, 'half', 1), 'started', 'AC-GS-029-7: nobody leaves a period that started');
select is(pg_temp.remove(3, 'half', 1, true) || ' ' || pg_temp.state(3, 'half'), 'removed 2* 1-', '"every period" means those that have not started');
select is(pg_temp.back(3, 'half', 2, 1) || ' ' || pg_temp.back(3, 'half', 2, 2), 'started added', 'AC-GS-029-7: and nobody is added back to it');

-- Accounts and the form that made the group
select lives_ok($$delete from public.group_people where user_id = pg_temp.who(1); delete from public.profiles where id = pg_temp.who(1)$$,
  'someone who was only taken out can still delete their account');
update public.groups set request_id = pg_temp.guest(99) where id = pg_temp.g('one');
select is(pg_temp.add(16, 'one', 1), '', 'a typed name is the only other person');
select throws_ok($$select public.create_group(pg_temp.who(0), pg_temp.guest(99), 'Changed', (select id from public.courts where name = 'test manage'),
  (now() at time zone 'Asia/Bangkok')::date + 1, null, null, null, '[{"start": "19:00", "end": "20:00", "courts": 1, "capacity": 2}]')$$,
  '23514', 'people_joined', 'sending the form again cannot drop a typed name');
select is(pg_temp.remove(16, 'one', 1), 'removed', 'nor');
select throws_ok($$select public.create_group(pg_temp.who(0), pg_temp.guest(99), 'Changed', (select id from public.courts where name = 'test manage'),
  (now() at time zone 'Asia/Bangkok')::date + 1, null, null, null, '[{"start": "19:00", "end": "20:00", "courts": 1, "capacity": 2}]')$$,
  '23514', 'people_joined', 'who was taken out');

select * from finish();
rollback;
