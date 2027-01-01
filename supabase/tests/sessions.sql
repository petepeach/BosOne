begin;
select plan(11);

select is(
  (select count(*)::int from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p
   where has_table_privilege(r, 'public.sessions', p)), 0, 'guests and members cannot use the sessions table');
select ok((select relrowsecurity from pg_class where oid = 'public.sessions'::regclass), 'row security is on');
select ok(not has_function_privilege(r, 'public.session_member(text)', 'execute'), r || ' cannot ask who is logged in')
from unnest(array['anon', 'authenticated']) r;

create temp table t as select gen_random_uuid() as id;
insert into public.usernames (id, username, email, signup_browser) select id, 'mind_01', 'mind@example.com', 'x' from t;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select id, 'mind@example.com', jsonb_build_object('username_id', id), '{"display_name":"Mind"}' from t;
insert into public.sessions (token_hash, user_id, expires_at)
select s.hash, t.id, now() + s.lasts from t, (values ('phone', interval '1 minute'), ('computer', '30 days'), ('old', '0')) s (hash, lasts);

select results_eq($$select display_name, username from public.session_member('phone')$$, $$values ('Mind', 'mind_01')$$,
  'a session gives the name and username');
select is((select count(*)::int from public.session_member('computer')), 1, 'two browsers can be logged in together');
select is_empty($$select * from public.session_member('old')$$, 'a session that has ended gives nobody');
select is_empty($$select * from public.session_member('made-up')$$, 'an unknown session gives nobody');
delete from public.sessions where token_hash = 'phone';
select is_empty($$select * from public.session_member('phone')$$, 'logged out on one');
select is((select count(*)::int from public.session_member('computer')), 1, 'still logged in on the other');
delete from auth.users where id = (select id from t);
select is((select count(*)::int from public.sessions s, t where s.user_id = t.id), 0, 'sessions go away with the account');

select * from finish();
rollback;
