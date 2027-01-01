begin;
select plan(31);

create function pg_temp.sign_up(claim uuid, address text) returns uuid language sql as $$
  -- In two steps, as Supabase does it
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
  values (gen_random_uuid(), address, '{"provider":"email"}', '{"display_name":"Test"}');
  update auth.users set raw_app_meta_data = raw_app_meta_data || jsonb_build_object('username_id', claim)
  where email = address returning id
$$;

-- Nobody but the server reaches the tables or functions
select is(
  (select count(*)::int from unnest(array['anon', 'authenticated']) r,
    unnest(array['profiles', 'usernames', 'email_links', 'email_sends']) t,
    unnest(array['select', 'insert', 'update', 'delete']) p
   where has_table_privilege(r, 'public.' || t, p)), 0, 'guests and members cannot use any sign up table');
select is(
  (select count(*)::int from pg_class where relnamespace = 'public'::regnamespace
    and relname in ('profiles', 'usernames', 'email_links', 'email_sends') and relrowsecurity), 4, 'row security is on');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array['public.claim_username(text,text,text)', 'public.pending_sign_up(text)', 'public.account_by_email(text)',
    'public.link_state(text)', 'public.take_mail_slot(text,int)', 'public.attach_username()']) f;

-- Reserving a username
create temp table t (name text primary key, id uuid);
insert into t values ('first', public.claim_username('mind_01', 'wrong@example.com', 'browser-a'));
select isnt((select id from t where name = 'first'), null, 'a free username is reserved');
insert into t select 'user', pg_temp.sign_up(id, 'wrong@example.com') from t where name = 'first';
select is((select display_name from public.profiles where id = (select id from t where name = 'user')), 'Test',
  'the profile is created with the account');
insert into public.email_links (token_hash, username_id) select 'old-link', id from t where name = 'first';
select is((select usable from public.link_state('old-link')), true, 'a new link works');
select is((select round(extract(epoch from expires_at - now()) / 3600)::int from public.email_links where token_hash = 'old-link'), 24,
  'a link lasts 24 hours');

select is(public.claim_username('mind_01', 'x@example.com', 'browser-b'), null, 'another browser cannot replace the account');
update public.usernames set login_browser = 'browser-c' where username = 'mind_01';
select is(public.claim_username('mind_01', 'x@example.com', 'browser-c'), null, 'a browser that only logged in cannot replace it');
select is((select count(*)::int from auth.users where email = 'wrong@example.com'), 1, 'the first account is still there');

insert into t values ('second', public.claim_username('mind_01', 'right@example.com', 'browser-a'));
select isnt((select id from t where name = 'second'), null, 'the same browser replaces the account');
select is((select count(*)::int from auth.users where email = 'wrong@example.com'), 0, 'the first account is gone');
select is((select count(*)::int from public.link_state('old-link')), 0, 'the first link no longer works');

insert into t select 'user2', pg_temp.sign_up(id, 'right@example.com') from t where name = 'second';
insert into public.email_links (token_hash, username_id) select 'new-link', id from t where name = 'second';
update auth.users set email_confirmed_at = now() where id = (select id from t where name = 'user2');
select is(public.claim_username('mind_01', 'x@example.com', 'browser-a'), null, 'a confirmed account is never replaced');
select is((select usable from public.link_state('new-link')), false, 'a link works once');

-- Everything else
select throws_ok($$insert into public.usernames (username, email, signup_browser) values ('Mind', 'a@example.com', 'x')$$,
  '23514', null, 'the database refuses a username with capitals');
select throws_ok($$select pg_temp.sign_up(gen_random_uuid(), 'z@example.com')$$, 'P0001', null,
  'no account without a reserved username');
select lives_ok($$update auth.users set raw_app_meta_data = raw_app_meta_data || '{"other":1}' where email = 'right@example.com'$$,
  'changing other app data later is fine');
select lives_ok($$insert into auth.users (id, raw_app_meta_data) values (gen_random_uuid(), '{"provider":"custom:line"}')$$,
  'accounts made in another way are left alone');
select is(array[public.take_mail_slot('m@example.com', 10), public.take_mail_slot('m@example.com', 10)], array[true, false],
  'one email a minute for each address');

select * from finish();
rollback;
