-- Guardian portal: a guardian sees only their own child, and nothing staff-only.
-- All people, schools and codes below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('91000000-0000-0000-0000-000000000001', 'gp-owner@test.invalid'),
  ('91000000-0000-0000-0000-000000000002', 'gp-teacher@test.invalid'),
  ('91000000-0000-0000-0000-000000000003', 'gp-mother@test.invalid'),
  ('91000000-0000-0000-0000-000000000004', 'gp-stranger@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000001', 'Test Guardian School', 'test-guardian-school', 'school');
insert into public.memberships (business_id, user_id, role) values
  ('92000000-0000-0000-0000-000000000001', '91000000-0000-0000-0000-000000000002', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name, section, roll_no) values
  ('93000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', 'student', 'Test Child', 'Grade 4', 'A', '1'),
  ('93000000-0000-0000-0000-000000000002', '92000000-0000-0000-0000-000000000001', 'student', 'Test Classmate', 'Grade 4', 'A', '2'),
  ('93000000-0000-0000-0000-000000000003', '92000000-0000-0000-0000-000000000001', 'student', 'Test Other Class', 'Grade 5', '', '1'),
  ('93000000-0000-0000-0000-000000000009', '92000000-0000-0000-0000-000000000001', 'staff', 'Test Teacher', '', '', '');
insert into public.classes (id, business_id, name, section) values
  ('94000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', 'Grade 4', 'A'),
  ('94000000-0000-0000-0000-000000000002', '92000000-0000-0000-0000-000000000001', 'Grade 5', '');
insert into public.subjects (id, business_id, class_id, name) values
  ('95000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', '94000000-0000-0000-0000-000000000001', 'Maths');
insert into public.assessments (id, business_id, subject_id, kind, title, full_marks) values
  ('96000000-0000-0000-0000-000000000001', '92000000-0000-0000-0000-000000000001', '95000000-0000-0000-0000-000000000001', 'exam', 'First terminal', 50);
insert into public.marks (business_id, assessment_id, person_id, score) values
  ('92000000-0000-0000-0000-000000000001', '96000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000001', 44),
  ('92000000-0000-0000-0000-000000000001', '96000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000002', 31);
insert into public.attendance (business_id, person_id, day, status, marked_by) values
  ('92000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000001', '2026-12-01', 'present', '91000000-0000-0000-0000-000000000002'),
  ('92000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000001', '2026-12-02', 'absent', '91000000-0000-0000-0000-000000000002'),
  ('92000000-0000-0000-0000-000000000001', '93000000-0000-0000-0000-000000000002', '2026-12-01', 'absent', '91000000-0000-0000-0000-000000000002');
insert into public.notices (business_id, audience, class_id, title, posted_by) values
  ('92000000-0000-0000-0000-000000000001', 'school', null, 'Whole school notice', '91000000-0000-0000-0000-000000000001'),
  ('92000000-0000-0000-0000-000000000001', 'staff', null, 'Staff only notice', '91000000-0000-0000-0000-000000000001'),
  ('92000000-0000-0000-0000-000000000001', 'class', '94000000-0000-0000-0000-000000000001', 'Grade 4 A notice', '91000000-0000-0000-0000-000000000001'),
  ('92000000-0000-0000-0000-000000000001', 'class', '94000000-0000-0000-0000-000000000002', 'Grade 5 notice', '91000000-0000-0000-0000-000000000001');
insert into public.school_events (business_id, kind, title, starts_on, ends_on, class_id) values
  ('92000000-0000-0000-0000-000000000001', 'holiday', 'School holiday', '2026-12-10', '2026-12-12', null),
  ('92000000-0000-0000-0000-000000000001', 'exam', 'Grade 5 exam', '2026-12-15', '2026-12-15', '94000000-0000-0000-0000-000000000002');

create temp table codes (name text, code text);
grant all on codes to authenticated;

set local role anon;
select throws_ok($$select * from public.my_children()$$, '42501', null, 'visitors cannot call guardian functions');
select throws_ok($$select * from public.redeem_guardian_code('ABCDEFGHJK')$$, '42501', null, 'nor redeem codes');

set local role authenticated;
-- Only owners/admins make codes.
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000002';
select throws_ok($$select * from public.create_guardian_code('93000000-0000-0000-0000-000000000001')$$, '42501', null, 'a teacher cannot create guardian codes');
select throws_ok($$select count(*) from public.guardian_codes$$, '42501', null, 'nobody reads the codes table directly');

set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000001';
insert into codes select 'child', code from public.create_guardian_code('93000000-0000-0000-0000-000000000001');
select is((select char_length(code) from codes where name = 'child'), 10, 'the owner gets a 10-character code');
select throws_ok($$select * from public.create_guardian_code('93000000-0000-0000-0000-000000000009')$$, 'P0001', null, 'codes are for students, not staff');
select isnt(public.open_guardian_code('93000000-0000-0000-0000-000000000001'), null, 'the owner sees that a code is waiting');

-- A stranger: wrong codes are counted and then refused.
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000004';
select is((select status from public.redeem_guardian_code('WRONGCODE2')), 'not_found', 'a wrong code is not found');
select is((select count(*)::int from public.my_children()), 0, 'a stranger has no children');
select throws_ok($$select * from public.child_marks('93000000-0000-0000-0000-000000000001')$$, '42501', null, 'and cannot read any child''s marks');
select is((select count(*)::int from public.people), 0, 'guardian-only accounts see no people at all');
reset role;
insert into public.guardian_code_failures (user_id) select '91000000-0000-0000-0000-000000000004' from generate_series(1, 10);
set local role authenticated;
select is((select status from public.redeem_guardian_code((select code from codes where name = 'child'))), 'too_many', 'after 10 wrong tries even the right code must wait');

-- The mother redeems the code.
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000003';
select is((select status from public.redeem_guardian_code(lower((select code from codes where name = 'child')), 'Mother')), 'ok', 'the mother connects with the code (any letter case)');
select is((select status from public.redeem_guardian_code((select code from codes where name = 'child'))), 'already', 'using it again says already connected');
select is((select full_name from public.my_children()), 'Test Child', 'she sees her child');
select is((select school_name from public.my_children()), 'Test Guardian School', 'and the school name');

-- Only her child's data.
select is((select count(*)::int from public.child_attendance('93000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-31')), 2, 'her child''s attendance');
select is((select score from public.child_marks('93000000-0000-0000-0000-000000000001')), 44.00::numeric, 'her child''s mark');
select throws_ok($$select * from public.child_marks('93000000-0000-0000-0000-000000000002')$$, '42501', null, 'not a classmate''s marks');
select throws_ok($$select * from public.child_attendance('93000000-0000-0000-0000-000000000002', '2026-12-01', '2026-12-31')$$, '42501', null, 'nor a classmate''s attendance');
select set_eq($$select title from public.child_notices('93000000-0000-0000-0000-000000000001')$$, array['Whole school notice', 'Grade 4 A notice'], 'school and own-class notices only, never staff-room ones');
select set_eq($$select title from public.child_events('93000000-0000-0000-0000-000000000001', '2026-12-01', '2026-12-31')$$, array['School holiday'], 'school events, not other classes'' exams');
select is((select count(*)::int from public.marks), 0, 'no direct read of the marks table');
select is((select count(*)::int from public.attendance), 0, 'nor attendance');
select is((select count(*)::int from public.notices), 0, 'nor notices');
select is((select count(*)::int from public.guardian_links), 1, 'she sees her own link');

-- The code is single-use.
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000002';
select is((select status from public.redeem_guardian_code((select code from codes where name = 'child'))), 'used', 'a used code cannot connect anyone else');

-- The owner sees and manages guardians.
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000001';
select is((select relation from public.list_guardians('93000000-0000-0000-0000-000000000001')), 'Mother', 'the owner sees who is connected');
select is(public.open_guardian_code('93000000-0000-0000-0000-000000000001'), null, 'and that no code is waiting any more');
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000002';
select throws_ok($$select * from public.list_guardians('93000000-0000-0000-0000-000000000001')$$, '42501', null, 'teachers cannot list guardians');
select is((select count(*)::int from public.guardian_links), 0, 'teachers see no links');
delete from public.guardian_links;
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.list_guardians('93000000-0000-0000-0000-000000000001')), 1, 'a teacher''s delete removed nothing');

-- A student who has left is hidden from their guardians.
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000001';
update public.people set active = false where id = '93000000-0000-0000-0000-000000000001';
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.my_children()), 0, 'a student who left is hidden');
select throws_ok($$select * from public.child_marks('93000000-0000-0000-0000-000000000001')$$, '42501', null, 'and their marks too');

-- The guardian can disconnect themselves.
delete from public.guardian_links where user_id = '91000000-0000-0000-0000-000000000003';
reset role;
select is((select count(*)::int from public.guardian_links), 0, 'a guardian can remove their own link');

-- Old codes stop working when a new one is made; revoking works.
set local role authenticated;
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000001';
insert into codes select 'first', code from public.create_guardian_code('93000000-0000-0000-0000-000000000002');
insert into codes select 'second', code from public.create_guardian_code('93000000-0000-0000-0000-000000000002');
select lives_ok($$select public.revoke_guardian_codes('93000000-0000-0000-0000-000000000003')$$, 'the owner can cancel codes');
set local request.jwt.claim.sub = '91000000-0000-0000-0000-000000000003';
select is((select status from public.redeem_guardian_code((select code from codes where name = 'first'))), 'used', 'an older code stops working once a new one is made');
select is((select status from public.redeem_guardian_code((select code from codes where name = 'second'))), 'ok', 'the newest code works');

select * from finish();
rollback;
