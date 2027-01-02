-- Wrong passwords are counted for each username. Many at the same moment are in e2e/login-tries.spec.ts.
begin;
select plan(26);

select is((select count(*)::int from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['select', 'insert', 'update', 'delete']) p
  where has_table_privilege(r, 'public.login_tries', p)), 0, 'nobody uses the table directly');
select ok((select relrowsecurity from pg_class where oid = 'public.login_tries'::regclass), 'row security is on');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array['public.take_login_try(text,int,int)', 'public.forget_login_tries(text)', 'public.return_login_try(text)', 'public.login_key(text)']) f;

create function pg_temp.try(who text default 'zq_mind') returns boolean language sql as $$ select public.take_login_try(who, 10, 15) $$;
create function pg_temp.later(minutes numeric, who text default 'zq_mind') returns void language sql as $$
  update public.login_tries set last_at = last_at - minutes * interval '1 minute' where username_hash = public.login_key(who) $$;

select is((select string_agg(pg_temp.try()::text, ' ') from generate_series(1, 9)), repeat('true ', 8) || 'true', 'AC-LG-004-5: nine times are fine');
select is(pg_temp.try(), true, 'AC-LG-004-5: so is the tenth');
select is(pg_temp.try(), false, 'AC-LG-004-5: the eleventh has to wait');
select is(pg_temp.try('ZQ_Mind'), false, 'capitals do not help');
select is(pg_temp.try('zq_other'), true, 'another username is not affected');
select pg_temp.later(14.9);
select is(pg_temp.try(), false, 'not yet after almost 15 minutes');
select pg_temp.later(0.2);
select is(pg_temp.try(), true, 'AC-LG-004-5: after 15 minutes it works, and asking meanwhile did not make it longer');
select is((select string_agg(pg_temp.try()::text, ' ') from generate_series(2, 11)), repeat('true ', 9) || 'false', 'and the count starts again');

select public.forget_login_tries('zq_mind');
select is((select string_agg(pg_temp.try()::text, ' ') from generate_series(1, 11)), repeat('true ', 10) || 'false', 'a right password starts the count again');

select public.return_login_try('zq_other');
select is((select string_agg(pg_temp.try('zq_other')::text, ' ') from generate_series(1, 11)), repeat('true ', 10) || 'false', 'a try that nobody looked at does not count');
select public.return_login_try('zq_nobody');
select is((select count(*)::int from public.login_tries where username_hash = public.login_key('zq_nobody')), 0, 'giving back what was never taken does nothing');

select is((select count(*)::int from public.login_tries l where l::text like '%zq_%'), 0, 'what was typed is not kept');
select lives_ok($$select pg_temp.try(repeat('ก', 5000))$$, 'a very long username is no problem');
select pg_temp.later(16, 'zq_other');
select pg_temp.try('zq_third');
select is((select count(*)::int from public.login_tries where username_hash = public.login_key('zq_other')), 0, 'old counts are thrown away');

-- Together with the account
create temp table a as select gen_random_uuid() as id;
insert into public.usernames (id, username, email, signup_browser) select id, 'zq_mind', 'zq_mind@example.com', 'x' from a;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select id, 'zq_mind@example.com', jsonb_build_object('username_id', id), '{"display_name":"Mind"}' from a;
select is(pg_temp.try(), false, 'still waiting');
select public.delete_account(id) from a;
select is((select count(*)::int from public.login_tries where username_hash = public.login_key('zq_mind')), 0, 'AC-LG-014-6: deleting the account removes the count');

select * from finish();
rollback;
