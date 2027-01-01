begin;
select plan(17);

select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot run ' || f)
from unnest(array['anon', 'authenticated']) r,
  unnest(array['public.session_outside_account(text)', 'public.check_account()', 'public.check_single_login()',
    'public.forget_unfinished_logins()']) f;

create function pg_temp.outside(provider text, address text, given jsonb) returns uuid language sql as $$
  insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
  values (gen_random_uuid(), address, jsonb_build_object('provider', provider), given) returning id
$$;
create function pg_temp.identity(account uuid, provider text) returns void language sql as $$
  insert into auth.identities (provider_id, user_id, identity_data, provider) values (gen_random_uuid(), account, '{}', provider)
$$;

-- Who gets an account
select throws_ok($$insert into auth.users (id, email, raw_app_meta_data) values (gen_random_uuid(), 'a@example.com', '{"provider":"email"}')$$,
  'P0001', 'username is not reserved', 'nobody signs up around the form');
select throws_ok($$insert into auth.users (id, raw_app_meta_data) values (gen_random_uuid(), '{}')$$,
  'P0001', 'username is not reserved', 'no account without an email or a provider');
select throws_ok($$select pg_temp.outside('custom:google', 'a@example.com', '{}')$$,
  'P0001', 'an outside account has no email', 'Google never brings an email');

create temp table t (name text primary key, id uuid);
insert into t values ('line', pg_temp.outside('custom:line', null, '{"name":"Mind"}'));
select throws_ok($$update auth.users set email = 'a@example.com' where id = (select id from t)$$,
  'P0001', 'an outside account has no email', 'nor later');

-- One way to log in
select lives_ok($$select pg_temp.identity(id, 'custom:line') from t$$, 'the first way to log in');
select throws_ok($$select pg_temp.identity(id, 'custom:google') from t$$,
  'P0001', 'an account has one way to log in', 'a second way is never joined');

-- The account behind a session
insert into public.sessions (token_hash, user_id, expires_at)
select s.hash, t.id, now() + s.lasts from t, (values ('now', interval '1 day'), ('old', '0')) s (hash, lasts);
select results_eq($$select way, given_name, named from public.session_outside_account('now')$$,
  $$values ('line', 'Mind', false)$$, 'a new person still has to choose a name');
select is_empty($$select * from public.session_member('now')$$, 'and is not a member yet');
insert into public.profiles (id, display_name) select id, 'มายด์' from t;
select results_eq($$select m.display_name, m.username, a.named from public.session_member('now') m, public.session_outside_account('now') a$$,
  $$values ('มายด์', null::text, true)$$, 'with a name they are');

select * from finish();
rollback;
