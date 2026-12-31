-- The 50 districts of Bangkok. lib/districts.ts has the same list, and a test compares them.
create table public.districts (
  name text primary key
);

insert into public.districts (name) values
  ('คลองเตย'), ('คลองสาน'), ('คลองสามวา'), ('คันนายาว'), ('จตุจักร'),
  ('จอมทอง'), ('ดอนเมือง'), ('ดินแดง'), ('ดุสิต'), ('ตลิ่งชัน'),
  ('ทวีวัฒนา'), ('ทุ่งครุ'), ('ธนบุรี'), ('บางกอกน้อย'), ('บางกอกใหญ่'),
  ('บางกะปิ'), ('บางขุนเทียน'), ('บางเขน'), ('บางคอแหลม'), ('บางแค'),
  ('บางซื่อ'), ('บางนา'), ('บางบอน'), ('บางพลัด'), ('บางรัก'),
  ('บึงกุ่ม'), ('ปทุมวัน'), ('ประเวศ'), ('ป้อมปราบศัตรูพ่าย'), ('พญาไท'),
  ('พระโขนง'), ('พระนคร'), ('ภาษีเจริญ'), ('มีนบุรี'), ('ยานนาวา'),
  ('ราชเทวี'), ('ราษฎร์บูรณะ'), ('ลาดกระบัง'), ('ลาดพร้าว'), ('วังทองหลาง'),
  ('วัฒนา'), ('สวนหลวง'), ('สะพานสูง'), ('สัมพันธวงศ์'), ('สาทร'),
  ('สายไหม'), ('หนองแขม'), ('หนองจอก'), ('หลักสี่'), ('ห้วยขวาง');

create table public.courts (
  id bigint generated always as identity primary key,
  name text not null check (btrim(name) <> ''),
  district text not null references public.districts (name) on update cascade,
  address text not null check (btrim(address) <> ''),
  phone text check (btrim(phone) <> ''),
  -- Text, because one court can have several hours and prices, such as "180 (ก่อน 17:00), 220 (หลัง 17:00)".
  -- The price is in baht for one hour. The page adds the unit.
  opening_hours text check (btrim(opening_hours) <> ''),
  price text check (btrim(price) <> ''),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  checked_on date not null,
  is_hidden boolean not null default false,
  check ((latitude is null) = (longitude is null))
);

create index courts_district_idx on public.courts (district);

-- Everyone may read courts that are not hidden. Nobody may change anything through the API yet.
alter table public.districts enable row level security;
alter table public.courts enable row level security;

revoke all on public.districts, public.courts from anon, authenticated;
grant select on public.courts to anon, authenticated;

create policy "Everyone reads courts that are not hidden"
  on public.courts for select
  to anon, authenticated
  using (not is_hidden);
