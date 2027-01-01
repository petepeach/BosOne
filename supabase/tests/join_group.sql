-- Joining and leaving periods of a group. Many people at the same moment are in e2e/join-rules.spec.ts.
begin;
select plan(35);

insert into auth.users (id, raw_app_meta_data) select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, '{"provider":"custom:line"}' from generate_series(0, 4) n;
insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-0000000000c' || n)::uuid, 'Test' from generate_series(0, 4) n;
insert into public.courts (name, district, address, checked_on) values ('test join', 'พระนคร', 'test', '2026-01-01');

create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000c' || n)::uuid $$;
-- A group of person 0. Each period is [start, end, capacity].
create function pg_temp.make(days int, periods text[][]) returns uuid language plpgsql as $$
declare g uuid; p uuid; i int;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date)
  values (pg_temp.who(0), gen_random_uuid(), 'Test', (select id from public.courts where name = 'test join'),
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
  ('other', pg_temp.make(1, array[['19:00', '20:00', '9']])),
  ('half', pg_temp.make(0, array[['00:00', '23:59:58', '9'], ['23:59:58', '23:59:59', '9']])),
  ('past', pg_temp.make(-1, array[['19:00', '20:00', '9']]));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
create function pg_temp.p(n text, nth int) returns uuid language sql as $$
  select id from public.group_periods where group_id = pg_temp.g(n) order by starts offset nth - 1 limit 1 $$;
-- The reasons, or '' after joining
create function pg_temp.join(who int, n text, variadic nths int[]) returns text language sql as $$
  select coalesce(string_agg(to_char(starts, 'HH24:MI') || ' ' || reason, ', '), '')
  from public.join_group(pg_temp.who(who), pg_temp.g(n), (select array_agg(pg_temp.p(n, x)) from unnest(nths) x)) $$;
create function pg_temp.leave(who int, n text, nth int default null) returns text language sql as $$
  select public.leave_group(pg_temp.who(who), pg_temp.g(n), case when nth is not null then pg_temp.p(n, nth) end) $$;
-- How many are in each period, and where this person is
create function pg_temp.state(who int, n text) returns text language sql as $$
  select string_agg(c || case when me then '*' else '' end, ' ' order by starts) from (
    select p.starts, count(m.id) c, coalesce(bool_or(m.user_id = pg_temp.who(who)), false) me
    from public.group_periods p left join public.group_people m on m.period_id = p.id
    where p.group_id = pg_temp.g(n) group by p.id) x $$;

select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array['public.join_group(uuid,uuid,uuid[])', 'public.leave_group(uuid,uuid,uuid)']) f;
select ok(has_function_privilege('service_role', 'public.join_group(uuid,uuid,uuid[])', 'execute'), 'the server can join people');
select ok(has_function_privilege('service_role', 'public.leave_group(uuid,uuid,uuid)', 'execute'), 'the server can take people out');

select is(pg_temp.join(1, 'two', 1), '', 'AC-GS-009-1: joins one period');
select is(pg_temp.state(1, 'two'), '2* 1', 'AC-GS-027-4: and counts in that period only');
select is(pg_temp.join(1, 'two', 1), '', 'AC-GS-009-4, 009-5: joining again is fine');
select is(pg_temp.state(1, 'two'), '2* 1', 'AC-GS-009-4, 009-5: and takes no second place');
select is(pg_temp.join(1, 'two', 1, 2), '', 'AC-GS-027-9: adds the other period');
select is(pg_temp.state(1, 'two'), '2* 2*', 'AC-GS-027-9: and keeps the first');
select is(pg_temp.join(2, 'two', 1, 2, 2), '', 'AC-GS-027-2: two periods at once, one named twice');
select is(pg_temp.state(2, 'two'), '3* 3*', 'AC-GS-027-2: one place in each');
select is(pg_temp.join(3, 'two', 1, 2), '19:00 full', 'AC-GS-027-6, 027-10: one is full');
select is(pg_temp.state(3, 'two'), '3 3', 'AC-GS-027-6, 027-10: so neither is joined');
select is(pg_temp.join(1, 'two', 1, 2), '', 'AC-GS-009-5: a second try works for someone who is in, also when it is full now');
select is(pg_temp.join(3, 'two', 2), '', 'AC-GS-027-3: the period with room can be joined');
select is(pg_temp.join(4, 'two', 1, 2), '19:00 full, 20:00 full', 'AC-GS-010-7: nobody gets in when all is full');

select is(pg_temp.leave(1, 'two', 1), 'left', 'AC-GS-028-2: leaves one period');
select is(pg_temp.state(1, 'two'), '2 4*', 'AC-GS-028-2: and keeps the other');
select is(pg_temp.leave(1, 'two', 1), 'left', 'leaving again is fine');
select is(pg_temp.join(1, 'two', 1), '', 'AC-GS-011-3: joins again');
select is(pg_temp.leave(1, 'two'), 'left', 'AC-GS-028-5: leaves every period');
select is(pg_temp.state(1, 'two'), '2 3', 'AC-GS-011-1, 028-5: and gives each place back');

select is(pg_temp.leave(0, 'two', 1) || ' ' || pg_temp.leave(0, 'two'), 'organizer organizer', 'AC-GS-011-5, 028-6: the organizer cannot leave');
select is(pg_temp.state(0, 'two'), '2* 3*', 'AC-GS-011-5, 028-6: and is still in every period');

select is(pg_temp.join(1, 'half', 1, 2), '00:00 started', 'AC-GS-027-10: one has started, so neither is joined');
select is(pg_temp.join(1, 'half', 2), '', 'AC-GS-027-7: the later one can be joined');
insert into public.group_people (period_id, user_id) values (pg_temp.p('half', 1), pg_temp.who(1));
select is(pg_temp.leave(1, 'half', 1), 'started', 'AC-GS-028-4: a period that started cannot be left');
select is(pg_temp.leave(1, 'half') || ' ' || pg_temp.state(1, 'half'), 'left 2* 1', 'AC-GS-028-3: leaving all leaves only what has not started');
select is(pg_temp.join(1, 'past', 1), '19:00 started', 'AC-GS-010-7: a group of yesterday cannot be joined');

select throws_ok($$select public.join_group(pg_temp.who(1), pg_temp.g('two'), '{}')$$, '23514', 'no_periods', 'AC-GS-027-10: no periods');
select throws_ok($$select public.join_group(pg_temp.who(1), pg_temp.g('two'), array[pg_temp.p('two', 1), pg_temp.p('other', 1)])$$,
  '23514', 'unknown_period', 'a period of another group');
select is(pg_temp.state(1, 'two') || ' / ' || pg_temp.state(1, 'other'), '2 3 / 1', 'and nothing changed');

select * from finish();
rollback;
