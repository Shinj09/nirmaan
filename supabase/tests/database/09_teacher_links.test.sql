-- Teacher logins linked to People, and who may add tests and enter marks.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('71000000-0000-0000-0000-000000000001', 'tl-owner@test.invalid'),
  ('71000000-0000-0000-0000-000000000002', 'tl-maths@test.invalid'),
  ('71000000-0000-0000-0000-000000000003', 'tl-classteacher@test.invalid'),
  ('71000000-0000-0000-0000-000000000004', 'tl-other@test.invalid'),
  ('71000000-0000-0000-0000-000000000005', 'tl-unlinked@test.invalid'),
  ('71000000-0000-0000-0000-000000000006', 'tl-admin@test.invalid'),
  ('71000000-0000-0000-0000-000000000007', 'tl-outsider@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000001', 'Test Link School', 'test-link-school', 'school');
insert into public.memberships (business_id, user_id, role) values
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000002', 'staff'),
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000003', 'staff'),
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000004', 'staff'),
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000005', 'staff'),
  ('72000000-0000-0000-0000-000000000001', '71000000-0000-0000-0000-000000000006', 'admin');
insert into public.people (id, business_id, kind, full_name, class_name, section) values
  ('73000000-0000-0000-0000-000000000002', '72000000-0000-0000-0000-000000000001', 'staff', 'Test Maths Teacher', '', ''),
  ('73000000-0000-0000-0000-000000000003', '72000000-0000-0000-0000-000000000001', 'staff', 'Test Class Teacher', '', ''),
  ('73000000-0000-0000-0000-000000000004', '72000000-0000-0000-0000-000000000001', 'staff', 'Test Other Teacher', '', ''),
  ('73000000-0000-0000-0000-000000000005', '72000000-0000-0000-0000-000000000001', 'staff', 'Test Unlinked Teacher', '', ''),
  ('73000000-0000-0000-0000-000000000009', '72000000-0000-0000-0000-000000000001', 'student', 'Test Pupil', 'Grade 4', 'A');
insert into public.classes (id, business_id, name, section, class_teacher_id) values
  ('74000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001', 'Grade 4', 'A', '73000000-0000-0000-0000-000000000003');
insert into public.subjects (id, business_id, class_id, name, teacher_id) values
  ('75000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001', '74000000-0000-0000-0000-000000000001', 'Maths', '73000000-0000-0000-0000-000000000002');

-- Linking: owner and admins only, staff only, team members only.
set local role authenticated;
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000002';
update public.people set user_id = '71000000-0000-0000-0000-000000000002' where id = '73000000-0000-0000-0000-000000000002';
select ok((select user_id is null from public.people where id = '73000000-0000-0000-0000-000000000002'), 'a teacher cannot link themselves');

set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000001';
select lives_ok($$update public.people set user_id = '71000000-0000-0000-0000-000000000002' where id = '73000000-0000-0000-0000-000000000002'$$, 'the owner links the maths teacher');
select lives_ok($$update public.people set user_id = '71000000-0000-0000-0000-000000000003' where id = '73000000-0000-0000-0000-000000000003'$$, 'and the class teacher');
select lives_ok($$update public.people set user_id = '71000000-0000-0000-0000-000000000004' where id = '73000000-0000-0000-0000-000000000004'$$, 'and another teacher');
select throws_ok($$update public.people set user_id = '71000000-0000-0000-0000-000000000005' where id = '73000000-0000-0000-0000-000000000009'$$, 'P0001', null, 'a student cannot be linked to a login');
select throws_ok($$update public.people set user_id = '71000000-0000-0000-0000-000000000007' where id = '73000000-0000-0000-0000-000000000005'$$, 'P0001', null, 'nor can someone outside the team');
select throws_ok($$update public.people set user_id = '71000000-0000-0000-0000-000000000002' where id = '73000000-0000-0000-0000-000000000005'$$, '23505', null, 'one login links to one person only');
select throws_ok($$update public.people set kind = 'student' where id = '73000000-0000-0000-0000-000000000002'$$, 'P0001', null, 'a linked teacher cannot be turned into a student');

-- The subject teacher.
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000002';
select is(public.my_person_id('72000000-0000-0000-0000-000000000001'), '73000000-0000-0000-0000-000000000002'::uuid, 'a teacher finds their own People entry');
select lives_ok($$insert into public.assessments (id, business_id, subject_id, kind, title, full_marks) values
  ('76000000-0000-0000-0000-000000000001', '72000000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', 'test', 'Unit test 1', 20)$$, 'the subject teacher adds a test');
select lives_ok($$insert into public.marks (business_id, assessment_id, person_id, score) values
  ('72000000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000001', '73000000-0000-0000-0000-000000000009', 18)$$, 'and enters a mark');

-- The class teacher covers the class.
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000003';
select lives_ok($$update public.marks set score = 17, entered_by = auth.uid() where assessment_id = '76000000-0000-0000-0000-000000000001'$$, 'the class teacher can correct a mark');
select is((select score from public.marks where assessment_id = '76000000-0000-0000-0000-000000000001'), 17.00, 'and the correction is saved');
select lives_ok($$update public.assessments set title = 'Unit test one' where id = '76000000-0000-0000-0000-000000000001'$$, 'and edit the test');

-- A linked teacher of something else.
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.marks), 1, 'other teachers can still see marks');
select throws_ok($$insert into public.assessments (business_id, subject_id, kind, title, full_marks) values
  ('72000000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', 'test', 'Not mine', 10)$$, '42501', null, 'but cannot add a test to a subject they do not teach');
update public.marks set score = 1, entered_by = auth.uid();
select is((select score from public.marks where assessment_id = '76000000-0000-0000-0000-000000000001'), 17.00, 'nor change its marks');
delete from public.assessments;
select is((select count(*)::int from public.assessments), 1, 'nor delete the test');

-- Not linked yet.
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000005';
select is(public.my_person_id('72000000-0000-0000-0000-000000000001'), null, 'an unlinked teacher has no People entry');
select throws_ok($$insert into public.marks (business_id, assessment_id, person_id, score) values
  ('72000000-0000-0000-0000-000000000001', '76000000-0000-0000-0000-000000000001', '73000000-0000-0000-0000-000000000009', 5)
  on conflict (assessment_id, person_id) do update set score = excluded.score, entered_by = auth.uid()$$, '42501', null, 'an unlinked teacher cannot enter marks');

-- Admins can do everything.
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000006';
select lives_ok($$insert into public.assessments (business_id, subject_id, kind, title, full_marks) values
  ('72000000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', 'exam', 'Final', 100)$$, 'an admin adds an exam to any subject');

-- An inactive teacher loses access; leaving the team unlinks.
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000001';
update public.people set active = false where id = '73000000-0000-0000-0000-000000000002';
set local request.jwt.claim.sub = '71000000-0000-0000-0000-000000000002';
select throws_ok($$insert into public.assessments (business_id, subject_id, kind, title, full_marks) values
  ('72000000-0000-0000-0000-000000000001', '75000000-0000-0000-0000-000000000001', 'test', 'After leaving', 10)$$, '42501', null, 'an inactive teacher cannot add tests');
reset role;
delete from public.memberships where user_id = '71000000-0000-0000-0000-000000000003';
select ok((select user_id is null from public.people where id = '73000000-0000-0000-0000-000000000003'), 'removing someone from the team unlinks them');

set local role anon;
select throws_ok($$select public.my_person_id('72000000-0000-0000-0000-000000000001')$$, '42501', null, 'visitors cannot call my_person_id');

select * from finish();
rollback;
