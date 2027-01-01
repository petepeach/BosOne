begin;
select plan(5);

select is(
  (select count(*)::int from unnest(array['anon', 'authenticated']) r, unnest(array['select', 'insert', 'update', 'delete']) p
   where has_table_privilege(r, 'public.reset_links', p)), 0, 'guests and members cannot use the reset links');
select ok((select relrowsecurity from pg_class where oid = 'public.reset_links'::regclass), 'row security is on');

create temp table t as select gen_random_uuid() as id;
insert into public.usernames (id, username, email, signup_browser) select id, 'mind_01', 'mind@example.com', 'x' from t;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select id, 'mind@example.com', jsonb_build_object('username_id', id), '{"display_name":"Mind"}' from t;
insert into public.reset_links (token_hash, username_id) select 'link', id from t;
select results_eq($$select expires_at - now(), used_at from public.reset_links where token_hash = 'link'$$,
  $$values (interval '1 hour', null::timestamptz)$$, 'a new link is unused and lasts one hour');
select throws_ok($$insert into public.reset_links (token_hash, username_id) select 'link', id from t$$, '23505', null,
  'a link belongs to one account');
delete from auth.users where id = (select id from t);
select is((select count(*)::int from public.reset_links r, t where r.username_id = t.id), 0, 'links go away with the account');

select * from finish();
rollback;
