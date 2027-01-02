-- What happens to groups when someone deletes their account. Many people at the same moment are in e2e/delete-rules.spec.ts.
begin;
select plan(53);

-- 0 and 1 organize, 2 plays, 3 is Admin, 4 only watches
insert into public.usernames (username, email, signup_browser)
select 'leave' || n, 'leave' || n || '@example.com', 'test' from generate_series(0, 4) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000d' || n)::uuid, 'leave' || n || '@example.com',
  jsonb_build_object('username_id', (select id from public.usernames where username = 'leave' || n)), jsonb_build_object('display_name', 'Leaver ' || n)
from generate_series(0, 4) n;
insert into public.courts (name, district, address, checked_on) values ('test leave', 'พระนคร', 'test', '2026-01-01');
create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000d' || n)::uuid $$;
update public.profiles set is_admin = true where id = pg_temp.who(3);

-- Each period is [start, end], with the organizer and person 2 or 4 in it when it says so.
create function pg_temp.make(organizer int, days int, periods text[][]) returns uuid language plpgsql as $$
declare g uuid; p uuid; i int;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date, contact)
  values (pg_temp.who(organizer), gen_random_uuid(), 'Test', (select id from public.courts where name = 'test leave'),
    (now() at time zone 'Asia/Bangkok')::date + days, 'call ' || organizer) returning id into g;
  for i in 1 .. array_length(periods, 1) loop
    insert into public.group_periods (group_id, starts, ends, courts, capacity) values (g, periods[i][1]::time, periods[i][2]::time, 1, 5) returning id into p;
    insert into public.group_people (period_id, user_id)
    select p, pg_temp.who(n::int) from unnest(string_to_array(organizer || coalesce(',' || nullif(periods[i][3], ''), ''), ',')) n;
  end loop;
  return g;
end $$;
create temp table t (name text primary key, id uuid);
insert into t values
  -- of person 0
  ('next', pg_temp.make(0, 1, array[['19:00', '20:00', '2'], ['20:00', '21:00', '']])),
  ('half', pg_temp.make(0, 0, array[['00:00', '00:00:01', '2'], ['23:59:56', '23:59:57', '2'], ['23:59:57', '23:59:58', ''], ['23:59:58', '23:59:59', '4']])),
  ('past', pg_temp.make(0, -1, array[['19:00', '20:00', '2']])),
  ('off', pg_temp.make(0, 1, array[['19:00', '20:00', '2']])),
  ('hidden', pg_temp.make(0, 1, array[['19:00', '20:00', '2']])),
  ('edited', pg_temp.make(0, 0, array[['00:00', '00:00:01', '2'], ['23:59:56', '23:59:57', '2'], ['23:59:57', '23:59:58', '2']])),
  -- of person 1, with person 0 in them
  ('join', pg_temp.make(1, 1, array[['19:00', '20:00', '0,2'], ['20:00', '21:00', '0'], ['21:00', '22:00', '2']])),
  ('both', pg_temp.make(1, 0, array[['00:00', '00:00:01', '0,2'], ['23:59:57', '23:59:59', '0,2']])),
  ('out', pg_temp.make(1, 1, array[['19:00', '20:00', '0'], ['20:00', '21:00', '0']])),
  ('veiled', pg_temp.make(1, 1, array[['19:00', '20:00', '0,2']])),
  ('cut', pg_temp.make(1, 1, array[['19:00', '20:00', '0,2'], ['20:00', '21:00', '0,2']])),
  ('shut', pg_temp.make(1, 1, array[['19:00', '20:00', '0,2']]));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
create function pg_temp.p(n text, nth int) returns uuid language sql as $$
  select id from public.group_periods where group_id = pg_temp.g(n) order by starts offset nth - 1 limit 1 $$;
select public.cancel_group(pg_temp.g('off'));
update public.groups set is_hidden = true where id in (pg_temp.g('hidden'), pg_temp.g('veiled'));
select public.remove_person(pg_temp.g('out'), (select id from public.group_people where period_id = pg_temp.p('out', 1) and user_id = pg_temp.who(0)), false);
-- Admin took a period away from "edited", which others were in, and from "cut". They cancelled "shut".
create function pg_temp.cut(n text, keep int) returns text language sql as $$
  select public.edit_group(pg_temp.who(3), g.id, g.edited_at, g.name, g.court_id, g.play_date, g.skill_level, g.fee, g.contact || ' new',
    (select jsonb_agg(jsonb_build_object('id', p.id, 'start', p.starts, 'end', p.ends, 'courts', p.courts, 'capacity', p.capacity)) from public.group_periods p
      where p.group_id = g.id and p.id in (select pg_temp.p(n, i) from generate_series(1, keep) i)),
    array[pg_temp.p(n, keep + 1)]) ->> 'answer' from public.groups g where g.id = pg_temp.g(n) $$;
select is(pg_temp.cut('edited', 2) || pg_temp.cut('cut', 1) || public.cancel_group(pg_temp.who(3), pg_temp.g('shut')), 'savedsavedcancelled', 'Admin changes three groups of others');
update public.groups set is_hidden = true where id = pg_temp.g('edited');
-- The organizer of "next" typed a name
select public.add_guest(pg_temp.g('next'), '00000000-0000-0000-0000-00000000dddd', 'Typed', array[pg_temp.p('next', 1)]);

-- Every period: who is in it, and x when it is cancelled. D is a deleted organizer, d another deleted person, g a typed name.
create function pg_temp.state(n text) returns text language sql as $$
  select string_agg((
    select string_agg(case m.deleted_role when 'organizer' then 'D' when 'member' then 'd' else coalesce(right(m.user_id::text, 1), 'g') end, '' order by
      case m.deleted_role when 'organizer' then 'D' when 'member' then 'd' else coalesce(right(m.user_id::text, 1), 'g') end collate "C")
    from public.group_people m where m.period_id = p.id
  ) || case when p.cancelled_at is null then '' else 'x' end, ' ' order by p.starts) from public.group_periods p where p.group_id = pg_temp.g(n) $$;
create function pg_temp.cancelled(n text) returns boolean language sql as $$ select cancelled_at is not null from public.groups where id = pg_temp.g(n) $$;

-- Who can call what
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['public.groups_naming(uuid)', 'public.leave_every_group(uuid)']) f;
select ok(not has_function_privilege(r, 'public.lock_managed_group(uuid,uuid)', 'execute'), r || ' cannot run lock_managed_group')
from unnest(array['anon', 'authenticated']) r;

select is((select count(*)::int from public.groups_naming(pg_temp.who(0))), 12, 'every group that names the person, also the one they were taken out of');
select is(pg_temp.state('next') || '|' || pg_temp.state('half') || '|' || pg_temp.state('join') || '|' || pg_temp.state('both'),
  '02g 0|02 02 0 04|012 01 12|012 012', 'the groups before');

-- AC-LG-014-7: something fails at the very end
create function pg_temp.break() returns trigger language plpgsql as $$ begin raise exception 'broken'; end $$;
create trigger break before delete on auth.users for each row execute function pg_temp.break();
create temp table before as select (select jsonb_agg(g order by g.id) from public.groups g) g, (select jsonb_agg(p order by p.id) from public.group_periods p) p,
  (select jsonb_agg(m order by m.id) from public.group_people m) m, (select jsonb_agg(r order by r.id) from public.group_removed r) r;
select throws_ok($$select public.delete_account(pg_temp.who(0))$$, 'broken');
select results_eq($$select (select jsonb_agg(g order by g.id) from public.groups g), (select jsonb_agg(p order by p.id) from public.group_periods p),
  (select jsonb_agg(m order by m.id) from public.group_people m), (select jsonb_agg(r order by r.id) from public.group_removed r)$$,
  'select * from before', 'AC-LG-014-7: when deleting fails, no group has changed');
drop trigger break on auth.users;

-- As our server, which may not call cancel_group and edit_group without the person who asks. Deleting uses them inside.
select is(has_function_privilege('service_role', 'public.cancel_group(uuid)', 'execute'), false, 'the server itself cannot run that cancel_group');
create temp table answer (said text);
grant insert on answer to service_role;
set local role service_role;
insert into answer select public.delete_account('00000000-0000-0000-0000-0000000000d0');
reset role;
select is((select said from answer), 'deleted', 'someone with groups can delete their account');
select is((select count(*)::int from public.profiles where id = pg_temp.who(0)), 0, 'and is gone');

-- Groups they organized
select is(pg_temp.cancelled('next'), true, 'AC-LG-014-3: a group that has not started is cancelled');
select is(pg_temp.state('next'), '2Dg D', 'and the others still see who was in it, without the name of the organizer');
select is((select string_agg(reason, ',') from public.join_group(pg_temp.who(4), pg_temp.g('next'), array[pg_temp.p('next', 1)])), 'cancelled', 'nobody can join it');
select is(pg_temp.cancelled('half'), false, 'AC-LG-014-8: a group that has started is not cancelled');
select is(pg_temp.state('half'), '2D 2Dx 4Dx', 'its later periods are, and one with nobody else in it is gone, as when the organizer does it');
select is(pg_temp.state('past'), '2D', 'AC-LG-014-5: a group that is over stays');
select is(pg_temp.cancelled('past'), false, 'and is not called cancelled');
select is(pg_temp.state('off'), '2D', 'so does one that was cancelled before');
select is(pg_temp.cancelled('hidden'), true, 'a hidden group is cancelled too');
select is((select is_hidden from public.groups where id = pg_temp.g('hidden')), true, 'and stays hidden');
select is(pg_temp.state('edited'), '2D 2Dx 2Dx', 'a group that Admin had changed: the period that is left is cancelled, and the one taken away before stays cancelled');
select is((select is_hidden and cancelled_at is null from public.groups where id = pg_temp.g('edited')), true, 'it was hidden and had started, so it stays hidden and is not cancelled as a whole');
select is((select count(*)::int from public.groups where id in (select id from t) and (contact like 'call 0%' or organizer_id = pg_temp.who(0))), 0, 'AC-LG-014-6: the contact is gone everywhere');

-- Groups of others
select is(pg_temp.state('join'), '12 1 12', 'AC-LG-014-4: out of both periods, which each have one more place');
select is(pg_temp.state('both'), '12d 12', 'AC-LG-014-9: only out of the period that has not started');
select is(pg_temp.state('veiled'), '12', 'also out of a hidden group');
select is(pg_temp.state('cut'), '12 12dx', 'out of the period that is left, and without a name in the one that was taken away before');
select is(pg_temp.state('shut'), '12d', 'and without a name in a group that was cancelled before');
select is(pg_temp.state('out'), '1 1', 'and out of one they were taken out of');
select is((select count(*)::int from public.group_removed r join public.group_periods p on p.id = r.period_id where p.group_id = pg_temp.g('out')), 0, 'the list of people who were taken out forgets them');
select is((select count(*)::int from public.groups where id in (select id from t) and contact like 'call 1%' and organizer_id = pg_temp.who(1) and cancelled_at is null), 5, 'the groups themselves stay as they were');
select is((select count(*)::int from public.group_people m where m::text like '%' || pg_temp.who(0) || '%'), 0, 'no place names them any more');

-- Afterwards
select is(public.remove_person(pg_temp.who(1), pg_temp.g('both'), (select id from public.group_people where deleted_role = 'member' and period_id = pg_temp.p('both', 1)), true), 'started', 'the organizer cannot take out a deleted person');
select is(public.cancel_group(pg_temp.who(3), pg_temp.g('half')), 'started', 'Admin is told that a group without an organizer has started');
select is(public.set_group_hidden(pg_temp.who(3), pg_temp.g('next'), true), 'locked', 'or that it is over');
select throws_ok($$select public.cancel_group(pg_temp.who(2), pg_temp.g('half'))$$, '42501', 'not_allowed', 'nobody else manages it');
select throws_ok($$select public.cancel_group(null, pg_temp.g('half'))$$, '42501', 'not_allowed', 'also not someone who is not logged in');
select throws_ok($$select public.cancel_group(pg_temp.who(3), gen_random_uuid())$$, '42501', 'not_allowed', 'a group that does not exist is refused, also for Admin');

select is(public.edit_group(pg_temp.who(3), g.id, g.edited_at, g.name, g.court_id, g.play_date, null, null, 'call 0',
  '[{"start": "23:59:58", "end": "23:59:59", "courts": 1, "capacity": 4}]', '{}') ->> 'answer', 'locked', 'Admin cannot put a contact or a period in it again')
from public.groups g where id = pg_temp.g('edited');

-- Admin, who changed groups of others, goes: those groups stay as they are
create temp table kept as select g.* from public.groups g join t using (id);
select is(public.delete_account(pg_temp.who(3)), 'deleted', 'Admin who changed groups can go');
select is((select count(*)::int from kept k join public.groups g using (id) where g::text = k::text), (select count(*)::int from t), 'and no group changes');

-- A second person in the same period, and then its organizer
select is(public.delete_account(pg_temp.who(2)), 'deleted', 'a second player can go');
select is(pg_temp.state('both'), '1dd 1', 'two deleted people in one period are two places');
select is(public.delete_account(pg_temp.who(1)), 'deleted', 'and the organizer');
select is(pg_temp.state('both'), 'Ddd', 'the played period stays, with nobody''s name');
select is(public.delete_account(pg_temp.who(4)), 'deleted', 'and everyone else');
select throws_ok($$insert into public.group_people (period_id) values (pg_temp.p('past', 1))$$, '23514', null, 'a place always belongs to someone');

select * from finish();
rollback;
