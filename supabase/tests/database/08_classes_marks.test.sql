-- Classes, subjects, assessments and marks rules. All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('e1000000-0000-0000-0000-0000000000e1', 'marks-owner@test.invalid'),
  ('e2000000-0000-0000-0000-0000000000e2', 'marks-teacher@test.invalid'),
  ('e3000000-0000-0000-0000-0000000000e3', 'marks-teacher2@test.invalid'),
  ('e4000000-0000-0000-0000-0000000000e4', 'marks-outsider@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('e1000000-0000-0000-0000-00000000000e', 'e1000000-0000-0000-0000-0000000000e1', 'Test Marks School', 'test-marks-school', 'school'),
  ('e4000000-0000-0000-0000-00000000000e', 'e4000000-0000-0000-0000-0000000000e4', 'Test Other School', 'test-other-school', 'school');
insert into public.memberships (business_id, user_id, role) values
  ('e1000000-0000-0000-0000-00000000000e', 'e2000000-0000-0000-0000-0000000000e2', 'staff'),
  ('e1000000-0000-0000-0000-00000000000e', 'e3000000-0000-0000-0000-0000000000e3', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name, section) values
  ('f1000000-0000-0000-0000-0000000000f1', 'e1000000-0000-0000-0000-00000000000e', 'staff', 'Test Teacher', '', ''),
  ('f2000000-0000-0000-0000-0000000000f2', 'e1000000-0000-0000-0000-00000000000e', 'student', 'Test Pupil', 'Grade 5', 'A'),
  ('f3000000-0000-0000-0000-0000000000f3', 'e4000000-0000-0000-0000-00000000000e', 'staff', 'Test Other Teacher', '', '');

set local role anon;
select throws_ok($$select count(*) from public.marks$$, '42501', null, 'visitors cannot read marks');
select throws_ok($$select count(*) from public.classes$$, '42501', null, 'visitors cannot read classes');

set local role authenticated;
set local request.jwt.claim.sub = 'e1000000-0000-0000-0000-0000000000e1';
select lives_ok($$insert into public.classes (id, business_id, name, section, class_teacher_id) values
  ('a1000000-0000-0000-0000-0000000000a1', 'e1000000-0000-0000-0000-00000000000e', 'Grade 5', 'A', 'f1000000-0000-0000-0000-0000000000f1')$$, 'owner adds a class with a class teacher');
select throws_ok($$insert into public.classes (business_id, name, class_teacher_id) values
  ('e1000000-0000-0000-0000-00000000000e', 'Grade 6', 'f2000000-0000-0000-0000-0000000000f2')$$, 'P0001', null, 'a student cannot be a class teacher');
select throws_ok($$insert into public.classes (business_id, name, class_teacher_id) values
  ('e1000000-0000-0000-0000-00000000000e', 'Grade 7', 'f3000000-0000-0000-0000-0000000000f3')$$, 'P0001', null, 'nor a teacher from another school (they are invisible, so not staff here)');
select lives_ok($$insert into public.subjects (id, business_id, class_id, name, teacher_id) values
  ('b1000000-0000-0000-0000-0000000000b1', 'e1000000-0000-0000-0000-00000000000e', 'a1000000-0000-0000-0000-0000000000a1', 'Maths', 'f1000000-0000-0000-0000-0000000000f1')$$, 'owner adds a subject');
-- Since 0015 a teacher enters marks only once their login is linked to their People entry.
update public.people set user_id = 'e2000000-0000-0000-0000-0000000000e2' where id = 'f1000000-0000-0000-0000-0000000000f1';

set local request.jwt.claim.sub = 'e2000000-0000-0000-0000-0000000000e2';
select is((select count(*)::int from public.subjects), 1, 'a teacher sees the subjects');
select throws_ok($$insert into public.classes (business_id, name) values ('e1000000-0000-0000-0000-00000000000e', 'Grade 9')$$, '42501', null, 'teachers cannot add classes');
select lives_ok($$insert into public.assessments (id, business_id, subject_id, kind, title, term, full_marks) values
  ('c1000000-0000-0000-0000-0000000000a5', 'e1000000-0000-0000-0000-00000000000e', 'b1000000-0000-0000-0000-0000000000b1', 'exam', 'First terminal', 'First term', 50)$$, 'a teacher adds an exam');
select lives_ok($$insert into public.marks (business_id, assessment_id, person_id, score) values
  ('e1000000-0000-0000-0000-00000000000e', 'c1000000-0000-0000-0000-0000000000a5', 'f2000000-0000-0000-0000-0000000000f2', 42.5)$$, 'and enters a score');
select throws_ok($$insert into public.marks (business_id, assessment_id, person_id, score) values
  ('e1000000-0000-0000-0000-00000000000e', 'c1000000-0000-0000-0000-0000000000a5', 'f1000000-0000-0000-0000-0000000000f1', 10)$$, 'P0001', null, 'marks only go to students');
select lives_ok($$insert into public.marks (business_id, assessment_id, person_id, score) values
  ('e1000000-0000-0000-0000-00000000000e', 'c1000000-0000-0000-0000-0000000000a5', 'f2000000-0000-0000-0000-0000000000f2', 45)
  on conflict (assessment_id, person_id) do update set score = excluded.score, absent = false, entered_by = auth.uid(), entered_at = now()$$, 'a score can be corrected');
select throws_ok($$update public.marks set score = 51 where person_id = 'f2000000-0000-0000-0000-0000000000f2'$$, 'P0001', null, 'a score cannot be above full marks');
select throws_ok($$update public.marks set score = null where person_id = 'f2000000-0000-0000-0000-0000000000f2'$$, '23514', null, 'a mark needs a score or absent');
select throws_ok($$update public.marks set entered_by = 'e1000000-0000-0000-0000-0000000000e1'$$, '42501', null, 'nobody enters marks in someone else''s name');
select throws_ok($$update public.assessments set full_marks = 40$$, 'P0001', null, 'full marks cannot drop below a score already given');
delete from public.marks;
select is((select count(*)::int from public.marks), 1, 'teachers cannot delete marks');

set local request.jwt.claim.sub = 'e3000000-0000-0000-0000-0000000000e3';
update public.assessments set title = 'Changed';
select is((select title from public.assessments), 'First terminal', 'another teacher cannot change someone else''s exam');
delete from public.assessments;
select is((select count(*)::int from public.assessments), 1, 'nor delete it');

set local request.jwt.claim.sub = 'e4000000-0000-0000-0000-0000000000e4';
select is((select count(*)::int from public.marks), 0, 'another school sees no marks');
select is((select count(*)::int from public.classes), 0, 'and no classes');
select throws_ok($$insert into public.assessments (business_id, subject_id, kind, title, full_marks) values
  ('e4000000-0000-0000-0000-00000000000e', 'b1000000-0000-0000-0000-0000000000b1', 'test', 'Sneaky', 10)$$, '23503', null, 'nor attach a test to another school''s subject');
select throws_ok($$insert into public.marks (business_id, assessment_id, person_id, score) values
  ('e1000000-0000-0000-0000-00000000000e', 'c1000000-0000-0000-0000-0000000000a5', 'f2000000-0000-0000-0000-0000000000f2', 1)$$, 'P0001', null, 'outsiders cannot enter marks (the student is invisible to them)');

set local request.jwt.claim.sub = 'e1000000-0000-0000-0000-0000000000e1';
update public.classes set name = 'Grade 6' where id = 'a1000000-0000-0000-0000-0000000000a1';
select is((select class_name from public.people where id = 'f2000000-0000-0000-0000-0000000000f2'), 'Grade 6', 'renaming a class moves its students');
delete from public.people where id = 'f1000000-0000-0000-0000-0000000000f1';
select ok((select class_teacher_id is null from public.classes where id = 'a1000000-0000-0000-0000-0000000000a1'), 'removing the teacher keeps the class');
select is((select count(*)::int from public.subjects), 1, 'and keeps the subject');
delete from public.marks;
select is((select count(*)::int from public.marks), 0, 'the owner can delete marks');

select * from finish();
rollback;
