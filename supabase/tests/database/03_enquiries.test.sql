-- Enquiries: visitors can only send through submit_enquiry(); only members of the
-- business can read them; members can change only the status.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('c0000000-0000-0000-0000-0000000000c1', 'school-owner@test.invalid'),
  ('d0000000-0000-0000-0000-0000000000d1', 'other-owner@test.invalid');

insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('c0000000-0000-0000-0000-00000000000c', 'c0000000-0000-0000-0000-0000000000c1', 'Test School', 'test-school', 'school'),
  ('d0000000-0000-0000-0000-00000000000d', 'd0000000-0000-0000-0000-0000000000d1', 'Test Draft Consultancy', 'test-draft', 'consultancy');

insert into public.websites (business_id, config, is_published) values
  ('c0000000-0000-0000-0000-00000000000c', '{"brand":{"name":"School"}}', true),
  ('d0000000-0000-0000-0000-00000000000d', '{"brand":{"name":"Draft"}}', false);

-- ---------- Visitors ----------
set local role anon;

select throws_ok($$select * from public.enquiries$$, '42501', null,
  'visitors cannot read the enquiries table');
select throws_ok(
  $$insert into public.enquiries (business_id, name, phone) values ('c0000000-0000-0000-0000-00000000000c', 'X', '9800000000')$$,
  '42501', null, 'visitors cannot insert into the table directly');

select is(submit_enquiry('test-school', 'admission', 'Test Parent', '9800000010', 'parent@test.invalid',
  'Grade 5', 'Hello', 'after 4 pm') ->> 'ok', 'true', 'a visitor can send an admission enquiry');

select throws_ok($$select submit_enquiry('test-draft', 'consultation', 'Test', '9800000011', '', '', '', '')$$,
  'P0001', 'This website is not taking messages right now.', 'a draft website takes no messages');
select throws_ok($$select submit_enquiry('test-school', 'enquiry', '', '9800000012', '', '', '', '')$$,
  'P0001', 'Please enter your name.', 'a name is required');
select throws_ok($$select submit_enquiry('test-school', 'enquiry', 'Test', 'call me', '', '', '', '')$$,
  'P0001', 'Please enter a valid phone number.', 'an invalid phone number is refused');
select throws_ok($$select submit_enquiry('test-school', 'enquiry', 'Test', '9800000013', 'not-an-email', '', '', '')$$,
  'P0001', 'Please check your email address.', 'an invalid email is refused');
select throws_ok($$select submit_enquiry('test-school', 'order', 'Test', '9800000014', '', '', '', '')$$,
  'P0001', 'Please try again.', 'an unknown kind is refused');
select throws_ok($$select submit_enquiry('test-school', 'enquiry', 'Test', '9800000015', '', '', repeat('x', 1001), '')$$,
  'P0001', 'Your message is too long.', 'an over-long message is refused');

select submit_enquiry('test-school', 'enquiry', 'Test', '9800000020', '', '', '', '');
select submit_enquiry('test-school', 'enquiry', 'Test', '9800000020', '', '', '', '');
select submit_enquiry('test-school', 'enquiry', 'Test', '9800000020', '', '', '', '');
select throws_ok($$select submit_enquiry('test-school', 'enquiry', 'Test', '9800000020', '', '', '', '')$$,
  'P0001', 'You have already sent us a message. We will contact you soon.',
  'the fourth message in an hour from one phone is refused');

-- ---------- The owner ----------
set local role authenticated;
set local request.jwt.claim.sub = 'c0000000-0000-0000-0000-0000000000c1';

select is((select count(*)::int from public.enquiries), 4, 'the owner sees the enquiries of their business');
select lives_ok($$update public.enquiries set status = 'contacted' where phone = '9800000010'$$,
  'the owner can change the status');
select throws_ok($$update public.enquiries set phone = '9811111111'$$, '42501', null,
  'the owner cannot change what the visitor wrote');
select throws_ok($$delete from public.enquiries$$, '42501', null, 'enquiries cannot be deleted from the browser');

-- ---------- Another business ----------
set local request.jwt.claim.sub = 'd0000000-0000-0000-0000-0000000000d1';
select is((select count(*)::int from public.enquiries), 0, 'another business sees none of them');
update public.enquiries set status = 'closed';
reset role;
select is((select count(*)::int from public.enquiries where status = 'closed'), 0,
  'another business cannot change their status');

select * from finish();
rollback;
