-- The organizer edits or cancels a group. People who join at the same moment are in e2e/edit-rules.spec.ts.
begin;
select plan(69);

-- The index of the overlap rule leaves out cancelled periods, so it cannot find all periods of a group
select has_index('public', 'group_periods', 'group_periods_group_id_idx', array['group_id'], 'the periods of a group are found without reading all periods');

insert into public.usernames (username, email, signup_browser)
select 'edit' || n, 'edit' || n || '@example.com', 'test' from generate_series(0, 4) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'edit' || n || '@example.com',
  jsonb_build_object('username_id', (select id from public.usernames where username = 'edit' || n)),
  jsonb_build_object('display_name', 'Test')
from generate_series(0, 4) n;
insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-0000000000e' || n)::uuid, 'Test' from generate_series(0, 4) n
on conflict do nothing;
insert into public.courts (name, district, address, checked_on, is_hidden)
values ('test edit', 'พระนคร', 'test', '2026-01-01', false), ('test edit other', 'พระนคร', 'test', '2026-01-01', false),
  ('test edit hidden', 'พระนคร', 'test', '2026-01-01', true);

create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000e' || n)::uuid $$;
create function pg_temp.court(n text) returns bigint language sql as $$ select id from public.courts where name = n $$;
create function pg_temp.day(days int) returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date + days $$;
-- A group of person 0. Each period is [start, end, capacity].
create function pg_temp.make(days int, periods text[][]) returns uuid language plpgsql as $$
declare g uuid; p uuid; i int;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date)
  values (pg_temp.who(0), gen_random_uuid(), 'Test', pg_temp.court('test edit'), pg_temp.day(days)) returning id into g;
  for i in 1 .. array_length(periods, 1) loop
    insert into public.group_periods (group_id, starts, ends, courts, capacity)
    values (g, periods[i][1]::time, periods[i][2]::time, 1, periods[i][3]::int) returning id into p;
    insert into public.group_people (period_id, user_id) values (p, pg_temp.who(0));
  end loop;
  return g;
end $$;
create temp table t (name text primary key, id uuid);
insert into t values
  ('a', pg_temp.make(1, array[['19:00', '20:00', '5'], ['20:00', '22:00', '5']])),
  ('b', pg_temp.make(1, array[['18:00', '19:00', '9'], ['19:00', '20:00', '9'], ['20:00', '21:00', '9']])),
  ('c', pg_temp.make(1, array[['18:00', '19:00', '9'], ['19:00', '20:00', '9']])),
  ('big', pg_temp.make(0, array[['00:00', '00:00:01', '40'], ['23:59:57', '23:59:58', '30'], ['23:59:58', '23:59:59', '30']])),
  ('half', pg_temp.make(0, array[['00:00', '23:59:58', '9'], ['23:59:58', '23:59:59', '9']])),
  ('past', pg_temp.make(-1, array[['19:00', '20:00', '9']])),
  ('off', pg_temp.make(1, array[['19:00', '20:00', '9'], ['20:00', '21:00', '9']]));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
-- The nth period that is not cancelled
create function pg_temp.p(n text, nth int) returns uuid language sql as $$
  select id from public.group_periods where group_id = pg_temp.g(n) and cancelled_at is null order by starts offset nth - 1 limit 1 $$;
create function pg_temp.put(who int, period uuid) returns void language sql as $$
  insert into public.group_people (period_id, user_id) values (period, pg_temp.who(who)) $$;
-- The form as it opens: every period as it is
create function pg_temp.form(n text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', id, 'start', starts, 'end', ends, 'courts', courts, 'capacity', capacity) order by starts)
  from public.group_periods where group_id = pg_temp.g(n) and cancelled_at is null $$;
create function pg_temp.new(starts text, ends text, capacity int) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('start', starts, 'end', ends, 'courts', 1, 'capacity', capacity)) $$;
create function pg_temp.edit(n text, periods jsonb, title text default 'Test', day date default null, court text default null,
  seen timestamptz default null, sure uuid[] default '{}', contact text default null) returns text language plpgsql as $$
declare g public.groups; said jsonb;
begin
  select * into g from public.groups where id = pg_temp.g(n);
  said := public.edit_group(g.id, coalesce(seen, g.edited_at), title, coalesce(pg_temp.court(court), g.court_id), coalesce(day, g.play_date),
    null, null, contact, periods, sure);
  return (said ->> 'answer') || coalesce((select string_agg(' ' || coalesce(left(p ->> 'starts', 5) || '=', '') || (p ->> 'people'), ',') from jsonb_array_elements(said -> 'periods') p), '');
end $$;
-- Every period: start, people/places, and x when it is cancelled
create function pg_temp.state(n text) returns text language sql as $$
  select string_agg(to_char(starts, 'HH24:MI') || ' ' || (select count(*) from public.group_people m where m.period_id = p.id) || '/' || capacity
    || case when cancelled_at is null then '' else ' x' end, ', ' order by starts) from public.group_periods p where group_id = pg_temp.g(n) $$;
create function pg_temp.join(who int, n text, period uuid) returns text language sql as $$
  select coalesce(string_agg(reason, ', '), 'joined') from public.join_group(pg_temp.who(who), pg_temp.g(n), array[period]) $$;
create function pg_temp.edited(n text) returns timestamptz language sql as $$ select edited_at from public.groups where id = pg_temp.g(n) $$;

select ok(not has_function_privilege(r, f, 'execute'), 'AC-GS-018-3: ' || r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r, unnest(array['public.live_periods(uuid)', 'public.cancel_group(uuid)',
  'public.edit_group(uuid,timestamptz,text,bigint,date,text,numeric,text,jsonb,uuid[])']) f;

-- The group and its periods
select is(pg_temp.edit('a', pg_temp.form('a')), 'saved', 'nothing changed');
select is(pg_temp.edited('a'), null, 'AC-GS-007-2: which is not an edit');
select is(pg_temp.edit('a', pg_temp.form('a'), 'New name', pg_temp.day(3), 'test edit other', contact => 'LINE'), 'saved', 'AC-GS-019-1: every field');
select is((select (name, play_date, court_id, contact)::text from public.groups where id = pg_temp.g('a')),
  ('New name'::text, pg_temp.day(3), pg_temp.court('test edit other'), 'LINE'::text)::text, 'AC-GS-019-1: is saved');
select isnt(pg_temp.edited('a'), null, 'AC-GS-007-2: with the time');
select is(pg_temp.edit('a', pg_temp.form('a'), 'Old form', seen => '2020-01-01'), 'stale', 'a form from before that change is refused');
select is(pg_temp.edit('a', pg_temp.form('a'), 'New name', contact => 'LINE', seen => '2020-01-01'), 'saved', 'but not when the same form comes again');
select is(pg_temp.edit('a', pg_temp.form('a'), court => 'test edit hidden'), 'court_unavailable', 'a hidden court cannot be chosen');
update public.courts set is_hidden = true where name = 'test edit other';
select is(pg_temp.edit('a', pg_temp.form('a'), 'Kept court'), 'saved', 'a court that was hidden later can stay');
select is(pg_temp.edit('a', pg_temp.form('a'), day => pg_temp.day(-1)), 'start_passed', 'AC-GS-019-5: not to a day that has passed');
select throws_ok($$select pg_temp.edit('a', pg_temp.form('a'), repeat('a', 61))$$, '23514', null, 'AC-GS-019-5: no name of 61 letters');

select pg_temp.put(x, pg_temp.p('a', 1)) from generate_series(1, 3) x;
select is(pg_temp.edit('a', jsonb_set(pg_temp.form('a'), '{0,capacity}', '3')), 'too_few 4', 'AC-GS-019-2, 030-1: not below the people in it');
select is(pg_temp.edit('a', jsonb_set(pg_temp.form('a'), '{0,capacity}', '4')), 'saved', 'AC-GS-019-3, 030-1: exactly them is fine');
select is(pg_temp.join(4, 'a', pg_temp.p('a', 1)), 'full', 'AC-GS-019-3: and now it is full');
select is(pg_temp.edit('a', jsonb_set(jsonb_set(pg_temp.form('a'), '{0,start}', '"18:00"'), '{0,courts}', '7')), 'saved', 'AC-GS-030-2: time and courts of a period with people');
select is(pg_temp.state('a'), '18:00 4/4, 20:00 1/5', 'AC-GS-030-2: everyone stays');
select is(pg_temp.edit('a', pg_temp.form('a') || pg_temp.new('22:00', '23:00', 6)), 'saved', 'AC-GS-030-9: a new period');
select is(pg_temp.state('a'), '18:00 4/4, 20:00 1/5, 22:00 1/6', 'AC-GS-030-9: has the organizer only');
select is(pg_temp.edit('a', jsonb_set(jsonb_set(jsonb_set(jsonb_set(pg_temp.form('a'), '{0,start}', '"20:00"'), '{0,end}', '"22:00"'), '{1,start}', '"18:00"'), '{1,end}', '"20:00"')),
  'saved', 'two periods can change places');
select is(pg_temp.state('a'), '18:00 1/5, 20:00 4/4, 22:00 1/6', 'with their people');
select throws_ok($$select pg_temp.edit('a', pg_temp.form('a') || pg_temp.new('19:00', '21:00', 2))$$, '23P01', null, 'AC-GS-030-10: no overlap');
select throws_ok($$select pg_temp.edit('a', pg_temp.form('a') || pg_temp.new('10:00', '11:00', 86))$$, '23514', 'too_many_places', 'AC-GS-030-10: 101 places');
select is(pg_temp.edit('a', pg_temp.form('a') || pg_temp.new('10:00', '11:00', 85)), 'saved', 'AC-GS-030-10: 100 places');
select throws_ok($$select pg_temp.edit('a', '[]')$$, '23514', 'no_periods', 'AC-GS-030-7: the last period cannot go');
select is(pg_temp.edit('a', pg_temp.form('b')), 'stale', 'periods of another group');
select throws_ok($$select pg_temp.edit('a', pg_temp.form('a') || (pg_temp.form('a') -> 0))$$, '23514', 'same_period_twice', 'one period twice');

-- Taking a period away
select pg_temp.put(x, pg_temp.p('b', 3)) from generate_series(1, 2) x;
insert into public.group_guests (id, group_id, name) values (pg_temp.who(9), pg_temp.g('b'), 'Guest');
insert into public.group_people (period_id, guest_id) values (pg_temp.p('b', 3), pg_temp.who(9));
select is(pg_temp.edit('b', pg_temp.form('b') - 1), 'saved', 'AC-GS-030-6: a period with the organizer only');
select is(pg_temp.state('b'), '18:00 1/9, 20:00 4/9', 'AC-GS-030-6: is gone');
select is(pg_temp.edit('b', pg_temp.form('b') - 1), 'confirm 20:00=3', 'AC-GS-030-3: asks about the others, typed names too');
select is(pg_temp.edit('b', pg_temp.form('b') - 1, sure => array[pg_temp.p('b', 1)]), 'confirm 20:00=3', 'a yes about another period does not count');
select is(pg_temp.state('b'), '18:00 1/9, 20:00 4/9', 'AC-GS-030-5: nothing changed');
insert into t values ('gone', pg_temp.p('b', 2));
select is(pg_temp.edit('b', pg_temp.form('b') - 1, sure => array[pg_temp.g('gone')]), 'saved', 'AC-GS-030-4: after a yes');
select is(pg_temp.state('b'), '18:00 1/9, 20:00 4/9 x', 'AC-GS-030-4: it is cancelled, and keeps its people');
select is(pg_temp.join(3, 'b', pg_temp.g('gone')), 'cancelled', 'AC-GS-027-10: nobody can join it');
select is(pg_temp.join(1, 'b', pg_temp.p('b', 1)), 'joined', 'AC-GS-030-12: who was in it can join another');
select is(public.leave_group(pg_temp.who(2), pg_temp.g('b'), pg_temp.g('gone')), 'cancelled', 'or leave it');
select is(public.remove_person(pg_temp.g('b'), (select id from public.group_people where period_id = pg_temp.g('gone') and user_id = pg_temp.who(2)), true),
  'cancelled', 'AC-GS-030-14: and the organizer cannot take anyone out');
select is((select string_agg(reason, '') from public.add_guest(pg_temp.g('b'), pg_temp.who(8), 'Guest', array[pg_temp.g('gone')])), 'cancelled', 'AC-GS-030-14: or add a name');
select is(pg_temp.edit('b', pg_temp.form('b') || pg_temp.new('20:30', '21:30', 91)), 'saved', 'AC-GS-025-8: its time and places are free again');

-- Someone who was taken out cannot come back in because their period went away
select pg_temp.put(1, pg_temp.p('c', 1)), pg_temp.put(1, pg_temp.p('c', 2));
select is(public.remove_person(pg_temp.g('c'), (select id from public.group_people where period_id = pg_temp.p('c', 1) and user_id = pg_temp.who(1)), false), 'removed', 'taken out of the first');
select is(pg_temp.edit('c', pg_temp.form('c') - 0), 'saved', 'whose period then goes away');
select is(pg_temp.state('c') || ' ' || pg_temp.edit('c', pg_temp.form('c') || pg_temp.new('21:00', '22:00', 5)) || ' ' || pg_temp.join(1, 'c', pg_temp.p('c', 2)),
  '18:00 1/9 x, 19:00 2/9 saved removed', 'AC-GS-030-16: still cannot join by themselves');
insert into t values ('out', (select r.id from public.group_removed r where r.period_id in (select id from public.group_periods where group_id = pg_temp.g('c'))));
select is(public.add_back(pg_temp.g('c'), pg_temp.g('out'), (select period_id from public.group_removed where id = pg_temp.g('out'))), 'cancelled', 'not back into the cancelled period');
select is(public.add_back(pg_temp.g('c'), pg_temp.g('out'), pg_temp.p('c', 2)), 'added', 'AC-GS-030-16: but the organizer can add them back to another period');
select is(pg_temp.edit('c', pg_temp.form('c') || pg_temp.new('22:00', '23:00', 5)) || ' ' || pg_temp.join(1, 'c', pg_temp.p('c', 3)), 'saved joined', 'and then they join by themselves again');
select is(public.remove_person(pg_temp.g('c'), (select id from public.group_people where period_id = pg_temp.p('c', 2) and user_id = pg_temp.who(1)), false), 'removed', 'taken out of one, still in two');
select is(pg_temp.edit('c', pg_temp.form('c') - 2 - 0, sure => array[pg_temp.p('c', 1), pg_temp.p('c', 3)]) || ' ' || pg_temp.state('c') || ' ' || pg_temp.join(1, 'c', pg_temp.p('c', 1)),
  'saved 18:00 1/9 x, 19:00 2/9 x, 21:00 1/5, 22:00 2/5 x removed', 'AC-GS-030-13: and those two go, so they cannot join');

-- After the first period has started
select is(pg_temp.edit('half', pg_temp.form('half'), 'Other'), 'started', 'AC-GS-030-8: no other name');
select is(pg_temp.edit('half', pg_temp.form('half'), day => pg_temp.day(1)), 'started', 'AC-GS-030-8: no other day');
select is(pg_temp.edit('half', jsonb_set(pg_temp.form('half'), '{0,capacity}', '20')), 'started', 'AC-GS-030-11: no change to what started');
select is(pg_temp.edit('half', pg_temp.form('half') - 0), 'started', 'AC-GS-030-11: and it cannot go');
select is(pg_temp.edit('half', jsonb_set(pg_temp.form('half'), '{1,capacity}', '20')), 'saved', 'AC-GS-030-8: the next period can change');
select is(public.cancel_group(pg_temp.g('half')), 'started', 'AC-GS-020-5: the group cannot be cancelled');
select is(pg_temp.edit('half', pg_temp.form('half') - 1), 'saved', 'AC-GS-020-5: but the next period can go');
select is(pg_temp.edit('half', pg_temp.form('half') || pg_temp.new('23:59:58', '23:59:59', 2)) || ' ' || pg_temp.edit('past', pg_temp.form('past'), 'Other'),
  'locked locked', 'AC-GS-019-6, 021-3: nothing once every period has started');
update public.group_periods set cancelled_at = now() where id = (select pg_temp.p('big', 2));
select is(pg_temp.edit('big', jsonb_set(pg_temp.form('big'), '{1,capacity}', '60')), 'saved', 'AC-GS-025-8: started 40 count, cancelled 30 do not');
select throws_ok($$select pg_temp.edit('big', jsonb_set(pg_temp.form('big'), '{1,capacity}', '61'))$$, '23514', 'too_many_places', 'AC-GS-025-8: and no more');

-- Cancelling
select pg_temp.put(1, pg_temp.p('off', 1));
select is(public.cancel_group(pg_temp.g('off')) || ' ' || public.cancel_group(pg_temp.g('off')), 'cancelled cancelled', 'AC-GS-020-2: twice is fine');
select is(pg_temp.edit('off', pg_temp.form('off'), 'Other'), 'locked', 'AC-GS-021-3: no edit');
select is(pg_temp.join(2, 'off', pg_temp.p('off', 2)) || ' ' || public.leave_group(pg_temp.who(1), pg_temp.g('off')) || ' ' || pg_temp.state('off'),
  'cancelled cancelled 19:00 2/9, 20:00 1/9', 'AC-GS-010-7, 011-4: nobody joins or leaves');
select is((select string_agg(reason, '') from public.add_guest(pg_temp.g('off'), pg_temp.who(8), 'Guest', array[pg_temp.p('off', 1)])), 'cancelled', 'AC-GS-021-3: no names');
update public.groups set request_id = pg_temp.who(7) where id = pg_temp.g('off');
select throws_ok($$select public.create_group(pg_temp.who(0), pg_temp.who(7), 'Again', pg_temp.court('test edit'), pg_temp.day(1), null, null, null, pg_temp.new('19:00', '20:00', 2))$$,
  '23514', 'people_joined', 'its first form, sent again, changes nothing');

select * from finish();
rollback;
