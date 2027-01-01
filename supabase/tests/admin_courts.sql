-- Only Admin adds, changes, hides and shows courts. Run with: npm run test:db
begin;
select plan(43);

create temp table t (who text primary key, id uuid default gen_random_uuid());
insert into t (who) values ('admin'), ('member');
insert into public.usernames (id, username, email, signup_browser) select id, who || '_01', who || '@example.com', 'x' from t;
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data)
select id, who || '@example.com', jsonb_build_object('username_id', id), jsonb_build_object('display_name', who) from t;
select is((select count(*)::int from public.profiles p join t using (id) where p.is_admin), 0, 'nobody starts as Admin');
update public.profiles set is_admin = true where id = (select id from t where who = 'admin');
insert into public.sessions (token_hash, user_id, expires_at) select who, id, now() + interval '1 day' from t;
select results_eq($$select username, is_admin from public.session_member('admin')$$, $$values ('admin_01', true)$$, 'a session tells who is Admin');
select results_eq($$select username, is_admin from public.session_member('member')$$, $$values ('member_01', false)$$, 'and who is not');

-- Short forms for the tests
create function pg_temp.save(
  who text, id bigint default null, name text default 'test a', day date default '2026-01-01', phone text default null,
  hours text default null, same_ok boolean default false, district text default 'พระนคร', lat float default null
) returns bigint language sql as $$
  select public.save_court((select t.id from t where t.who = $1), $2, $3, $8, 'x', $4, $5, $6, null, $9, $9, $7) $$;
create function pg_temp.hide(who text, name text, hidden boolean) returns void language sql as $$
  select public.set_court_hidden((select t.id from t where t.who = $1), (select id from public.courts c where c.name = $2), $3) $$;

select lives_ok($$select pg_temp.save('admin')$$, 'Admin adds a court');
select is((select is_hidden from public.courts where name = 'test a'), false, 'a new court is shown');

select throws_ok($$select pg_temp.save('member', name => 'no')$$, '42501', 'not_admin', 'a member cannot add a court');
select throws_ok($$select pg_temp.save('nobody', name => 'no')$$, '42501', 'not_admin', 'nobody cannot add a court');
select throws_ok($$select pg_temp.save('member', (select id from public.courts where name = 'test a'), 'no')$$,
  '42501', 'not_admin', 'a member cannot change a court');
select throws_ok($$select pg_temp.hide('member', 'test a', true)$$, '42501', 'not_admin', 'a member cannot hide a court');
select is((select count(*)::int from public.courts where name = 'no'), 0, 'and nothing changed');

select throws_ok($$select pg_temp.save('admin', name => ' TEST  A ')$$, '23505', 'same_name', 'asks about the same name in the same district');
select lives_ok($$select pg_temp.save('admin', name => 'test a', district => 'สาทร')$$, 'the same name in another district is fine');
select lives_ok($$select pg_temp.save('admin', (select min(id) from public.courts where name = 'test a'))$$, 'a court is not its own double');
select lives_ok($$select pg_temp.save('admin', name => 'test a', same_ok => true)$$, 'the same name is saved after asking');

select lives_ok($$select pg_temp.hide('admin', 'test b', true) from pg_temp.save('admin', name => 'test b')$$, 'Admin hides a court');
select is((select is_hidden from public.courts where name = 'test b'), true, 'it is hidden');
select throws_ok($$select pg_temp.save('admin', name => 'test b')$$, '23505', 'same_name', 'a hidden court counts for the same name');
select lives_ok($$select pg_temp.save('admin', (select id from public.courts where name = 'test b'), 'test b', '2026-02-02')$$, 'Admin changes a hidden court');
select is((select is_hidden from public.courts where name = 'test b' and checked_on = '2026-02-02'), true, 'and it stays hidden');
select lives_ok($$select pg_temp.hide('admin', 'test b', false)$$, 'Admin shows it again');
select is((select is_hidden from public.courts where name = 'test b'), false, 'it is shown');
select throws_ok($$select pg_temp.save('admin', 0, 'missing')$$, 'P0002', 'no_court', 'a court that does not exist cannot be changed');
select throws_ok($$select pg_temp.hide('admin', 'missing', true)$$, 'P0002', 'no_court', 'or hidden');

select lives_ok($$select pg_temp.save('admin', name => 'today', day => public.thai_day(now()))$$, 'checked today is fine');
select throws_ok($$select pg_temp.save('admin', name => 'x', day => public.thai_day(now()) + 1)$$, '23514', 'future_date', 'checked tomorrow is not');

select lives_ok(format($$select pg_temp.save('admin', name => %L, phone => %L)$$, p, p), 'phone ' || p)
from unnest(array['02-000-0001', '080-000-0001']) p;
select throws_ok(format($$select pg_temp.save('admin', name => 'x', phone => %L)$$, p), '23514', 'bad_phone', 'not a phone: ' || p)
from unnest(array['020000001', '+66 2 000 0001', '๐๒-๐๐๐-๐๐๐๑', '053-000-000', '02-000-0001 ต่อ 5']) p;
select lives_ok(format($$select pg_temp.save('admin', name => %L, hours => %L)$$, h, h), 'hours ' || h)
from unnest(array['09:00–23:00', '08:00–24:00', 'จ.-ศ. 10:00–23:00, ส.-อา. 09:00–22:00']) h;
select throws_ok(format($$select pg_temp.save('admin', name => 'x', hours => %L)$$, h), '23514', 'bad_hours', 'not hours: ' || h)
from unnest(array['09:00-23:00', '9:00–23:00', '09:00–24:30', '10:00–22:00 ทุกวัน']) h;

-- The public API
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f)
from unnest(array['anon', 'authenticated']) r, unnest(array[
  'public.save_court(uuid, bigint, text, text, text, date, text, text, text, double precision, double precision, boolean)',
  'public.set_court_hidden(uuid, bigint, boolean)']) f;

select * from finish();
rollback;
