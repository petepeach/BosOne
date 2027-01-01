-- Who may read and change courts. Run with: npm run test:db
begin;
select plan(19);

select is((select count(*) from public.districts), 50::bigint, 'there are 50 districts');

insert into public.courts (name, district, address, checked_on, is_hidden)
values ('test shown', 'พระนคร', 'test', '2026-01-01', false),
       ('test hidden', 'พระนคร', 'test', '2026-01-01', true);

select throws_ok($$insert into public.courts (name, district, address, checked_on) values ('x', 'เชียงใหม่', 'x', '2026-01-01')$$,
  '23503', null, 'a court must be in one of the 50 districts');
select throws_ok($$insert into public.courts (name, district, address, checked_on) values ('  ', 'พระนคร', 'x', '2026-01-01')$$,
  '23514', null, 'a court must have a name');
select throws_ok($$insert into public.courts (name, district, address, checked_on, latitude) values ('x', 'พระนคร', 'x', '2026-01-01', 13)$$,
  '23514', null, 'a position needs both numbers');
select lives_ok($$insert into public.courts (name, district, address, checked_on) values ('test bare', 'พระนคร', 'x', '2026-01-01')$$,
  'phone, hours, price and position may be missing');

-- Guest
set local role anon;
select is((select count(*) from public.courts where name = 'test shown'), 1::bigint, 'a guest sees a shown court');
select is((select count(*) from public.courts where name = 'test hidden' or is_hidden), 0::bigint, 'a guest never sees a hidden court');
select lives_ok($$select phone, latitude, longitude from public.courts$$, 'a guest reads phone and position');
select throws_ok($$insert into public.courts (name, district, address, checked_on) values ('x', 'พระนคร', 'x', '2026-01-01')$$,
  '42501', null, 'a guest cannot add a court');
select throws_ok($$update public.courts set is_hidden = false$$, '42501', null, 'a guest cannot change a court');
select throws_ok($$delete from public.courts$$, '42501', null, 'a guest cannot delete a court');
select throws_ok($$insert into public.districts values ('x')$$, '42501', null, 'a guest cannot add a district');

-- Logged in: Member, Player and Organizer. Admin gets more rights in a later ticket.
set local role authenticated;
select is((select count(*) from public.courts where name = 'test shown'), 1::bigint, 'a member sees a shown court');
select is((select count(*) from public.courts where name = 'test hidden' or is_hidden), 0::bigint, 'a member never sees a hidden court');
select lives_ok($$select phone, latitude, longitude from public.courts$$, 'a member reads phone and position');
select throws_ok($$insert into public.courts (name, district, address, checked_on) values ('x', 'พระนคร', 'x', '2026-01-01')$$,
  '42501', null, 'a member cannot add a court');
select throws_ok($$update public.courts set is_hidden = false$$, '42501', null, 'a member cannot change a court');
select throws_ok($$delete from public.courts$$, '42501', null, 'a member cannot delete a court');
select throws_ok($$insert into public.districts values ('x')$$, '42501', null, 'a member cannot add a district');

select * from finish();
rollback;
