-- What an Admin changed in the group of someone else: kept with the change, read by Admin only, and gone after 1 year.
begin;
select no_plan();

-- 0 organizes, 1 is in it, 2 is a member outside, 3 and 4 are Admin
insert into public.usernames (username, email, signup_browser)
select 'kept' || n, 'kept' || n || '@example.com', 'test' from generate_series(0, 4) n;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select ('00000000-0000-0000-0000-0000000000d' || n)::uuid, 'kept' || n || '@example.com',
  jsonb_build_object('username_id', (select id from public.usernames where username = 'kept' || n)), jsonb_build_object('display_name', 'Test' || n)
from generate_series(0, 4) n;
insert into public.profiles (id, display_name) select ('00000000-0000-0000-0000-0000000000d' || n)::uuid, 'Test' || n from generate_series(0, 4) n
on conflict do nothing;
insert into public.courts (name, district, address, checked_on) values ('test kept', 'พระนคร', 'test', '2026-01-01');
create function pg_temp.who(n int) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000000d' || n)::uuid $$;
update public.profiles set is_admin = true where id in (pg_temp.who(3), pg_temp.who(4));

create function pg_temp.make(organizer int, days int) returns uuid language plpgsql as $$
declare g uuid;
begin
  insert into public.groups (organizer_id, request_id, name, court_id, play_date)
  values (pg_temp.who(organizer), gen_random_uuid(), 'Test', (select id from public.courts where name = 'test kept'), (now() at time zone 'Asia/Bangkok')::date + days)
  returning id into g;
  insert into public.group_periods (group_id, starts, ends, courts, capacity) values (g, '19:00', '20:00', 1, 9), (g, '20:00', '21:00', 1, 2);
  insert into public.group_people (period_id, user_id) select id, pg_temp.who(organizer) from public.group_periods where group_id = g;
  return g;
end $$;
create temp table t (name text primary key, id uuid);
insert into t values ('ours', pg_temp.make(0, 1)), ('mine', pg_temp.make(3, 1)), ('past', pg_temp.make(0, -1));
create function pg_temp.g(n text) returns uuid language sql as $$ select id from t where name = n $$;
create function pg_temp.p(n text, nth int) returns uuid language sql as $$
  select id from public.group_periods where group_id = pg_temp.g(n) order by starts offset nth - 1 limit 1 $$;
create function pg_temp.place(who int, nth int) returns uuid language sql as $$
  select id from public.group_people where period_id = pg_temp.p('ours', nth) and user_id = pg_temp.who(who) $$;
insert into public.group_people (period_id, user_id) values (pg_temp.p('ours', 1), pg_temp.who(1));

-- All that is kept of a group, the oldest first, and how much since the last look
create function pg_temp.kept(n text) returns text language sql as $$
  select coalesce(string_agg(array_to_string(what, '+'), ', ' order by id), '') from public.admin_changes where group_id = pg_temp.g(n) $$;
create function pg_temp.clear() returns void language sql as $$ delete from public.admin_changes $$;
-- Saves a group as it is, with these periods and this name
create function pg_temp.edit(who int, n text, new_name text, periods jsonb, sure uuid[] default '{}') returns text language sql as $$
  select public.edit_group(pg_temp.who(who), g.id, g.edited_at, new_name, g.court_id, g.play_date, g.skill_level, g.fee, g.contact, periods, sure) ->> 'answer'
  from public.groups g where g.id = pg_temp.g(n) $$;
create function pg_temp.periods(n text) returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', id, 'start', starts, 'end', ends, 'courts', courts, 'capacity', capacity) order by starts)
  from public.group_periods where group_id = pg_temp.g(n) and cancelled_at is null $$;

-- Who can reach it
select ok(not has_table_privilege(r, 'public.admin_changes', p), 'AC-GS-031-7: ' || r || ' cannot ' || p)
from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p;
select ok((select relrowsecurity from pg_class where oid = 'public.admin_changes'::regclass), 'row level security is on');
select ok(not has_function_privilege(r, f, 'execute'), 'AC-GS-031-7: ' || r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['public.forget_old_admin_changes()', 'public.forget_with_new_group()',
  'public.keep_admin_change(uuid,uuid,text[])', 'public.places_taken(uuid)', 'public.periods_now(uuid)']) f;
select ok(not has_function_privilege(r, 'public.admin_changes_of(uuid,uuid)', 'execute'), 'AC-GS-031-3: ' || r || ' cannot ask for it')
from unnest(array['anon', 'authenticated']) r;
select ok(has_function_privilege('service_role', 'public.admin_changes_of(uuid,uuid)', 'execute'), 'the server can ask for it');

-- Everything that counts
create temp table ids as select gen_random_uuid() guest, pg_temp.place(1, 1) place;
select is((select count(*) from public.add_guest(pg_temp.who(3), pg_temp.g('ours'), (select guest from ids), 'Guest', array[pg_temp.p('ours', 2)])), 0::bigint, 'Admin adds a name');
select is(pg_temp.kept('ours'), 'person_added', 'AC-GS-031-5: that is kept');
select count(*) from public.add_guest(pg_temp.who(3), pg_temp.g('ours'), (select guest from ids), 'Guest', array[pg_temp.p('ours', 2)]);
select is((select reason from public.add_guest(pg_temp.who(3), pg_temp.g('ours'), gen_random_uuid(), 'Late', array[pg_temp.p('ours', 2)])), 'full', 'no place is left');
select is(pg_temp.kept('ours'), 'person_added', 'the same name sent twice, or refused, is not kept');
select pg_temp.clear();

select is(public.remove_person(pg_temp.who(3), pg_temp.g('ours'), (select place from ids), false), 'removed', 'Admin takes someone out');
select is(public.remove_person(pg_temp.who(3), pg_temp.g('ours'), (select place from ids), false), 'removed', 'twice is fine');
select is(public.remove_person(pg_temp.who(3), pg_temp.g('ours'), pg_temp.place(0, 1), false), 'organizer', 'the organizer stays');
select is(pg_temp.kept('ours'), 'person_removed', 'AC-GS-031-5: kept once');
select pg_temp.clear();

select is(public.add_back(pg_temp.who(3), pg_temp.g('ours'), (select place from ids), pg_temp.p('ours', 1)), 'added', 'Admin adds them back');
select is(public.add_back(pg_temp.who(3), pg_temp.g('ours'), (select place from ids), pg_temp.p('ours', 1)), 'gone', 'a second time there is nobody');
select is(pg_temp.kept('ours'), 'person_added_back', 'AC-GS-031-5: kept once');
select pg_temp.clear();

select is(pg_temp.edit(3, 'ours', 'Test', pg_temp.periods('ours')), 'saved', 'saved without a change');
select is(pg_temp.kept('ours'), '', 'that is not kept');
select is(pg_temp.edit(3, 'ours', 'Better', pg_temp.periods('ours')), 'saved', 'Admin changes the name');
select is(pg_temp.edit(3, 'ours', 'Better', jsonb_set(pg_temp.periods('ours'), '{1,capacity}', '5')), 'saved', 'the places of a period');
select is(pg_temp.edit(3, 'ours', 'Better', pg_temp.periods('ours') || '[{"start": "21:00", "end": "22:00", "courts": 1, "capacity": 4}]'), 'saved', 'a new period');
select is(pg_temp.edit(3, 'ours', 'Better', pg_temp.periods('ours') - 2), 'saved', 'and takes it away');
select is(pg_temp.kept('ours'), 'details, period_changed, period_added, period_removed', 'AC-GS-031-5: each says what it was');
select pg_temp.clear();
select is(pg_temp.edit(3, 'ours', 'Best', pg_temp.periods('ours') - 0), 'confirm', 'others are in the period');
select is(pg_temp.kept('ours'), '', 'a question is not a change');
select is(pg_temp.edit(3, 'ours', 'Best', jsonb_set(pg_temp.periods('ours') - 0, '{0,courts}', '2') || '[{"start": "21:00", "end": "22:00", "courts": 1, "capacity": 4}]',
  array[pg_temp.p('ours', 1)]), 'saved', 'everything at once, also a period with people');
select is(pg_temp.kept('ours'), 'details+period_added+period_changed+period_removed', 'AC-GS-031-5: one save is kept as one');
select pg_temp.clear();

select is(public.set_group_hidden(pg_temp.who(3), pg_temp.g('ours'), yes), 'done', 'hidden: ' || yes) from unnest(array[true, true, false, false]) yes;
select is(pg_temp.kept('ours'), 'hidden, shown', 'AC-GS-031-5: hiding and showing, each once');
select pg_temp.clear();

-- What fails leaves nothing
select throws_ok('select public.edit_group(pg_temp.who(3), g.id, g.edited_at, g.name, g.court_id, g.play_date, null, null, null, ''[]'', ''{}'') from public.groups g where g.id = pg_temp.g(''ours'')',
  '23514', 'no_periods', 'an edit that fails');
select is(public.set_group_hidden(pg_temp.who(3), pg_temp.g('past'), true), 'locked', 'every period has started');
select is(public.cancel_group(pg_temp.who(3), pg_temp.g('past')), 'started', 'too late to cancel');
select throws_ok('select public.cancel_group(pg_temp.who(2), pg_temp.g(''ours''))', '42501', 'not_allowed', 'someone who may not');
select is((select count(*) from public.admin_changes), 0::bigint, 'nothing is kept of what did not happen');

-- Whose change counts
select is(pg_temp.edit(0, 'ours', 'By the organizer', pg_temp.periods('ours')), 'saved', 'the organizer changes the group');
select is(pg_temp.edit(3, 'mine', 'My own', pg_temp.periods('mine')), 'saved', 'an Admin changes their own group');
select is(public.set_group_hidden(pg_temp.who(3), pg_temp.g('mine'), true), 'done', 'and hides it');
select is((select count(*) from public.admin_changes), 0::bigint, 'AC-GS-031-6: neither is kept');
select is(pg_temp.edit(4, 'mine', 'By another Admin', pg_temp.periods('mine')), 'saved', 'another Admin changes the group of an Admin');
select is(pg_temp.kept('mine'), 'details', 'AC-GS-031-1: that is kept');
select is(public.cancel_group(pg_temp.who(3), pg_temp.g('ours')), 'cancelled', 'Admin cancels') from generate_series(1, 2);
select is(pg_temp.kept('ours'), 'cancelled', 'AC-GS-031-5: kept once');

-- Reading it
select results_eq('select what, admin_name from public.admin_changes_of(pg_temp.who(4), pg_temp.g(''ours''))',
  $$values ('{cancelled}'::text[], 'Test3')$$, 'AC-GS-031-1 and 031-2: another Admin reads who and what, also of a cancelled group');
select ok((select changed_at between now() and clock_timestamp() from public.admin_changes_of(pg_temp.who(4), pg_temp.g('ours'))), 'AC-GS-031-1: and when');
select throws_ok(format('select * from public.admin_changes_of(%L, pg_temp.g(''ours''))', w), '42501', 'not_allowed', 'AC-GS-031-3: ' || who || ' cannot')
from (values (pg_temp.who(0), 'the organizer'), (pg_temp.who(1), 'a player'), (pg_temp.who(2), 'a member outside'), (null, 'a guest')) x (w, who);

-- After 1 year
update public.admin_changes set changed_at = now() - interval '1 year' where group_id = pg_temp.g('ours');
update public.admin_changes set changed_at = now() - interval '1 year' + interval '1 minute' where group_id = pg_temp.g('mine');
select is((select count(*) from public.admin_changes_of(pg_temp.who(4), pg_temp.g('ours'))), 0::bigint, 'AC-GS-031-4: after 1 year nobody reads it');
select is(pg_temp.kept('ours'), '', 'AC-GS-031-4: and it is deleted');
select is(pg_temp.kept('mine'), 'details', 'AC-GS-031-4: a minute younger stays');
update public.admin_changes set changed_at = now() - interval '1 year';
insert into t values ('new', pg_temp.make(0, 2));
select is((select count(*) from public.admin_changes), 0::bigint, 'AC-GS-031-4: a new group of anyone deletes what is old too');

-- Deleting the account of the Admin
select is(pg_temp.edit(3, 'new', 'Changed', pg_temp.periods('new')), 'saved', 'an Admin changes a group');
update public.groups set organizer_id = pg_temp.who(4) where id = pg_temp.g('mine');
delete from public.group_people where user_id = pg_temp.who(3);
select is(public.delete_account(pg_temp.who(3)), 'deleted', 'AC-GS-031-8: and can delete their account');
select results_eq('select what, admin_name from public.admin_changes_of(pg_temp.who(4), pg_temp.g(''new''))',
  $$values ('{details}'::text[], null::text)$$, 'AC-GS-031-8: the change stays, without the name');
select is((select admin_id from public.admin_changes), null, 'AC-GS-031-8: and nothing says who it was');

-- Deleting the account of the organizer
select is(public.delete_account(pg_temp.who(0)), 'deleted', 'AC-GS-031-8: the organizer can delete their account');
select results_eq('select g.organizer_id, c.what from public.groups g join public.admin_changes c on c.group_id = g.id',
  $$values (null::uuid, '{details}'::text[])$$, 'AC-GS-031-8: the change stays, nothing says whose group it was, and deleting is not a change by an Admin');
select * from finish();
rollback;
