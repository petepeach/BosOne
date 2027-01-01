-- Rules of a group and its periods, and who may use them. Run with: npm run test:db
begin;
select plan(55);

insert into auth.users (id, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000a1', '{"provider":"custom:line"}');
insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000a1', 'Test');
insert into public.courts (name, district, address, checked_on, is_hidden)
values ('test shown', 'พระนคร', 'test', '2026-01-01', false), ('test hidden', 'พระนคร', 'test', '2026-01-01', true);

create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.make(
  periods jsonb, request uuid default gen_random_uuid(), name text default 'Test', day date default pg_temp.today() + 1,
  court text default 'test shown', skill text default null, fee numeric default null
) returns uuid language sql as $$
  select public.create_group('00000000-0000-0000-0000-0000000000a1', request, name,
    (select id from public.courts c where c.name = court), day, skill, fee, 'LINE: test', periods)
$$;
create function pg_temp.period(s text, e text, courts int, capacity int) returns jsonb language sql as $$
  select jsonb_build_object('start', s, 'end', e, 'courts', courts, 'capacity', capacity)
$$;
create function pg_temp.two(e1 text, s2 text, capacity1 int, capacity2 int) returns jsonb language sql as $$
  select jsonb_build_array(pg_temp.period('19:00', e1, 3, capacity1), pg_temp.period(s2, '22:00', 7, capacity2))
$$;

-- Nobody but the server reaches the tables or functions
select is(
  (select count(*)::int from unnest(array['anon', 'authenticated']) r,
    unnest(array['groups', 'group_periods', 'group_people']) t, unnest(array['select', 'insert', 'update', 'delete']) p
   where has_table_privilege(r, 'public.' || t, p)), 0, 'guests and members cannot use any group table directly');
select is(
  (select count(*)::int from pg_class where relnamespace = 'public'::regnamespace
    and relname in ('groups', 'group_periods', 'group_people') and relrowsecurity), 3, 'row security is on');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array['public.create_group(uuid,uuid,text,bigint,date,text,numeric,text,jsonb)', 'public.check_group_places()',
    'public.is_same_group(public.groups,text,bigint,date,text,numeric,text,jsonb)']) f;
set local role anon;
select throws_ok($$select contact from public.groups$$, '42501', null, 'AC-GS-005-2: a guest cannot read contacts');
select throws_ok(
  $$select public.create_group('00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'x', 1, '2099-01-01', null, null, null, '[]')$$,
  '42501', null, 'AC-GS-002-2: a guest cannot create a group');
set local role authenticated;
select throws_ok($$select contact from public.groups$$, '42501', null, 'AC-GS-005-2: a member cannot read contacts directly');
select throws_ok($$select user_id from public.group_people$$, '42501', null, 'a member cannot read the people directly');
set local role service_role;
select lives_ok($$select g.contact, c.name, p.capacity, m.user_id from public.groups g join public.courts c on c.id = g.court_id
  join public.group_periods p on p.group_id = g.id join public.group_people m on m.period_id = p.id$$, 'the server reads groups with their court');
select throws_ok($$select public.create_group('00000000-0000-0000-0000-0000000000a1', gen_random_uuid(), 'x', 1, '2099-01-01', null, null, null, '[]')$$,
  '23514', 'no_periods', 'the server may run create_group');
reset role;

-- A group with one and with two periods
create temp table t (name text primary key, id uuid);
insert into t values ('one', pg_temp.make(jsonb_build_array(pg_temp.period('19:00', '20:00', 1, 2))));
select isnt((select id from t where name = 'one'), null, 'AC-GS-024-2, 025-6, 003-5: one period with 1 court and 2 people');
insert into t values ('two', pg_temp.make(pg_temp.two('20:00', '20:00', 20, 40)));
select results_eq(
  $$select starts::text, ends::text, courts, capacity, (select count(*)::int from public.group_people where period_id = p.id)
    from public.group_periods p where group_id = (select id from t where name = 'two') order by starts$$,
  $$values ('19:00:00', '20:00:00', 3, 20, 1), ('20:00:00', '22:00:00', 7, 40, 1)$$,
  'AC-GS-024-1, 025-2, 001-1: the numbers are kept and the organizer is in both periods');
select lives_ok($$select pg_temp.make(pg_temp.two('20:00', '20:30', 20, 60))$$, 'AC-GS-024-4 and 7: a break and 80 places');
select lives_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 40, 60))$$, 'AC-GS-025-4: exactly 100 places');
select lives_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('20:00', '22:00', 7, 40), pg_temp.period('19:00', '20:00', 3, 20)))$$,
  'AC-GS-024-5: periods in any order');
select lives_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), name => repeat('ก', 60), fee => 0, skill => 'ทุกระดับ')$$,
  'AC-GS-003-6, 004-3: 60 letters and 0 baht');

select lives_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('22:00', '23:00', 1, 2), pg_temp.period('23:00', '24:00', 1, 2)))$$,
  'AC-GS-003-7: a period may end at 24:00');

-- Sent straight to the database, past every other check
create temp table before as select count(*) n from public.groups;
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '19:30', 20, 40))$$, '23P01', null, 'AC-GS-025-7: overlapping periods');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 41, 60))$$, '23514', 'too_many_places', 'AC-GS-025-4 and 7: 101 places');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('19:00', '20:00', 1, 101)))$$, '23514', null, 'AC-GS-025-5: 101 people');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('19:00', '20:00', 1, 1)))$$, '23514', null, 'AC-GS-003-5: 1 person');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('19:00', '20:00', 0, 2)))$$, '23514', null, 'AC-GS-025-6: no court');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('19:00', '20:00', null, 2)))$$, '23502', null, 'AC-GS-025-6: courts missing');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('20:00', '20:00', 1, 2)))$$, '23514', null, 'AC-GS-003-4: ends when it starts');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('23:00', '01:00', 1, 2)))$$, '23514', null, 'AC-GS-003-4: past midnight');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('24:00', '24:00', 1, 2)))$$, '23514', null, 'AC-GS-003-4: starts at 24:00');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('22:00', '24:00', 1, 2), pg_temp.period('23:30', '24:00', 1, 2)))$$, '23P01', null, 'AC-GS-025-7: overlapping until 24:00');
select throws_ok($$select pg_temp.make('[]')$$, '23514', 'no_periods', 'a group needs a period');
select throws_ok($$select pg_temp.make(null)$$, '23514', 'no_periods', 'a group needs a list of periods');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), day => pg_temp.today() - 1)$$, '23514', 'start_passed',
  'AC-GS-003-3: a day that has passed');
select throws_ok($$select pg_temp.make(jsonb_build_array(pg_temp.period('00:00', '23:59', 1, 2)), day => pg_temp.today())$$, '23514', 'start_passed',
  'AC-GS-003-3: a time earlier today, in Thailand');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), name => repeat('ก', 61))$$, '23514', null, 'AC-GS-003-6: 61 letters');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), name => ' ')$$, '23514', null, 'AC-GS-003-1: no name');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), fee => -1)$$, '23514', null, 'AC-GS-004-3: a fee below 0');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), skill => 'โปร')$$, '23514', null, 'AC-GS-004-4: a level that is not in the list');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), court => 'test hidden')$$, '23514', 'court_unavailable', 'AC-GS-001-3: a hidden court');
select throws_ok($$select pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), court => 'no such court')$$, '23514', 'court_unavailable', 'a court that does not exist');
select is((select count(*) from public.groups), (select n from before), 'AC-GS-025-7: none of these left a group behind');

-- Later changes keep to the same rules
select throws_ok($$update public.group_periods set capacity = 90 where group_id = (select id from t where name = 'two') and starts = '19:00'$$,
  '23514', 'too_many_places', 'a period cannot grow past 100 places together');
select throws_ok($$update public.group_periods set starts = '19:30' where group_id = (select id from t where name = 'two') and starts = '20:00'$$,
  '23P01', null, 'a period cannot move over another');

-- The same form twice
insert into t values ('again', pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), request => '00000000-0000-0000-0000-0000000000b1'));
select is(pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), request => '00000000-0000-0000-0000-0000000000b1'),
  (select id from t where name = 'again'), 'AC-GS-001-5: the second try finds the same group');
update public.groups set play_date = pg_temp.today() - 1 where id = (select id from t where name = 'again');
select is(pg_temp.make(pg_temp.two('20:00', '20:00', 2, 2), request => '00000000-0000-0000-0000-0000000000b1', day => pg_temp.today() - 1),
  (select id from t where name = 'again'), 'AC-GS-001-5: also when the start has passed by then');
select is((select count(*)::int from public.groups where request_id = '00000000-0000-0000-0000-0000000000b1'), 1, 'AC-GS-001-5: there is one group');

-- The answer got lost, the person changed the form and sent it again
create function pg_temp.again(name text, periods jsonb) returns uuid language sql as $$
  select pg_temp.make(periods, request => '00000000-0000-0000-0000-0000000000b1', name => name)
$$;
select is(pg_temp.again('Changed', jsonb_build_array(pg_temp.period('18:00', '21:00', 4, 30))), (select id from t where name = 'again'),
  'AC-GS-001-5: a changed form changes the group it made');
select results_eq(
  $$select g.name, g.play_date, p.starts::text, p.ends::text, p.courts, p.capacity, (select array_agg(user_id::text) from public.group_people where period_id = p.id)
    from public.groups g join public.group_periods p on p.group_id = g.id where request_id = '00000000-0000-0000-0000-0000000000b1'$$,
  $$values ('Changed', pg_temp.today() + 1, '18:00:00', '21:00:00', 4, 30, array['00000000-0000-0000-0000-0000000000a1'])$$,
  'AC-GS-001-5: one group, as in the last form, with the organizer in it');
select throws_ok($$select pg_temp.again('Wrong', pg_temp.two('20:00', '20:00', 41, 60))$$, '23514', 'too_many_places', 'a wrong change is refused');
select throws_ok($$select pg_temp.again('Wrong', '[]')$$, '23514', 'no_periods', 'a change without periods is refused');
insert into auth.users (id, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000a2', '{"provider":"custom:line"}');
insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000a2', 'Joined');
insert into public.group_people (period_id, user_id)
select id, '00000000-0000-0000-0000-0000000000a2' from public.group_periods where group_id = (select id from t where name = 'again');
select throws_ok($$select pg_temp.again('Too late', jsonb_build_array(pg_temp.period('18:00', '21:00', 4, 30)))$$, '23514', 'people_joined',
  'nothing changes under people who have joined');
select is(pg_temp.again('Changed', jsonb_build_array(pg_temp.period('18:00', '21:00', 4, 30))), (select id from t where name = 'again'),
  'the same form still finds the group after people joined');
select is((select name from public.groups where id = (select id from t where name = 'again')), 'Changed', 'none of these changed the group');
insert into auth.users (id, raw_app_meta_data) values ('00000000-0000-0000-0000-0000000000a3', '{"provider":"custom:line"}');
insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-0000000000a3', 'Other');
select isnt(public.create_group('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-0000000000b1', 'Mine',
  (select id from public.courts where name = 'test shown'), pg_temp.today() + 1, null, null, null, pg_temp.two('20:00', '20:00', 2, 2)),
  (select id from t where name = 'again'), 'another person with the same request id never reaches this group');

select * from finish();
rollback;
