-- Reminders: the evening bookings alert, school fee reminders, and who can turn them on.
-- All people, businesses and devices below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('ab100000-0000-0000-0000-000000000001', 'rem-owner@test.invalid', '{"full_name":"Rem Owner"}'),
  ('ab100000-0000-0000-0000-000000000002', 'rem-teacher@test.invalid', '{"full_name":"Rem Teacher"}'),
  ('ab100000-0000-0000-0000-000000000003', 'rem-mother@test.invalid', '{"full_name":"Rem Mother"}'),
  ('ab100000-0000-0000-0000-000000000004', 'rem-stranger@test.invalid', '{"full_name":"Rem Stranger"}');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('ab200000-0000-0000-0000-000000000001', 'ab100000-0000-0000-0000-000000000001', 'Test Rem School', 'test-rem-school', 'school'),
  ('ab200000-0000-0000-0000-000000000002', 'ab100000-0000-0000-0000-000000000001', 'Test Rem Salon', 'test-rem-salon', 'beauty salon');
insert into public.memberships (business_id, user_id, role) values
  ('ab200000-0000-0000-0000-000000000001', 'ab100000-0000-0000-0000-000000000002', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name) values
  ('ab300000-0000-0000-0000-000000000001', 'ab200000-0000-0000-0000-000000000001', 'student', 'Secret Child', 'Grade 4');
insert into public.guardian_links (business_id, person_id, user_id) values
  ('ab200000-0000-0000-0000-000000000001', 'ab300000-0000-0000-0000-000000000001', 'ab100000-0000-0000-0000-000000000003');

-- Evening in Nepal, n days from today.
create function public.t_at(n int, h int) returns timestamptz language sql as $$
  select (public.nepal_today() + n)::timestamp at time zone 'Asia/Kathmandu' + make_interval(hours => h) $$;
create function public.t_fees(n int, h int default 18) returns int language sql as $$
  select count(*)::int from jsonb_array_elements(public.claim_due_reminders(public.t_at(n, h))) r where r ->> 'kind' = 'fee' $$;
create function public.t_salons(n int, h int default 18) returns int language sql as $$
  select count(*)::int from jsonb_array_elements(public.claim_due_reminders(public.t_at(n, h))) r where r ->> 'kind' = 'bookings' $$;

-- Who can turn on alerts for a device.
set local role authenticated;
set local request.jwt.claim.sub = 'ab100000-0000-0000-0000-000000000003';
select lives_ok($$insert into public.push_subscriptions (business_id, endpoint, p256dh, auth) values ('ab200000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/mother', repeat('p', 40), repeat('a', 16))$$,
  'a parent can turn on alerts for their child''s school');
select is((select count(*)::int from public.push_subscriptions), 1, 'and sees their own device');
select throws_ok($$insert into public.push_subscriptions (business_id, endpoint, p256dh, auth) values ('ab200000-0000-0000-0000-000000000002', 'https://fcm.googleapis.com/fcm/send/mother', repeat('p', 40), repeat('a', 16))$$,
  '42501', null, 'but not for another business');
set local request.jwt.claim.sub = 'ab100000-0000-0000-0000-000000000004';
select throws_ok($$insert into public.push_subscriptions (business_id, endpoint, p256dh, auth) values ('ab200000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/stranger', repeat('p', 40), repeat('a', 16))$$,
  '42501', null, 'a stranger cannot');

-- Who can switch fee reminders on.
set local request.jwt.claim.sub = 'ab100000-0000-0000-0000-000000000002';
select throws_ok($$insert into public.fee_settings (business_id, reminders_on) values ('ab200000-0000-0000-0000-000000000001', true)$$, '42501', null, 'a teacher cannot switch fee reminders on');
select throws_ok($$select public.claim_due_reminders()$$, '42501', null, 'nobody logged in can claim reminders');
select throws_ok($$select public.run_reminders()$$, '42501', null, 'or start a run');
select throws_ok($$select * from public.fee_reminders$$, '42501', null, 'or read what was sent');
select throws_ok($$select * from public.reminder_config$$, '42501', null, 'or the address');

-- Parents never receive the team's alerts.
reset role;
insert into public.enquiries (id, business_id, kind, name, phone, message) values ('ab500000-0000-0000-0000-000000000001', 'ab200000-0000-0000-0000-000000000001', 'enquiry', 'Someone', '9800000001', 'Hello there');
select is(public.claim_enquiry_alert('ab500000-0000-0000-0000-000000000001') -> 'devices', '[]'::jsonb, 'a parent''s device gets no enquiry alert');

-- Fees. One bill of 1000, due in 10 days.
insert into public.fee_bills (id, business_id, person_id, bill_no, period, issued_on, due_on) values
  ('ab400000-0000-0000-0000-000000000001', 'ab200000-0000-0000-0000-000000000001', 'ab300000-0000-0000-0000-000000000001', 1, 'Poush', public.nepal_today(), public.nepal_today() + 10);
insert into public.fee_bill_lines (bill_id, name, amount) values ('ab400000-0000-0000-0000-000000000001', 'Tuition', 1000);
select is(public.t_fees(7), 0, 'nothing is sent while the school has reminders off');
insert into public.fee_settings (business_id, reminders_on) values ('ab200000-0000-0000-0000-000000000001', true);
select is(public.t_fees(6), 0, 'nor 4 days before');
select is(public.t_fees(7, 17), 0, 'nor before 6 pm');
select is(public.t_fees(7, 21), 0, 'nor after 9 pm');
create temp table sent as select public.claim_due_reminders(public.t_at(7, 18)) as j;
select is((select j #>> '{0,stage}' from sent), 'before', '3 days before, the parent is reminded');
select is((select j #>> '{0,devices,0,endpoint}' from sent), 'https://fcm.googleapis.com/fcm/send/mother', 'on their own device');
select ok((select j::text not like '%Secret%' from sent), 'without the child''s name');
select is(public.t_fees(7, 19), 0, 'only once');
select is(public.t_fees(8), 0, 'not again the next day');
select is(public.t_fees(12), 0, 'not 2 days late');
insert into public.fee_payments (business_id, person_id, receipt_no, amount, method, paid_on) values
  ('ab200000-0000-0000-0000-000000000001', 'ab300000-0000-0000-0000-000000000001', 1, 1000, 'cash', public.nepal_today());
select is(public.t_fees(13), 0, 'nor late when it is paid');
-- A later bill does not make a paid one look unpaid.
insert into public.fee_bills (id, business_id, person_id, bill_no, period, issued_on, due_on) values
  ('ab400000-0000-0000-0000-000000000002', 'ab200000-0000-0000-0000-000000000001', 'ab300000-0000-0000-0000-000000000001', 2, 'Magh', public.nepal_today(), public.nepal_today() + 40);
insert into public.fee_bill_lines (bill_id, name, amount) values ('ab400000-0000-0000-0000-000000000002', 'Tuition', 1000);
select is(public.t_fees(13), 0, 'a later bill does not make this one unpaid');
update public.fee_payments set voided_at = now(), void_reason = 'test';
select is(public.t_fees(13), 1, 'when the payment was a mistake, the late reminder goes out');
select is(public.t_fees(14), 0, 'also only once');
update public.fee_bills set cancelled_at = now() where id = 'ab400000-0000-0000-0000-000000000002';
select is(public.t_fees(37), 0, 'a cancelled bill is never reminded');
update public.fee_bills set cancelled_at = null where id = 'ab400000-0000-0000-0000-000000000002';
update public.people set active = false where id = 'ab300000-0000-0000-0000-000000000001';
select is(public.t_fees(37), 0, 'nor is a student who left');

-- Salon.
insert into public.booking_settings (business_id, is_open, hours) values ('ab200000-0000-0000-0000-000000000002', true, '[null,null,null,null,null,null,null]');
insert into public.bookings (id, business_id, booking_no, status, source, service_name, lane, starts_at, ends_at, customer_name, phone) values
  ('ab600000-0000-0000-0000-000000000001', 'ab200000-0000-0000-0000-000000000002', 1, 'confirmed', 'team', 'Hair cut', 'ab200000-0000-0000-0000-000000000002', public.t_at(3, 11), public.t_at(3, 12), 'Secret Customer', '9800000002'),
  ('ab600000-0000-0000-0000-000000000002', 'ab200000-0000-0000-0000-000000000002', 2, 'new', 'team', 'Hair cut', 'ab200000-0000-0000-0000-000000000002', public.t_at(3, 13), public.t_at(3, 14), 'Secret Customer', '9800000002');
select is(public.t_salons(2), 0, 'with no device turned on nothing is claimed');
insert into public.push_subscriptions (business_id, user_id, endpoint, p256dh, auth) values
  ('ab200000-0000-0000-0000-000000000002', 'ab100000-0000-0000-0000-000000000001', 'https://fcm.googleapis.com/fcm/send/owner', repeat('p', 40), repeat('a', 16));
select is(public.t_salons(1), 0, 'two days before is too early');
update public.booking_settings set evening_alert = false where business_id = 'ab200000-0000-0000-0000-000000000002';
select is(public.t_salons(2), 0, 'nothing when the salon switched it off');
update public.booking_settings set evening_alert = true where business_id = 'ab200000-0000-0000-0000-000000000002';
truncate sent;
insert into sent select public.claim_due_reminders(public.t_at(2, 18));
select is((select j #>> '{0,count}' from sent), '1', 'the evening before, the team hears about confirmed bookings only');
select ok((select j::text not like '%Secret%' from sent), 'without customer names');
select is(public.t_salons(2, 19), 0, 'once an evening');

-- "Reminded" marks.
set local role authenticated;
set local request.jwt.claim.sub = 'ab100000-0000-0000-0000-000000000002';
select throws_ok($$select public.mark_booking_reminded('ab600000-0000-0000-0000-000000000001')$$, '42501', null, 'another business cannot mark a booking');
set local request.jwt.claim.sub = 'ab100000-0000-0000-0000-000000000001';
select lives_ok($$select public.mark_booking_reminded('ab600000-0000-0000-0000-000000000001')$$, 'the salon can');
select throws_ok($$select public.mark_booking_reminded('ab600000-0000-0000-0000-000000000002')$$, '22023', null, 'but not a booking that is not confirmed');
reset role;
select isnt((select reminded_at from public.bookings where id = 'ab600000-0000-0000-0000-000000000001'), null, 'it is kept');
update public.bookings set starts_at = starts_at + interval '5 minutes' where id = 'ab600000-0000-0000-0000-000000000001';
select is((select reminded_at from public.bookings where id = 'ab600000-0000-0000-0000-000000000001'), null, 'and forgotten when the time changes');

-- The clock.
select is((select count(*)::int from cron.job where jobname = 'send-reminders'), 1, 'the job is scheduled once');
select is((select count(*)::int from public.reminder_config), 0, 'and calls nobody until the address is set');
select throws_ok($$insert into public.reminder_config (function_url) values ('https://evil.invalid/x')$$, '23514', null, 'only our own function can be the address');

select * from finish();
rollback;
