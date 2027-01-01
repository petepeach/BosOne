begin;
select plan(20);

select ok(not has_function_privilege(r, 'public.delete_account(uuid)', 'execute'), r || ' cannot delete accounts')
from unnest(array['anon', 'authenticated']) r;

create temp table t as
select gen_random_uuid() as id, n as username, n || '@example.com' as email from unnest(array['mind_01', 'pete_02']) n;
insert into public.usernames (id, username, email, signup_browser) select id, username, email, 'x' from t;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select id, email, jsonb_build_object('username_id', id), jsonb_build_object('display_name', 'Name of ' || username) from t;
insert into public.sessions (token_hash, user_id, expires_at)
select username || d, id, now() + interval '1 day' from t, unnest(array['phone', 'computer']) d;
insert into public.email_links (token_hash, username_id) select username, id from t;
insert into public.email_sends (email) select k || email from t, unnest(array['', 'reset:']) k;
insert into public.reset_links (token_hash, username_id) select username, id from t;
-- One of them is Admin and looks after a court.
update public.profiles set is_admin = true where id = (select id from t where username = 'mind_01');
create temp table court as
select public.save_court(id, null, 'test court', 'พระนคร', 'x', '2026-01-01', null, null, null, null, null, false) as id
from t where username = 'mind_01';
create temp table courts_before as select * from public.courts;
insert into public.usernames (username, email, signup_browser) values ('again_01', 'mind_01@example.com', 'y');
insert into auth.audit_log_entries (instance_id, id, payload)
select '00000000-0000-0000-0000-000000000000', gen_random_uuid(), p from t, lateral (values
  (json_build_object('action', 'login', 'actor_id', id, 'actor_username', email)),
  (json_build_object('action', 'user_signedup', 'actor_username', 'service_role', 'traits', json_build_object('user_id', id, 'user_email', email)))
) v (p);

-- Every place that still names a person
create function pg_temp.traces(who text) returns int language sql as $$
  select (select count(*) from auth.users u where u::text like '%' || who || '%')::int
    + (select count(*) from auth.audit_log_entries a where a.payload::text like '%' || who || '%')::int
    + (select count(*) from public.profiles p where p::text like '%' || who || '%')::int
    + (select count(*) from public.usernames n where n::text like '%' || who || '%')::int
    + (select count(*) from public.email_links l where l::text like '%' || who || '%')::int
    + (select count(*) from public.reset_links l where l::text like '%' || who || '%')::int
    + (select count(*) from public.email_sends s where s::text like '%' || who || '%')::int
    + (select count(*) from public.sessions s where s::text like '%' || who || '%')::int
$$;
create temp table before as select username, pg_temp.traces(username) as traces from t;
select is((select traces from before where username = 'mind_01'), 12, 'the test sees the person in every table');

-- Stands in for a group: it points to the person and does not let go.
create table public.stand_in_group (organizer_id uuid not null references public.profiles (id));
insert into public.stand_in_group select id from t where username = 'mind_01';
select is(public.delete_account((select id from t where username = 'mind_01')), 'in_use', 'someone with a group is not deleted');
select is(pg_temp.traces('mind_01'), 12, 'and nothing at all has changed');
select is((select count(*)::int from public.session_member('mind_01phone')), 1, 'and they are still logged in');

delete from public.stand_in_group;
select is(public.delete_account((select id from t where username = 'mind_01')), 'deleted', 'without a group it works');
select is(pg_temp.traces('mind_01'), 0, 'username, email and name are gone everywhere');
select is_empty($$select * from public.session_member('mind_01phone')$$, 'logged out on this device');
select is_empty($$select * from public.session_member('mind_01computer')$$, 'and on the other one');
select set_eq('select * from public.courts', 'select * from courts_before', 'the courts of an Admin stay as they were');
select throws_ok(
  $$select public.set_court_hidden((select id from t where username = 'mind_01'), (select id from court), true)$$,
  '42501', 'not_admin', 'the deleted Admin can change nothing');
update public.profiles set is_admin = true where id = (select id from t where username = 'pete_02');
select lives_ok(
  $$select public.set_court_hidden((select id from t where username = 'pete_02'), (select id from court), true)$$,
  'another Admin takes over the court');
select is((select is_hidden from public.courts where id = (select id from court)), true, 'and hides it');
update public.profiles set is_admin = false where id = (select id from t where username = 'pete_02');
select is((select is_admin from public.profiles where id = (select id from t where username = 'mind_01')), null, 'nobody is left with the Admin rights');
select is(pg_temp.traces('pete_02'), (select traces from before where username = 'pete_02'), 'other people keep everything');
select is((select count(*)::int from public.session_member('pete_02phone')), 1, 'and stay logged in');
select is(public.delete_account((select id from t where username = 'mind_01')), 'deleted', 'asking twice is fine');

select isnt(public.claim_username('mind_01', 'mind_01@example.com', 'z'), null, 'the username and email can be used again');

-- An account from another way to log in has no username, and may have no email.
insert into auth.users (id) values ('00000000-0000-0000-0000-00000000f00d');
insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-00000000f00d', 'No email');
select is(public.delete_account('00000000-0000-0000-0000-00000000f00d'), 'deleted', 'an account without an email works too');

select * from finish();
rollback;
