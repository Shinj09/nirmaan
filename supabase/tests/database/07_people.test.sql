-- People and attendance rules. All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('c1000000-0000-0000-0000-0000000000c1', 'school-owner@test.invalid'),
  ('c2000000-0000-0000-0000-0000000000c2', 'school-teacher@test.invalid'),
  ('c3000000-0000-0000-0000-0000000000c3', 'other-owner@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('c1000000-0000-0000-0000-00000000000c', 'c1000000-0000-0000-0000-0000000000c1', 'Test Hill School', 'test-hill-school', 'school'),
  ('c3000000-0000-0000-0000-00000000000c', 'c3000000-0000-0000-0000-0000000000c3', 'Test Other Shop', 'test-other-shop', 'shop');
insert into public.memberships (business_id, user_id, role) values
  ('c1000000-0000-0000-0000-00000000000c', 'c2000000-0000-0000-0000-0000000000c2', 'staff');

set local role anon;
select throws_ok($$select count(*) from public.people$$, '42501', null, 'visitors cannot read people');
select throws_ok($$select count(*) from public.attendance$$, '42501', null, 'visitors cannot read attendance');

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-0000000000c1';
select lives_ok($$insert into public.people (id, business_id, kind, full_name, position) values
  ('d1000000-0000-0000-0000-0000000000d1', 'c1000000-0000-0000-0000-00000000000c', 'staff', 'Test Teacher A', 'Teacher')$$, 'owner adds a teacher');
select lives_ok($$insert into public.people (id, business_id, kind, full_name, class_name, roll_no, guardian_phone) values
  ('d2000000-0000-0000-0000-0000000000d2', 'c1000000-0000-0000-0000-00000000000c', 'student', 'Test Student B', 'Grade 5', '7', '9800000000')$$, 'owner adds a student');
select throws_ok($$insert into public.people (business_id, kind, full_name, photo_url) values
  ('c1000000-0000-0000-0000-00000000000c', 'student', 'Test Student C', 'https://x.invalid/a.jpg')$$, '23514', null, 'students cannot have photos');
select throws_ok($$insert into public.people (business_id, kind, full_name, phone) values
  ('c1000000-0000-0000-0000-00000000000c', 'staff', 'Test D', 'call me')$$, '23514', null, 'phone numbers are checked');

set local request.jwt.claim.sub = 'c2000000-0000-0000-0000-0000000000c2';
select is((select count(*)::int from public.people), 2, 'a teacher sees the school''s people');
select throws_ok($$insert into public.people (business_id, kind, full_name) values
  ('c1000000-0000-0000-0000-00000000000c', 'student', 'Test Sneaky')$$, '42501', null, 'staff cannot add people');
update public.people set full_name = 'Changed' where id = 'd2000000-0000-0000-0000-0000000000d2';
select is((select full_name from public.people where id = 'd2000000-0000-0000-0000-0000000000d2'), 'Test Student B', 'staff cannot edit people');
select lives_ok($$insert into public.attendance (business_id, person_id, day, status) values
  ('c1000000-0000-0000-0000-00000000000c', 'd2000000-0000-0000-0000-0000000000d2', current_date, 'absent')$$, 'a teacher marks a student absent');
select lives_ok($$insert into public.attendance (business_id, person_id, day, status) values
  ('c1000000-0000-0000-0000-00000000000c', 'd2000000-0000-0000-0000-0000000000d2', current_date, 'present')
  on conflict (person_id, day) do update set status = excluded.status, marked_by = auth.uid(), marked_at = now()$$, 'and can correct it the same day');
select is((select status from public.attendance where person_id = 'd2000000-0000-0000-0000-0000000000d2'), 'present', 'the correction is saved');
select throws_ok($$insert into public.attendance (business_id, person_id, day, status, marked_by) values
  ('c1000000-0000-0000-0000-00000000000c', 'd1000000-0000-0000-0000-0000000000d1', current_date, 'present', 'c1000000-0000-0000-0000-0000000000c1')$$, '42501', null, 'nobody can mark in someone else''s name');
select throws_ok($$insert into public.attendance (business_id, person_id, day, status) values
  ('c1000000-0000-0000-0000-00000000000c', 'd1000000-0000-0000-0000-0000000000d1', current_date + 7, 'present')$$, '23514', null, 'no attendance far in the future');
delete from public.attendance;
select is((select count(*)::int from public.attendance), 1, 'staff cannot delete attendance');

set local request.jwt.claim.sub = 'c3000000-0000-0000-0000-0000000000c3';
select is((select count(*)::int from public.people), 0, 'another business sees none of these people');
select throws_ok($$insert into public.attendance (business_id, person_id, day, status) values
  ('c1000000-0000-0000-0000-00000000000c', 'd1000000-0000-0000-0000-0000000000d1', current_date, 'absent')$$, '42501', null, 'outsiders cannot mark attendance');
select throws_ok($$insert into public.attendance (business_id, person_id, day, status) values
  ('c3000000-0000-0000-0000-00000000000c', 'd1000000-0000-0000-0000-0000000000d1', current_date, 'absent')$$, '23503', null, 'nor attach another school''s person to their own business');
select throws_ok($$insert into public.people (business_id, kind, full_name) values
  ('c1000000-0000-0000-0000-00000000000c', 'staff', 'Test Intruder')$$, '42501', null, 'outsiders cannot add people');

set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-0000000000c1';
select throws_ok($$update public.people set business_id = 'c3000000-0000-0000-0000-00000000000c' where id = 'd1000000-0000-0000-0000-0000000000d1'$$, null, null, 'people cannot be moved to another business');
select lives_ok($$delete from public.people where id = 'd2000000-0000-0000-0000-0000000000d2'$$, 'owner removes a student');
select is((select count(*)::int from public.attendance), 0, 'their attendance goes with them');

select * from finish();
rollback;
