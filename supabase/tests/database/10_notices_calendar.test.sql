-- Notices and the school calendar: who can post, edit and read. All people and businesses are FAKE fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('81000000-0000-0000-0000-000000000001', 'nc-owner@test.invalid'),
  ('81000000-0000-0000-0000-000000000002', 'nc-classteacher@test.invalid'),
  ('81000000-0000-0000-0000-000000000003', 'nc-teacher@test.invalid'),
  ('81000000-0000-0000-0000-000000000004', 'nc-outsider@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000001', 'Test Notice School', 'test-notice-school', 'school'),
  ('82000000-0000-0000-0000-000000000004', '81000000-0000-0000-0000-000000000004', 'Test Outside School', 'test-outside-school', 'school');
insert into public.memberships (business_id, user_id, role) values
  ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000002', 'staff'),
  ('82000000-0000-0000-0000-000000000001', '81000000-0000-0000-0000-000000000003', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name, section, user_id) values
  ('83000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', 'staff', 'Test Class Teacher', '', '', '81000000-0000-0000-0000-000000000002'),
  ('83000000-0000-0000-0000-000000000003', '82000000-0000-0000-0000-000000000001', 'staff', 'Test Teacher', '', '', '81000000-0000-0000-0000-000000000003');
insert into public.classes (id, business_id, name, section, class_teacher_id) values
  ('84000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', 'Grade 3', 'A', '83000000-0000-0000-0000-000000000002'),
  ('84000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', 'Grade 4', '', null),
  ('84000000-0000-0000-0000-000000000004', '82000000-0000-0000-0000-000000000004', 'Grade 3', '', null);

set local role anon;
select throws_ok($$select count(*) from public.notices$$, '42501', null, 'visitors cannot read notices');
select throws_ok($$select count(*) from public.school_events$$, '42501', null, 'nor the calendar');

set local role authenticated;
set local request.jwt.claim.sub = '81000000-0000-0000-0000-000000000001';
select lives_ok($$insert into public.notices (id, business_id, audience, title, body) values
  ('85000000-0000-0000-0000-000000000001', '82000000-0000-0000-0000-000000000001', 'school', 'School closed on Friday', 'For the festival.')$$, 'the owner posts a school notice');
select lives_ok($$insert into public.notices (business_id, audience, title) values
  ('82000000-0000-0000-0000-000000000001', 'staff', 'Staff meeting at 3')$$, 'and a staff-room notice');
select throws_ok($$insert into public.notices (business_id, audience, title) values
  ('82000000-0000-0000-0000-000000000001', 'class', 'No class named')$$, '23514', null, 'a class notice needs its class');
select throws_ok($$insert into public.notices (business_id, audience, class_id, title) values
  ('82000000-0000-0000-0000-000000000001', 'class', '84000000-0000-0000-0000-000000000004', 'Other school class')$$, '23503', null, 'and it must be a class of this school');
select lives_ok($$insert into public.school_events (business_id, kind, title, starts_on, ends_on) values
  ('82000000-0000-0000-0000-000000000001', 'holiday', 'Dashain holiday', '2026-10-10', '2026-10-25')$$, 'the owner adds a holiday');
select throws_ok($$insert into public.school_events (business_id, kind, title, starts_on, ends_on) values
  ('82000000-0000-0000-0000-000000000001', 'exam', 'Backwards', '2026-10-10', '2026-10-01')$$, '23514', null, 'an event cannot end before it starts');

-- The class teacher: their own class only.
set local request.jwt.claim.sub = '81000000-0000-0000-0000-000000000002';
select lives_ok($$insert into public.notices (id, business_id, audience, class_id, title) values
  ('85000000-0000-0000-0000-000000000002', '82000000-0000-0000-0000-000000000001', 'class', '84000000-0000-0000-0000-000000000001', 'Bring art supplies')$$, 'the class teacher posts to their class');
select throws_ok($$insert into public.notices (business_id, audience, class_id, title) values
  ('82000000-0000-0000-0000-000000000001', 'class', '84000000-0000-0000-0000-000000000002', 'Not my class')$$, '42501', null, 'but not to another class');
select throws_ok($$insert into public.notices (business_id, audience, title) values
  ('82000000-0000-0000-0000-000000000001', 'school', 'To everyone')$$, '42501', null, 'nor to the whole school');
select lives_ok($$update public.notices set title = 'Bring art supplies tomorrow' where id = '85000000-0000-0000-0000-000000000002'$$, 'they can edit their notice');
select throws_ok($$update public.notices set audience = 'school', class_id = null where id = '85000000-0000-0000-0000-000000000002'$$, '42501', null, 'but cannot turn it into a school notice');
update public.notices set title = 'Hacked' where id = '85000000-0000-0000-0000-000000000001';
select is((select title from public.notices where id = '85000000-0000-0000-0000-000000000001'), 'School closed on Friday', 'nor edit the owner''s notice');
select throws_ok($$insert into public.school_events (business_id, title, starts_on, ends_on) values
  ('82000000-0000-0000-0000-000000000001', 'Picnic', '2026-11-01', '2026-11-01')$$, '42501', null, 'class teachers do not add calendar events');
select throws_ok($$update public.notices set posted_by = '81000000-0000-0000-0000-000000000001' where id = '85000000-0000-0000-0000-000000000002'$$, 'P0001', null, 'nobody posts in someone else''s name');

-- Another teacher: reads everything, posts nothing.
set local request.jwt.claim.sub = '81000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.notices), 3, 'every team member can read the notices');
select is((select count(*)::int from public.school_events), 1, 'and the calendar');
select throws_ok($$insert into public.notices (business_id, audience, class_id, title) values
  ('82000000-0000-0000-0000-000000000001', 'class', '84000000-0000-0000-0000-000000000001', 'Not my class either')$$, '42501', null, 'a teacher who is not the class teacher cannot post');
delete from public.notices where id = '85000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.notices), 3, 'nor delete another teacher''s notice');

-- Another school sees nothing.
set local request.jwt.claim.sub = '81000000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.notices), 0, 'another school sees no notices');
select is((select count(*)::int from public.school_events), 0, 'and no events');

-- The owner can clean up anything; moving notices between schools is blocked.
set local request.jwt.claim.sub = '81000000-0000-0000-0000-000000000001';
select throws_ok($$update public.notices set business_id = '82000000-0000-0000-0000-000000000004' where id = '85000000-0000-0000-0000-000000000001'$$, null, null, 'a notice cannot move to another school');
delete from public.notices where id = '85000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.notices where id = '85000000-0000-0000-0000-000000000002'), 0, 'the owner can delete a class teacher''s notice');

select * from finish();
rollback;
