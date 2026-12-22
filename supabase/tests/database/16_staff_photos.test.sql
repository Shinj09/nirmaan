-- Staff photos: a private bucket. Team members can open them; only the owner and admins add, replace or delete them.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('e6100000-0000-0000-0000-000000000001', 'sp-owner@test.invalid'),
  ('e6100000-0000-0000-0000-000000000002', 'sp-admin@test.invalid'),
  ('e6100000-0000-0000-0000-000000000003', 'sp-teacher@test.invalid'),
  ('e6100000-0000-0000-0000-000000000004', 'sp-guardian@test.invalid'),
  ('e6100000-0000-0000-0000-000000000005', 'sp-other-owner@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('e6200000-0000-0000-0000-000000000001', 'e6100000-0000-0000-0000-000000000001', 'Test Photo School', 'test-photo-school', 'school'),
  ('e6200000-0000-0000-0000-000000000002', 'e6100000-0000-0000-0000-000000000005', 'Test Photo Shop', 'test-photo-shop', 'shop');
insert into public.memberships (business_id, user_id, role) values
  ('e6200000-0000-0000-0000-000000000001', 'e6100000-0000-0000-0000-000000000002', 'admin'),
  ('e6200000-0000-0000-0000-000000000001', 'e6100000-0000-0000-0000-000000000003', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name) values
  ('e6300000-0000-0000-0000-000000000001', 'e6200000-0000-0000-0000-000000000001', 'staff', 'Test Teacher', ''),
  ('e6300000-0000-0000-0000-000000000002', 'e6200000-0000-0000-0000-000000000001', 'student', 'Test Pupil', 'Grade 3');
insert into public.guardian_links (business_id, person_id, user_id, relation) values
  ('e6200000-0000-0000-0000-000000000001', 'e6300000-0000-0000-0000-000000000002', 'e6100000-0000-0000-0000-000000000004', 'Mother');

-- A staff photo file name, as the app makes it: <business id>/<random id>.<jpg|webp>. Business 1 is the school, 2 the shop.
create function pg_temp.photo(biz int, file int, ext text default 'webp') returns text language sql as $$
  select format('e6200000-0000-0000-0000-%s/e6f00000-0000-0000-0000-%s.%s', lpad(biz::text, 12, '0'), lpad(file::text, 12, '0'), ext)
$$;
create function pg_temp.files(biz int) returns int language sql as $$
  select count(*)::int from storage.objects
  where bucket_id = 'staff-photos' and name like 'e6200000-0000-0000-0000-' || lpad(biz::text, 12, '0') || '/%'
$$;

-- The bucket and its file names.
select is((select public from storage.buckets where id = 'staff-photos'), false, 'the staff photo bucket is private');
select is((select allowed_mime_types from storage.buckets where id = 'staff-photos'), array['image/jpeg', 'image/webp'],
  'it takes only the JPG and WebP files the app makes');
select is(public.staff_photo_business(pg_temp.photo(1, 1)), 'e6200000-0000-0000-0000-000000000001'::uuid,
  'a photo belongs to the business named by its folder');
select is(public.staff_photo_business('../e6f00000-0000-0000-0000-000000000001.webp'), null::uuid, 'odd folder names belong to no business');
select is(public.staff_photo_business('e6200000-0000-0000-0000-000000000001/x/e6f00000-0000-0000-0000-000000000001.webp'), null::uuid,
  'nor do extra folders');
select is(public.staff_photo_business(pg_temp.photo(1, 1, 'png')), null::uuid, 'nor other file types');

-- One photo in each business, saved by its owner (as the Storage API does).
insert into storage.objects (bucket_id, name, owner_id) values
  ('staff-photos', pg_temp.photo(1, 1), 'e6100000-0000-0000-0000-000000000001'),
  ('staff-photos', pg_temp.photo(2, 2, 'jpg'), 'e6100000-0000-0000-0000-000000000005');

-- Opening photos.
set local role anon;
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos'), 0, 'visitors see no staff photos');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.photo(1, 9)),
  '42501', null, 'and cannot upload one');

set local role authenticated;
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000003';
select is((select array_agg(name) from storage.objects where bucket_id = 'staff-photos'), array[pg_temp.photo(1, 1)],
  'a staff member sees the photos of their own business, and only those');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000004';
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos'), 0, 'a guardian of the school sees none');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000005';
select is((select array_agg(name) from storage.objects where bucket_id = 'staff-photos'), array[pg_temp.photo(2, 2, 'jpg')],
  'another business sees only its own');

-- Uploading.
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000001';
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('staff-photos', %L, auth.uid()::text)$$, pg_temp.photo(1, 3)),
  'the owner can upload a staff photo');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000002';
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('staff-photos', %L, auth.uid()::text)$$, pg_temp.photo(1, 4, 'jpg')),
  'so can an admin');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.photo(2, 5)),
  '42501', null, 'but not into another business''s folder');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.photo(1, 5, 'png')),
  '42501', null, 'and only with the file names the app makes');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000003';
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.photo(1, 6)),
  '42501', null, 'a staff member cannot upload one');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000004';
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('staff-photos', %L)$$, pg_temp.photo(1, 7)),
  '42501', null, 'nor can a guardian');

-- Replacing.
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000003';
update storage.objects set metadata = '{"changed": "by staff"}' where bucket_id = 'staff-photos';
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos' and metadata ? 'changed'), 0,
  'a staff member cannot replace a photo');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000005';
update storage.objects set metadata = '{"changed": "by another business"}' where bucket_id = 'staff-photos';
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000002';
select is((select count(*)::int from storage.objects where bucket_id = 'staff-photos' and metadata ? 'changed'), 0,
  'nor can another business');
select lives_ok(format($$update storage.objects set metadata = '{"changed": "by admin"}' where bucket_id = 'staff-photos' and name = %L$$, pg_temp.photo(1, 1)),
  'an admin can replace one');
select is((select metadata ->> 'changed' from storage.objects where bucket_id = 'staff-photos' and name = pg_temp.photo(1, 1)), 'by admin',
  'and the change is saved');
select throws_ok(format($$update storage.objects set name = %L where bucket_id = 'staff-photos' and name = %L$$, pg_temp.photo(2, 1), pg_temp.photo(1, 1)),
  '42501', null, 'but cannot move it into another business''s folder');

-- Deleting. The Storage API turns off the guard against deleting files by hand; this does the same.
set local storage.allow_delete_query = 'true';
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000003';
delete from storage.objects where bucket_id = 'staff-photos';
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000005';
delete from storage.objects where bucket_id = 'staff-photos' and name like 'e6200000-0000-0000-0000-000000000001/%';
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000001';
select is(pg_temp.files(1), 3, 'staff members and other businesses cannot delete the school''s photos');
select lives_ok(format($$delete from storage.objects where bucket_id = 'staff-photos' and name = %L$$, pg_temp.photo(1, 3)), 'the owner can delete one');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000002';
select lives_ok(format($$delete from storage.objects where bucket_id = 'staff-photos' and name = %L$$, pg_temp.photo(1, 4, 'jpg')), 'so can an admin');
select is(pg_temp.files(1), 1, 'both files are gone');
reset storage.allow_delete_query;

-- A person's photo (people.photo_path).
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000001';
select lives_ok(format($$update public.people set photo_path = %L where id = 'e6300000-0000-0000-0000-000000000001'$$, pg_temp.photo(1, 1)),
  'the owner gives a staff member a photo');
select throws_ok(format($$update public.people set photo_path = %L where id = 'e6300000-0000-0000-0000-000000000001'$$, pg_temp.photo(2, 2, 'jpg')),
  '23514', null, 'it must be a file of the same business');
select throws_ok($$update public.people set photo_path = 'e6200000-0000-0000-0000-000000000001/photo.png' where id = 'e6300000-0000-0000-0000-000000000001'$$,
  '23514', null, 'with a file name the app makes');
select throws_ok(format($$update public.people set photo_path = %L where id = 'e6300000-0000-0000-0000-000000000002'$$, pg_temp.photo(1, 1)),
  '23514', null, 'students never have photos');
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000003';
update public.people set photo_path = null where id = 'e6300000-0000-0000-0000-000000000001';
select is((select photo_path from public.people where id = 'e6300000-0000-0000-0000-000000000001'), pg_temp.photo(1, 1),
  'a staff member cannot change or remove it');

-- Old public links (people.photo_url) are kept or cleared, never set again.
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000001';
select throws_ok($$insert into public.people (business_id, kind, full_name, photo_url) values ('e6200000-0000-0000-0000-000000000001', 'staff', 'Test New',
  'https://x.test/storage/v1/object/public/business-media/e6200000-0000-0000-0000-000000000001/a.jpg')$$,
  '23514', null, 'a new person cannot get a public photo link');
reset role;
alter table public.people disable trigger people_no_public_photo;
insert into public.people (id, business_id, kind, full_name, photo_url) values
  ('e6300000-0000-0000-0000-000000000003', 'e6200000-0000-0000-0000-000000000001', 'staff', 'Test Old Photo',
   'https://x.test/storage/v1/object/public/business-media/e6200000-0000-0000-0000-000000000001/old.jpg');
alter table public.people enable trigger people_no_public_photo;
set local role authenticated;
set local request.jwt.claim.sub = 'e6100000-0000-0000-0000-000000000001';
select lives_ok($$update public.people set full_name = 'Test Old Photo Two', photo_url = photo_url where id = 'e6300000-0000-0000-0000-000000000003'$$,
  'a photo saved before the change keeps its link when other details are edited');
select throws_ok($$update public.people set photo_url = 'https://x.test/storage/v1/object/public/business-media/e6200000-0000-0000-0000-000000000001/new.jpg'
  where id = 'e6300000-0000-0000-0000-000000000003'$$, '23514', null, 'but the link cannot be changed to another public file');
select lives_ok(format($$update public.people set photo_url = null, photo_path = %L where id = 'e6300000-0000-0000-0000-000000000003'$$, pg_temp.photo(1, 1)),
  'it is cleared when a private photo replaces it');
select is((select photo_url is null and photo_path is not null from public.people where id = 'e6300000-0000-0000-0000-000000000003'), true,
  'and the person now has only the private photo');

select * from finish();
rollback;
