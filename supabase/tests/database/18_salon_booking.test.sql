-- Salon booking: free times, requests, the salon's answers, and who can see or change what.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('5a100000-0000-0000-0000-000000000001', 'salon-owner@test.invalid', '{"full_name":"Salon Owner"}'),
  ('5a100000-0000-0000-0000-000000000002', 'salon-staff@test.invalid', '{"full_name":"Salon Staff"}'),
  ('5a100000-0000-0000-0000-000000000003', 'other-salon@test.invalid', '{"full_name":"Other Owner"}'),
  ('5a100000-0000-0000-0000-000000000004', 'booking-cafe@test.invalid', '{"full_name":"Cafe Owner"}');
insert into public.businesses (id, owner_id, name, slug, business_type, phone) values
  ('5a200000-0000-0000-0000-000000000001', '5a100000-0000-0000-0000-000000000001', 'Test Salon', 'test-salon', 'beauty salon', '9800000001'),
  ('5a200000-0000-0000-0000-000000000002', '5a100000-0000-0000-0000-000000000003', 'Other Salon', 'other-salon', 'beauty salon', ''),
  ('5a200000-0000-0000-0000-000000000003', '5a100000-0000-0000-0000-000000000004', 'Booking Cafe', 'booking-cafe', 'cafe', '');
insert into public.memberships (business_id, user_id, role) values
  ('5a200000-0000-0000-0000-000000000001', '5a100000-0000-0000-0000-000000000002', 'staff');
insert into public.people (id, business_id, kind, full_name, phone) values
  ('5a300000-0000-0000-0000-000000000001', '5a200000-0000-0000-0000-000000000001', 'staff', 'Asha Private Surname', '9800000011'),
  ('5a300000-0000-0000-0000-000000000002', '5a200000-0000-0000-0000-000000000001', 'staff', 'Bina Private Surname', '9800000012'),
  ('5a300000-0000-0000-0000-000000000003', '5a200000-0000-0000-0000-000000000001', 'staff', 'Not Listed', ''),
  ('5a300000-0000-0000-0000-000000000009', '5a200000-0000-0000-0000-000000000002', 'staff', 'Other Person', '');

select ok(public.is_salon_type('beauty salon') and public.is_salon_type('Spa') and public.is_salon_type('Barber shop'), 'salons are recognised');
select ok(not public.is_salon_type('cafe') and not public.is_salon_type('coworking space') and not public.is_salon_type(null), 'other businesses are not');
select ok(not public.booking_hours_ok('[]') and not public.booking_hours_ok('[null,null,null,null,null,null,{"open":"19:00","close":"10:00"}]')
  and not public.booking_hours_ok('[null,null,null,null,null,null,"x"]') and public.booking_hours_ok('[null,null,null,null,null,null,null]'),
  'opening hours must make sense');

-- Before setup.
set local role anon;
select is(public.booking_page('test-salon'), '{"open": false, "salon": "Test Salon"}'::jsonb, 'a closed page shows only the name');
select is(public.booking_page('booking-cafe'), null, 'a cafe has no booking page');
select throws_ok($$select public.request_booking('test-salon', '{}')$$, '22023', null, 'nobody can book while it is closed');

-- The owner sets up.
set local role authenticated;
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000001';
insert into public.booking_settings (business_id, is_open, hours) values ('5a200000-0000-0000-0000-000000000001', true,
  (select jsonb_agg('{"open":"10:00","close":"12:00"}'::jsonb) from generate_series(1, 7)));
insert into public.booking_services (business_id, name, minutes, price) values ('5a200000-0000-0000-0000-000000000001', 'Haircut', 60, 500);
select throws_ok($$update public.booking_settings set next_no = 1$$, '42501', null, 'booking numbers cannot be reset');
select throws_ok($$insert into public.bookings (business_id, booking_no, service_name, lane, starts_at, ends_at, customer_name, phone)
  values ('5a200000-0000-0000-0000-000000000001', 99, 'x', gen_random_uuid(), now(), now() + interval '1 hour', 'x', '9800000000')$$,
  '42501', null, 'bookings are written only through the functions');
select throws_ok($$insert into public.booking_staff (person_id, business_id, public_name)
  values ('5a300000-0000-0000-0000-000000000009', '5a200000-0000-0000-0000-000000000001', 'Stolen')$$, '42501', null, 'another salon''s person cannot be listed');
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000004';
select throws_ok($$insert into public.booking_settings (business_id, hours) values ('5a200000-0000-0000-0000-000000000003', '[null,null,null,null,null,null,null]')$$,
  '42501', null, 'a cafe cannot open salon booking');
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000002';
select throws_ok($$insert into public.booking_services (business_id, name, minutes) values ('5a200000-0000-0000-0000-000000000001', 'Free haircut', 30)$$,
  '42501', null, 'staff cannot add services');
update public.booking_settings set is_open = false;
reset role;
select ok((select is_open from public.booking_settings where business_id = '5a200000-0000-0000-0000-000000000001'), 'staff cannot close booking');

-- Handy values for the rest: the service, a day next week.
create temp table t as select
  (select id from public.booking_services where name = 'Haircut') as service,
  public.nepal_today() + 7 as day;
grant select on t to anon, authenticated;
create function pg_temp.ask(p_time text, p_phone text, p_person text default '', p_day date default null) returns jsonb language sql as $$
  select public.request_booking('test-salon', jsonb_build_object('service_id', (select service from t), 'day', coalesce(p_day, (select day from t)),
    'time', p_time, 'name', 'Fake Customer', 'phone', p_phone, 'person_id', p_person)); $$;

-- Nobody listed: the salon has one lane.
set local role anon;
select is(public.booking_slots('test-salon', (select service from t), (select day from t)), '{10:00,10:30,11:00}'::text[],
  'times fit inside the opening hours');
select is(public.booking_slots('test-salon', (select service from t), (select day from t) - 8), '{}'::text[], 'the past has no free times');
select is(public.booking_slots('test-salon', (select service from t), (select day from t) + 24), '{}'::text[], 'nor do days too far ahead');
select is(public.booking_slots('other-salon', (select service from t), (select day from t)), '{}'::text[], 'nor does a service of another salon');
select is(pg_temp.ask('10:00', '9800000100') ->> 'reference', '1', 'a customer asks for 10:00 and gets number 1');
select is(public.booking_slots('test-salon', (select service from t), (select day from t)), '{11:00}'::text[], 'the request holds its time');
select throws_ok($$select pg_temp.ask('10:30', '9800000101')$$, '22023', 'Sorry, that time is no longer free. Please choose another.', 'an overlapping time is refused');
select throws_ok($$select pg_temp.ask('10:07', '9800000101')$$, '22023', null, 'so is a time that was never offered');
select throws_ok($$select pg_temp.ask('11:00', 'call me')$$, '22023', null, 'the phone number must look like one');
select is(public.request_booking('test-salon', '{"website":"http://spam.example"}'), '{"ok": true}'::jsonb, 'spam is answered politely and kept nowhere');
select throws_ok($$select count(*) from public.bookings$$, '42501', null, 'visitors cannot read bookings');
select throws_ok($$select * from public.booking_people('5a200000-0000-0000-0000-000000000001')$$, '42501', null, 'or call the internal functions');
select throws_ok($$select public.claim_booking_alert(gen_random_uuid())$$, '42501', null, 'or claim alerts');

-- Two people listed: two bookings fit at one time. Customers see only the public names.
set local role authenticated;
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000001';
select lives_ok($$select public.answer_booking((select id from public.bookings where booking_no = 1), 'declined')$$, 'the salon declines the request');
insert into public.booking_staff (person_id, business_id, public_name) values
  ('5a300000-0000-0000-0000-000000000001', '5a200000-0000-0000-0000-000000000001', 'Asha'),
  ('5a300000-0000-0000-0000-000000000002', '5a200000-0000-0000-0000-000000000001', 'Bina');
set local role anon;
select ok(public.booking_page('test-salon')::text not like '%Private%' and public.booking_page('test-salon')::text not like '%98000000%11%'
  and public.booking_page('test-salon')::text not like '%Not Listed%', 'full names, staff phones and other staff stay private');
select is(jsonb_array_length(public.booking_page('test-salon') -> 'people'), 2, 'customers can choose between two people');
select is(public.booking_slots('test-salon', (select service from t), (select day from t)), '{10:00,10:30,11:00}'::text[], 'a declined request frees its time');
select lives_ok($$select pg_temp.ask('10:00', '9800000201', '5a300000-0000-0000-0000-000000000001')$$, 'one customer asks for Asha');
select is(public.booking_slots('test-salon', (select service from t), (select day from t), '5a300000-0000-0000-0000-000000000001'), '{11:00}'::text[], 'Asha is busy then');
select throws_ok($$select pg_temp.ask('10:00', '9800000202', '5a300000-0000-0000-0000-000000000003')$$, '22023', null, 'someone not listed cannot be booked');
select lives_ok($$select pg_temp.ask('10:00', '9800000202')$$, 'another asks for anybody');
select is(public.booking_slots('test-salon', (select service from t), (select day from t)), '{11:00}'::text[], 'now both are busy');
reset role;
select is((select person_id from public.bookings where phone = '9800000202'), '5a300000-0000-0000-0000-000000000002'::uuid, 'anybody became Bina, who was free');

-- The team answers. Staff can do this too.
set local role authenticated;
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000002';
select lives_ok($$select public.answer_booking((select id from public.bookings where phone = '9800000201'), 'confirmed')$$, 'staff confirm a booking');
select throws_ok($$select public.answer_booking((select id from public.bookings where phone = '9800000202'), 'confirmed', '5a300000-0000-0000-0000-000000000001')$$,
  '22023', null, 'Asha cannot take two at once');
select throws_ok($$select public.answer_booking((select id from public.bookings where phone = '9800000201'), 'done')$$, '22023', null, 'a future booking cannot be finished');
select lives_ok($$select public.answer_booking((select id from public.bookings where phone = '9800000202'), 'confirmed', '5a300000-0000-0000-0000-000000000001', (select day from t), '11:00')$$,
  'but she can at another time');
select throws_ok($$select public.add_booking('5a200000-0000-0000-0000-000000000001', jsonb_build_object('service_id', (select service from t), 'day', (select day from t),
  'time', '10:30', 'name', 'Walk In', 'person_id', '5a300000-0000-0000-0000-000000000001'))$$, '22023', null, 'a phone booking cannot go over a confirmed one');
select lives_ok($$select public.add_booking('5a200000-0000-0000-0000-000000000001', jsonb_build_object('service_id', (select service from t), 'day', (select day from t),
  'time', '10:30', 'name', 'Walk In'))$$, 'but goes to whoever is free');
select is((select status || ' ' || source from public.bookings where customer_name = 'Walk In'), 'confirmed team', 'and is confirmed at once');
delete from public.bookings;
select is((select count(*)::int from public.bookings), 4, 'staff cannot delete bookings');

-- The database itself refuses a double booking, even without the functions.
reset role;
select throws_ok($$insert into public.bookings (business_id, booking_no, status, service_name, person_id, lane, starts_at, ends_at, customer_name, phone)
  select business_id, 500, 'confirmed', 'x', person_id, lane, starts_at, ends_at, 'x', '9800000000' from public.bookings where phone = '9800000201'$$,
  '23P01', null, 'the table refuses two confirmed bookings for one person at one time');

-- Another salon.
set local role authenticated;
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.bookings) + (select count(*)::int from public.booking_services) + (select count(*)::int from public.booking_settings)
  + (select count(*)::int from public.booking_staff), 0, 'another salon sees nothing');
select throws_ok($$select public.add_booking('5a200000-0000-0000-0000-000000000001', '{}')$$, '42501', null, 'and cannot add bookings here');
reset role;
create temp table one as select id from public.bookings where phone = '9800000201';
grant select on one to authenticated;
set local role authenticated;
select throws_ok($$select public.answer_booking((select id from one), 'cancelled')$$, '42501', null, 'or answer them');

-- Closed days, the 24 hour hold and the limits.
set local request.jwt.claim.sub = '5a100000-0000-0000-0000-000000000001';
insert into public.booking_closed_days values ('5a200000-0000-0000-0000-000000000001', (select day + 1 from t));
set local role anon;
select is(public.booking_slots('test-salon', (select service from t), (select day + 1 from t)), '{}'::text[], 'a closed day has no free times');
select lives_ok($$select pg_temp.ask('10:00', '9800000300', '', (select day + 2 from t))$$, 'first request');
select lives_ok($$select pg_temp.ask('10:00', '9800000300', '', (select day + 3 from t))$$, 'second');
select lives_ok($$select pg_temp.ask('10:00', '9800000300', '', (select day + 4 from t))$$, 'third');
select throws_ok($$select pg_temp.ask('10:00', '980-000-0300', '', (select day + 5 from t))$$, '54000', null, 'a fourth from the same phone is refused, however it is written');
select lives_ok($$select pg_temp.ask('10:00', '9800000301', '', (select day + 2 from t))$$, 'the other person takes the same time');
select is(public.booking_slots('test-salon', (select service from t), (select day + 2 from t)), '{11:00}'::text[], 'both busy');
reset role;
update public.bookings set created_at = now() - interval '25 hours' where phone = '9800000300';
select is(public.booking_slots('test-salon', (select service from t), (select day + 2 from t)), '{10:00,10:30,11:00}'::text[], 'an unanswered request stops holding its time after a day');

-- Deleting people never fails or loses the history.
select lives_ok($$delete from public.people where business_id = '5a200000-0000-0000-0000-000000000001'$$, 'staff can be deleted');
select is((select count(*)::int from public.bookings where business_id = '5a200000-0000-0000-0000-000000000001' and person_id is null), 8, 'their bookings stay');

-- Alerts: once per request.
select is(public.claim_booking_alert((select id from public.bookings where phone = '9800000301')) ->> 'service', 'Haircut', 'a new request is announced');
select is(public.claim_booking_alert((select id from public.bookings where phone = '9800000301')), null, 'only once');
select is(public.claim_booking_alert((select id from public.bookings where source = 'team')), null, 'and the team''s own bookings are not');

select * from finish();
rollback;
