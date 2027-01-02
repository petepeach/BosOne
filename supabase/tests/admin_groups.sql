-- Who may change a group: its organizer and Admin. The rules for the changes are in manage_people.sql and edit_group.sql.
begin;
select plan(49);

-- 0 organizes the group, 1 is in it, 2 organizes another one, 3 is Admin, 4 is a member in no group
insert into public.usernames (username, email, signup_browser)
select 'rights' || n, 'rights' || n || '@example.com', 'test' from generate_series(0, 4) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000f' || n)::uuid, 'rights' || n || '@example.com',
  jsonb_build_object('username_id', (select id from public.usernames where username = 'rights' || n)),
  jsonb_build_object('display_name', 'Test')
from generate_series(0, 4) n;
insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-0000000000f' || n)::uuid, 'Test' from generate_series(0, 4) n
on conflict do nothing;
insert into public.courts (name, district, address, checked_on) values ('test rights', 'พระนคร', 'test', '2026-01-01');

create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000f' || n)::uuid $$;
create function pg_temp.make(organizer int, days int, start text default '19:00') returns uuid language plpgsql as $$
declare g uuid; p uuid;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date)
  values (pg_temp.who(organizer), gen_random_uuid(), 'Test', (select id from public.courts where name = 'test rights'),
    (now() at time zone 'Asia/Bangkok')::date + days) returning id into g;
  insert into public.group_periods (group_id, starts, ends, courts, capacity) values (g, start::time, '23:00', 1, 5) returning id into p;
  insert into public.group_people (period_id, user_id) values (p, pg_temp.who(organizer));
  return g;
end $$;
create temp table t (name text primary key, id uuid);
insert into t values ('ours', pg_temp.make(0, 1)), ('other', pg_temp.make(2, 1)), ('past', pg_temp.make(0, -1));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
create function pg_temp.p(n text) returns uuid language sql as $$ select id from public.group_periods where group_id = pg_temp.g(n) $$;
insert into public.group_people (period_id, user_id) values (pg_temp.p('ours'), pg_temp.who(1));
update public.profiles set is_admin = true where id = pg_temp.who(3);

create function pg_temp.place(who int) returns uuid language sql as $$
  select id from public.group_people where period_id = pg_temp.p('ours') and user_id = pg_temp.who(who) $$;
create function pg_temp.edit(who uuid, n text, places int, title text default 'Test') returns text language sql as $$
  select public.edit_group(who, g.id, g.edited_at, title, g.court_id, g.play_date, null, null, null,
    jsonb_build_array(jsonb_build_object('id', p.id, 'start', p.starts, 'end', p.ends, 'courts', p.courts, 'capacity', places)), '{}') ->> 'answer'
  from public.groups g join public.group_periods p on p.group_id = g.id where g.id = pg_temp.g(n) $$;
-- Everything of the group, to see that nothing changed
create function pg_temp.all_of_it() returns text language sql as $$
  select g::text || (select p::text from public.group_periods p where p.group_id = g.id)
    || (select string_agg(m::text, ',' order by m.id) from public.group_people m where m.period_id = pg_temp.p('ours'))
    || (select count(*) from public.group_guests x where x.group_id = g.id) || (select count(*) from public.group_removed r where r.period_id = pg_temp.p('ours'))
  from public.groups g where g.id = pg_temp.g('ours') $$;
create temp table calls (what text, call text);
insert into calls values
  ('add a name', $$public.add_guest(%L, pg_temp.g('ours'), gen_random_uuid(), 'Guest', array[pg_temp.p('ours')])$$),
  ('take someone out', $$public.remove_person(%L, pg_temp.g('ours'), pg_temp.place(1), false)$$),
  ('add someone back', $$public.add_back(%L, pg_temp.g('ours'), gen_random_uuid(), pg_temp.p('ours'))$$),
  ('edit', $$pg_temp.edit(%L, 'ours', 4, 'Mine now')$$),
  ('cancel', $$public.cancel_group(%L, pg_temp.g('ours'))$$);

-- Who can call what
create temp table fs (f text);
insert into fs values ('public.add_guest(uuid,uuid,uuid,text,uuid[])'), ('public.remove_person(uuid,uuid,uuid,boolean)'), ('public.add_back(uuid,uuid,uuid,uuid)'),
  ('public.edit_group(uuid,uuid,timestamptz,text,bigint,date,text,numeric,text,jsonb,uuid[])'), ('public.cancel_group(uuid,uuid)');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f) from unnest(array['anon', 'authenticated']) r, fs;
select ok(has_function_privilege('service_role', f, 'execute'), 'the server can run ' || f) from fs;
select ok(not has_function_privilege('service_role', f, 'execute'), 'the server cannot run ' || f || ', which does not ask who it is for')
from unnest(array['public.edit_group(uuid,timestamptz,text,bigint,date,text,numeric,text,jsonb,uuid[])', 'public.cancel_group(uuid)']) f;

-- Nobody else
create temp table before as select pg_temp.all_of_it() as it;
select throws_ok(format('select ' || call, pg_temp.who(n)), '42501', 'not_allowed', 'AC-GS-018-3: ' || who || ' cannot ' || what)
from calls, (values (1, 'a player'), (2, 'the organizer of another group'), (4, 'another member')) x (n, who);
select throws_ok(format('select ' || call, null), '42501', 'not_allowed', 'AC-GS-018-3: nobody in particular cannot ' || what) from calls where what = 'cancel';
select is(pg_temp.all_of_it(), (select it from before), 'AC-GS-018-3: and nothing changed');
select throws_ok('select public.cancel_group(pg_temp.who(3), gen_random_uuid())', '42501', 'not_allowed', 'a group that does not exist');

-- Admin
select is((select count(*)::int from public.add_guest(pg_temp.who(3), pg_temp.g('ours'), '00000000-0000-0000-0000-00000000f001', 'Guest', array[pg_temp.p('ours')])), 0, 'AC-GS-018-6: Admin adds a name');
create temp table was as select pg_temp.place(1) as id;
select is(public.remove_person(pg_temp.who(3), pg_temp.g('ours'), pg_temp.place(1), false), 'removed', 'AC-GS-018-6: takes someone out');
select is(public.add_back(pg_temp.who(3), pg_temp.g('ours'), (select id from was), pg_temp.p('ours')), 'added', 'AC-GS-018-6: adds them back');
select is(public.remove_person(pg_temp.who(3), pg_temp.g('ours'), pg_temp.place(0), false), 'organizer', 'AC-GS-018-8: but not the organizer');
select is(pg_temp.edit(pg_temp.who(3), 'ours', 2), 'too_few', 'AC-GS-018-8: no limit below the people in it');
select throws_ok($$select pg_temp.edit(pg_temp.who(3), 'ours', 101)$$, '23514', null, 'AC-GS-018-8: no more than 100');
select is(pg_temp.edit(pg_temp.who(3), 'past', 9), 'locked', 'AC-GS-018-8: nothing after the start');
select is(public.cancel_group(pg_temp.who(3), pg_temp.g('past')), 'started', 'AC-GS-018-8: also no cancelling');
select is(pg_temp.edit(pg_temp.who(3), 'ours', 4, 'New name'), 'saved', 'AC-GS-018-6: edits');
select is(pg_temp.place(3), null, 'AC-GS-018-7: Admin is not in the group');
select is((select organizer_id from public.groups where id = pg_temp.g('ours')), pg_temp.who(0), 'AC-GS-018-7: and the organizer stays');
update public.profiles set is_admin = false where id = pg_temp.who(3);
select throws_ok('select public.cancel_group(pg_temp.who(3), pg_temp.g(''ours''))', '42501', 'not_allowed', 'not any more, once the rights are gone');
update public.profiles set is_admin = true where id = pg_temp.who(3);
select is(public.cancel_group(pg_temp.who(3), pg_temp.g('ours')), 'cancelled', 'AC-GS-018-6: cancels');

-- The organizer, as before
select is(public.cancel_group(pg_temp.who(2), pg_temp.g('other')), 'cancelled', 'the organizer cancels their own group');
select * from finish();
rollback;
