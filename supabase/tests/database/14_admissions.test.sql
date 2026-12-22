-- Admissions: the public application form and the office's list. Who can send, read and change applications.
-- All people and schools below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('ad100000-0000-0000-0000-000000000001', 'adm-owner@test.invalid', '{"full_name":"Admit Owner"}'),
  ('ad100000-0000-0000-0000-000000000002', 'adm-admin@test.invalid', '{"full_name":"Admit Admin"}'),
  ('ad100000-0000-0000-0000-000000000003', 'adm-teacher@test.invalid', '{"full_name":"Admit Teacher"}'),
  ('ad100000-0000-0000-0000-000000000004', 'adm-cafe@test.invalid', '{"full_name":"Cafe Owner"}'),
  ('ad100000-0000-0000-0000-000000000005', 'adm-outsider@test.invalid', '{"full_name":"Outsider"}');
insert into public.businesses (id, owner_id, name, slug, business_type, location, phone) values
  ('ad200000-0000-0000-0000-000000000001', 'ad100000-0000-0000-0000-000000000001', 'Test Admit School', 'test-admit-school', 'Secondary School', 'Test Town', '9800000001'),
  ('ad200000-0000-0000-0000-000000000002', 'ad100000-0000-0000-0000-000000000004', 'Test Admit Cafe', 'test-admit-cafe', 'cafe', '', '');
insert into public.memberships (business_id, user_id, role) values
  ('ad200000-0000-0000-0000-000000000001', 'ad100000-0000-0000-0000-000000000002', 'admin'),
  ('ad200000-0000-0000-0000-000000000001', 'ad100000-0000-0000-0000-000000000003', 'staff');

select ok(public.is_school_type('Secondary School') and public.is_school_type('Montessori') and public.is_school_type('Education'),
  'schools are recognised like the app does');
select ok(not public.is_school_type('Education consultancy') and not public.is_school_type('cafe') and not public.is_school_type(null),
  'and other businesses are not');

-- Visitors, before the school opens admissions.
set local role anon;
select is(public.admission_form('test-admit-school'), '{"open": false, "school": "Test Admit School"}'::jsonb,
  'a closed form shows only the school''s name');
select is(public.admission_form('test-admit-cafe'), null, 'a cafe has no admission form');
select is(public.admission_form('no-such-school'), null, 'nor does an unknown address');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Child","class_applied":"Grade 1","guardian_name":"Parent","phone":"9800000100"}')$$,
  '22023', null, 'nobody can apply while admissions are closed');
select throws_ok($$select count(*) from public.admission_applications$$, '42501', null, 'visitors cannot read applications');
select throws_ok($$select count(*) from public.admission_settings$$, '42501', null, 'or the settings');

-- The owner opens admissions.
set local role authenticated;
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000001';
insert into public.admission_settings (business_id, is_open, session, classes, intro)
  values ('ad200000-0000-0000-0000-000000000001', true, '2083', '{Nursery,"Grade 1"}', 'Welcome to our school.');
select throws_ok($$update public.admission_settings set next_no = 1 where business_id = 'ad200000-0000-0000-0000-000000000001'$$,
  '42501', null, 'the application numbers cannot be reset');
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000004';
select throws_ok($$insert into public.admission_settings (business_id, is_open) values ('ad200000-0000-0000-0000-000000000002', true)$$,
  '42501', null, 'a cafe cannot open admissions');

set local role anon;
select is(public.admission_form('test-admit-school') ->> 'session', '2083', 'an open form shows the session');
select is(public.admission_form('test-admit-school') -> 'classes', '["Nursery", "Grade 1"]'::jsonb, 'and the classes');
select is(public.admission_form('test-admit-school') ->> 'phone', '9800000001', 'and how to contact the school');

select is(public.submit_admission('test-admit-school', '{"student_name":"  Test Applicant ","date_of_birth":"2021-05-01","gender":"girl",
  "class_applied":"Nursery","guardian_name":"Test Parent","relation":"Mother","phone":"9800000100","email":"parent@test.invalid",
  "address":"Ward 1","message":"Hello"}') ->> 'reference', '1', 'a family applies and gets reference number 1');
select is(public.submit_admission('test-admit-school', '{"student_name":"Second Applicant","class_applied":"Grade 1",
  "guardian_name":"Second Parent","phone":"9800000200"}') ->> 'reference', '2', 'the next one is number 2');
select is(public.submit_admission('test-admit-school', '{"student_name":"Bot","class_applied":"Grade 1","guardian_name":"Bot",
  "phone":"9800000300","website":"http://spam.example"}'), '{"ok": true}'::jsonb, 'a form with the hidden box filled is answered politely');

select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Child","class_applied":"Grade 9","guardian_name":"Parent","phone":"9800000400"}')$$,
  '22023', null, 'the class must be one the school offers');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Child","class_applied":"Grade 1","guardian_name":"Parent","phone":"call me"}')$$,
  '22023', null, 'the phone number must look like one');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Child","class_applied":"Grade 1","guardian_name":"Parent","phone":"9800000400","date_of_birth":"2999-01-01"}')$$,
  '22023', null, 'a birthday cannot be in the future');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Child","class_applied":"Grade 1","guardian_name":"Parent","phone":"9800000400","date_of_birth":"soon"}')$$,
  '22023', null, 'or be something else than a date');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"  ","class_applied":"Grade 1","guardian_name":"Parent","phone":"9800000400"}')$$,
  '22023', null, 'the child needs a name');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Child","class_applied":"Grade 1","guardian_name":"Parent","phone":"9800000400","email":"not-an-email"}')$$,
  '22023', null, 'and an email must look like one');
select throws_ok($$select public.submit_admission('test-admit-school', '"just text"')$$, '22023', null, 'the form must be a form');

select lives_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Twin One","class_applied":"Grade 1","guardian_name":"Busy Parent","phone":"9800000500"}')$$,
  'one family can send a few applications');
select lives_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Twin Two","class_applied":"Grade 1","guardian_name":"Busy Parent","phone":"9800000500"}')$$,
  'such as for twins');
select lives_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Twin Three","class_applied":"Grade 1","guardian_name":"Busy Parent","phone":"9800000500"}')$$,
  'or triplets');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Spam","class_applied":"Grade 1","guardian_name":"Busy Parent","phone":"9800000500"}')$$,
  '54000', null, 'but not more than 3 a day');

-- Teachers and outsiders see nothing.
set local role authenticated;
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.admission_applications), 0, 'teachers do not see applications');
select is((select count(*)::int from public.admission_settings), 0, 'or the settings');
select throws_ok($$select public.set_admission_status((select id from public.admission_applications limit 1), 'accepted')$$,
  '42501', null, 'and cannot accept anyone');
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000005';
select is((select count(*)::int from public.admission_applications), 0, 'outsiders see nothing');

-- The owner works through the list.
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.admission_applications), 5, 'the owner sees every application, and none from the spam box');
select is((select student_name || ' / ' || session || ' / ' || status from public.admission_applications where app_no = 1),
  'Test Applicant / 2083 / new', 'an application is saved trimmed, with the session, as new');
select lives_ok($$select public.set_admission_status((select id from public.admission_applications where app_no = 1), 'reviewing', 'Interview on Monday')$$,
  'it can be marked as being reviewed');
select is((select office_note from public.admission_applications where app_no = 1), 'Interview on Monday', 'with a note for the office');
select throws_ok($$select public.set_admission_status((select id from public.admission_applications where app_no = 1), 'enrolled')$$,
  '22023', null, 'enrolling has its own step');
select lives_ok($$select public.set_admission_status((select id from public.admission_applications where app_no = 1), 'accepted')$$, 'and accepted');

select ok((select public.enrol_applicant((select id from public.admission_applications where app_no = 1), 'Nursery', 'A', '7') is not null),
  'an accepted child is enrolled');
select is((select full_name || ' / ' || class_name || ' ' || section || ' / roll ' || roll_no || ' / ' || guardian_name || ' / ' || guardian_phone || ' / ' || notes
           from public.people where id = (select person_id from public.admission_applications where app_no = 1)),
  'Test Applicant / Nursery A / roll 7 / Test Parent / 9800000100 / Admission application no. 1', 'and is now a student on People');
select is((select status from public.admission_applications where app_no = 1), 'enrolled', 'the application shows enrolled');
select throws_ok($$select public.enrol_applicant((select id from public.admission_applications where app_no = 1), 'Nursery')$$,
  '22023', null, 'a child is enrolled only once');
select throws_ok($$select public.set_admission_status((select id from public.admission_applications where app_no = 1), 'declined')$$,
  '22023', null, 'and an enrolled application stays enrolled');

select lives_ok($$select public.set_admission_status((select id from public.admission_applications where app_no = 2), 'declined')$$, 'an application can be declined');
select throws_ok($$select public.enrol_applicant((select id from public.admission_applications where app_no = 2), 'Grade 1')$$,
  '22023', null, 'and a declined one is not enrolled by mistake');
select throws_ok($$select public.enrol_applicant((select id from public.admission_applications where app_no = 3), '')$$,
  '22023', null, 'enrolling needs a class');

-- An admin works the same way; a teacher cannot delete.
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.admission_applications), 5, 'an admin sees the applications');
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000003';
delete from public.admission_applications where app_no = 2;
set local request.jwt.claim.sub = 'ad100000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.admission_applications where app_no = 2), 1, 'a teacher cannot delete applications');
delete from public.admission_applications where app_no = 2;
select is((select count(*)::int from public.admission_applications where app_no = 2), 0, 'the owner can clear out old ones');

-- Closing the form.
update public.admission_settings set is_open = false where business_id = 'ad200000-0000-0000-0000-000000000001';
set local role anon;
select is(public.admission_form('test-admit-school'), '{"open": false, "school": "Test Admit School"}'::jsonb, 'a closed form hides the details again');
select throws_ok($$select public.submit_admission('test-admit-school', '{"student_name":"Late","class_applied":"Grade 1","guardian_name":"Parent","phone":"9800000600"}')$$,
  '22023', null, 'and takes no more applications');

-- Deleting the student later keeps the application, without the link.
reset role;
delete from public.people where id = (select person_id from public.admission_applications where app_no = 1);
select is((select status || ' / ' || coalesce(person_id::text, 'no student') from public.admission_applications where app_no = 1),
  'enrolled / no student', 'removing the student keeps the application');

select * from finish();
rollback;
