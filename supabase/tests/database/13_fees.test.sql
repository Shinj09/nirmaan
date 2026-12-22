-- Fees: fee items, bills, payments and receipts. Who can see and change them.
-- All people and schools below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('f1000000-0000-0000-0000-000000000001', 'fee-owner@test.invalid', '{"full_name":"Fee Owner"}'),
  ('f1000000-0000-0000-0000-000000000002', 'fee-admin@test.invalid', '{"full_name":"Fee Admin"}'),
  ('f1000000-0000-0000-0000-000000000003', 'fee-teacher@test.invalid', '{"full_name":"Fee Teacher"}'),
  ('f1000000-0000-0000-0000-000000000004', 'fee-mother@test.invalid', '{"full_name":"Fee Mother"}'),
  ('f1000000-0000-0000-0000-000000000005', 'fee-father@test.invalid', '{"full_name":"Fee Father"}'),
  ('f1000000-0000-0000-0000-000000000006', 'fee-owner-b@test.invalid', '{"full_name":"Other Owner"}');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000001', 'Test Fee School', 'test-fee-school', 'school'),
  ('f2000000-0000-0000-0000-000000000002', 'f1000000-0000-0000-0000-000000000006', 'Other Fee School', 'other-fee-school', 'school');
insert into public.memberships (business_id, user_id, role) values
  ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000002', 'admin'),
  ('f2000000-0000-0000-0000-000000000001', 'f1000000-0000-0000-0000-000000000003', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name, section, roll_no, user_id, active) values
  ('f3000000-0000-0000-0000-000000000002', 'f2000000-0000-0000-0000-000000000001', 'staff', 'Test Teacher', '', '', '', 'f1000000-0000-0000-0000-000000000003', true),
  ('f3000000-0000-0000-0000-000000000011', 'f2000000-0000-0000-0000-000000000001', 'student', 'Child One', 'Grade 4', 'A', '1', null, true),
  ('f3000000-0000-0000-0000-000000000012', 'f2000000-0000-0000-0000-000000000001', 'student', 'Child Two', 'Grade 4', 'A', '2', null, true),
  ('f3000000-0000-0000-0000-000000000013', 'f2000000-0000-0000-0000-000000000001', 'student', 'Left Child', 'Grade 4', 'A', '3', null, false),
  ('f3000000-0000-0000-0000-000000000014', 'f2000000-0000-0000-0000-000000000001', 'student', 'Child Five', 'Grade 5', '', '1', null, true),
  ('f3000000-0000-0000-0000-000000000021', 'f2000000-0000-0000-0000-000000000002', 'student', 'Other Child', 'Grade 1', '', '1', null, true);
insert into public.classes (id, business_id, name, section) values
  ('f4000000-0000-0000-0000-000000000001', 'f2000000-0000-0000-0000-000000000001', 'Grade 4', 'A'),
  ('f4000000-0000-0000-0000-000000000002', 'f2000000-0000-0000-0000-000000000001', 'Grade 5', ''),
  ('f4000000-0000-0000-0000-000000000003', 'f2000000-0000-0000-0000-000000000002', 'Grade 1', '');
insert into public.guardian_links (business_id, person_id, user_id, relation) values
  ('f2000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000011', 'f1000000-0000-0000-0000-000000000004', 'Mother'),
  ('f2000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000012', 'f1000000-0000-0000-0000-000000000005', 'Father');

-- Visitors see nothing.
set local role anon;
select throws_ok($$select count(*) from public.fee_bills$$, '42501', null, 'visitors cannot read bills');
select throws_ok($$select count(*) from public.fee_items$$, '42501', null, 'nor fee items');
select throws_ok($$select * from public.fee_balances('f2000000-0000-0000-0000-000000000001')$$, '42501', null, 'nor balances');

set local role authenticated;
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000001';

-- Fee items (the price list).
insert into public.fee_items (business_id, class_id, name, amount, frequency) values
  ('f2000000-0000-0000-0000-000000000001', 'f4000000-0000-0000-0000-000000000001', 'Tuition', 3500, 'monthly'),
  ('f2000000-0000-0000-0000-000000000001', null, 'Computer', 500, 'monthly');
select is((select count(*)::int from public.fee_items), 2, 'the owner adds fee items');
select throws_ok($$insert into public.fee_items (business_id, name, amount) values ('f2000000-0000-0000-0000-000000000002', 'Sneaky', 1)$$,
  '42501', null, 'but not for another school');
select throws_ok($$insert into public.fee_items (business_id, class_id, name, amount) values
  ('f2000000-0000-0000-0000-000000000001', 'f4000000-0000-0000-0000-000000000003', 'Wrong class', 1)$$,
  '23503', null, 'and not with another school''s class');
select throws_ok($$insert into public.fee_items (business_id, name, amount) values ('f2000000-0000-0000-0000-000000000001', 'Negative', -5)$$,
  '23514', null, 'a fee item cannot be negative');

-- Bills.
select is((select row(created, skipped)::text from public.create_fee_bills('f2000000-0000-0000-0000-000000000001',
    array['f3000000-0000-0000-0000-000000000011', 'f3000000-0000-0000-0000-000000000012',
          'f3000000-0000-0000-0000-000000000013', 'f3000000-0000-0000-0000-000000000021']::uuid[],
    'Poush 2083', null,
    '[{"name":"Tuition","amount":3500},{"name":"Computer","amount":500},{"name":"Scholarship","amount":-1000}]')),
  '(2,2)', 'bills are made for current students of this school only');
select is((select array_agg(bill_no order by bill_no)::text from public.fee_bills where business_id = 'f2000000-0000-0000-0000-000000000001'),
  '{1,2}', 'bill numbers start at 1');
select is((select sum(l.amount) from public.fee_bill_lines l join public.fee_bills b on b.id = l.bill_id
           where b.person_id = 'f3000000-0000-0000-0000-000000000011'), 3000.00::numeric, 'a discount line lowers the bill');
select is((select row(created, skipped)::text from public.create_fee_bills('f2000000-0000-0000-0000-000000000001',
    array['f3000000-0000-0000-0000-000000000011', 'f3000000-0000-0000-0000-000000000014']::uuid[],
    '  poush 2083 ', null, '[{"name":"Tuition","amount":3500}]')),
  '(1,1)', 'a student already billed for the period is skipped, whatever the capitals');
select is((select bill_no from public.fee_bills where person_id = 'f3000000-0000-0000-0000-000000000014'), 3, 'numbers keep counting');

select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  'Magh 2083', null, '[]')$$, '22023', null, 'a bill needs lines');
select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  'Magh 2083', null, '[{"name":"Tuition","amount":100},{"name":"Discount","amount":-200}]')$$, '22023', null, 'discounts cannot be larger than the fees');
select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  'Magh 2083', null, '[{"name":"Tuition","amount":10.555}]')$$, '22023', null, 'amounts have at most 2 decimals');
select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  'Magh 2083', null, '[{"name":"Tuition","amount":"100"}]')$$, '22023', null, 'amounts must be numbers');
select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  '   ', null, '[{"name":"Tuition","amount":100}]')$$, '22023', null, 'a bill needs a period');
select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  'Magh 2083', public.nepal_today() + 500, '[{"name":"Tuition","amount":100}]')$$, '22023', null, 'the due date must be sensible');

-- Payments and receipts.
select is((select receipt_no from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 2000, 'cash', public.nepal_today(), '', 'First part')),
  1, 'the first receipt is number 1');
select is((select receipt_no from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 500.50, 'esewa', public.nepal_today() - 1, 'ES123')),
  2, 'the next one is number 2');
select is((select received_by_name || ' / ' || method || ' / ' || note from public.fee_payments where receipt_no = 1
           and business_id = 'f2000000-0000-0000-0000-000000000001'), 'Fee Owner / cash / First part', 'who received it is saved');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 0, 'cash', public.nepal_today())$$,
  '22023', null, 'a payment must be above 0');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 100.123, 'cash', public.nepal_today())$$,
  '22023', null, 'and have at most 2 decimals');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 100, 'bitcoin', public.nepal_today())$$,
  '22023', null, 'and use a known method');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 100, 'cash', public.nepal_today() + 1)$$,
  '22023', null, 'and cannot be dated in the future');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000021', 100, 'cash', public.nepal_today())$$,
  '42501', null, 'another school''s student cannot be paid for');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000002', 100, 'cash', public.nepal_today())$$,
  '42501', null, 'payments are only for students');

select is((select row(billed, paid, balance)::text from public.fee_balances('f2000000-0000-0000-0000-000000000001')
           where person_id = 'f3000000-0000-0000-0000-000000000011'), '(3000.00,2500.50,499.50)', 'the balance is billed minus paid');
select is((select count(*)::int from public.fee_balances('f2000000-0000-0000-0000-000000000001')
           where person_id = 'f3000000-0000-0000-0000-000000000013'), 0, 'a student who left with no fee records is not listed');

-- Corrections keep the history.
select throws_ok($$select public.void_fee_payment((select id from public.fee_payments where receipt_no = 2
  and business_id = 'f2000000-0000-0000-0000-000000000001'), 'x')$$, '22023', null, 'voiding needs a reason');
select lives_ok($$select public.void_fee_payment((select id from public.fee_payments where receipt_no = 2
  and business_id = 'f2000000-0000-0000-0000-000000000001'), 'Entered twice')$$, 'a wrong payment is voided');
select is((select balance from public.fee_balances('f2000000-0000-0000-0000-000000000001')
           where person_id = 'f3000000-0000-0000-0000-000000000011'), 1000.00::numeric, 'a voided payment no longer counts');
select throws_ok($$select public.void_fee_payment((select id from public.fee_payments where receipt_no = 2
  and business_id = 'f2000000-0000-0000-0000-000000000001'), 'Again')$$, '22023', null, 'and cannot be voided twice');
select is((select count(*)::int from public.fee_payments where business_id = 'f2000000-0000-0000-0000-000000000001'), 2,
  'the voided payment stays on record');

select throws_ok($$update public.fee_payments set amount = 1 where business_id = 'f2000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'payments cannot be edited directly');
select throws_ok($$delete from public.fee_payments where business_id = 'f2000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'or deleted');
select throws_ok($$delete from public.fee_bills where business_id = 'f2000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'nor bills');
select throws_ok($$insert into public.fee_bills (business_id, person_id, bill_no, period)
  values ('f2000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000011', 99, 'X')$$,
  '42501', null, 'bills are only made through create_fee_bills');
select throws_ok($$select count(*) from public.fee_counters$$, '42501', null, 'the number counters are not readable');

select lives_ok($$select public.cancel_fee_bill((select id from public.fee_bills where person_id = 'f3000000-0000-0000-0000-000000000014'))$$,
  'a wrong bill is cancelled');
select is((select billed from public.fee_balances('f2000000-0000-0000-0000-000000000001')
           where person_id = 'f3000000-0000-0000-0000-000000000014'), 0::numeric, 'a cancelled bill no longer counts');
select throws_ok($$select public.cancel_fee_bill((select id from public.fee_bills where person_id = 'f3000000-0000-0000-0000-000000000014'))$$,
  '22023', null, 'and cannot be cancelled twice');
select is((select created from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000014']::uuid[],
  'Poush 2083', null, '[{"name":"Tuition","amount":3000}]')), 1, 'the period can be billed again after a cancel');

-- An admin works the same way as the owner.
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.fee_bills where business_id = 'f2000000-0000-0000-0000-000000000001'), 4, 'an admin sees the bills');
select is((select receipt_no from public.record_fee_payment('f3000000-0000-0000-0000-000000000012', 3000, 'bank', public.nepal_today(), 'TXN-1')),
  3, 'and records payments');

-- Teachers and other staff do not see fees.
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.fee_bills), 0, 'teachers do not see bills');
select is((select count(*)::int from public.fee_payments), 0, 'or payments');
select is((select count(*)::int from public.fee_items), 0, 'or the fee items');
select is((select count(*)::int from public.fee_balances('f2000000-0000-0000-0000-000000000001')), 0, 'or balances');
select throws_ok($$select * from public.record_fee_payment('f3000000-0000-0000-0000-000000000011', 100, 'cash', public.nepal_today())$$,
  '42501', null, 'and cannot record payments');
select throws_ok($$select * from public.create_fee_bills('f2000000-0000-0000-0000-000000000001', array['f3000000-0000-0000-0000-000000000012']::uuid[],
  'Magh 2083', null, '[{"name":"Tuition","amount":1}]')$$, '42501', null, 'or make bills');
select throws_ok($$select public.child_fees('f3000000-0000-0000-0000-000000000011')$$, '42501', null, 'or read a student''s fees');

-- Parents see only their own child's statement.
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000004';
select is(((public.child_fees('f3000000-0000-0000-0000-000000000011') ->> 'balance')::numeric), 1000.00::numeric, 'a parent sees their child''s balance');
select is(jsonb_array_length(public.child_fees('f3000000-0000-0000-0000-000000000011') -> 'payments'), 2, 'and the payments');
select is(public.child_fees('f3000000-0000-0000-0000-000000000011') -> 'payments' -> 1 ->> 'voided', 'true', 'with voided ones marked');
select is(public.child_fees('f3000000-0000-0000-0000-000000000011') -> 'bills' -> 0 -> 'lines' -> 2 ->> 'name', 'Scholarship', 'and the bill lines');
select throws_ok($$select public.child_fees('f3000000-0000-0000-0000-000000000012')$$, '42501', null, 'but not another child''s');
select is((select count(*)::int from public.fee_bills), 0, 'parents cannot read the fee tables directly');
select is((select count(*)::int from public.fee_balances('f2000000-0000-0000-0000-000000000001')), 0, 'or the school''s balances');

-- Another school sees none of this and counts its own numbers.
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000006';
select is((select count(*)::int from public.fee_bills where business_id = 'f2000000-0000-0000-0000-000000000001'), 0, 'another school sees no bills');
select is((select count(*)::int from public.fee_balances('f2000000-0000-0000-0000-000000000001')), 0, 'or balances');
select is((select created from public.create_fee_bills('f2000000-0000-0000-0000-000000000002', array['f3000000-0000-0000-0000-000000000021']::uuid[],
  'Poush 2083', null, '[{"name":"Tuition","amount":2000}]')), 1, 'it bills its own students');
select is((select bill_no from public.fee_bills where business_id = 'f2000000-0000-0000-0000-000000000002'), 1, 'with its own bill numbers');
select throws_ok($$select public.cancel_fee_bill((select id from public.fee_bills where person_id = 'f3000000-0000-0000-0000-000000000011' limit 1))$$,
  '42501', null, 'and cannot cancel another school''s bills');

-- Records protect the student row.
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000001';
select throws_ok($$delete from public.people where id = 'f3000000-0000-0000-0000-000000000012'$$,
  '23503', null, 'a student with fee records cannot be deleted');
select lives_ok($$delete from public.people where id = 'f3000000-0000-0000-0000-000000000013'$$, 'a student without them can');

-- A parent whose child has left no longer sees the fees; the school still does.
reset role;
update public.people set active = false where id = 'f3000000-0000-0000-0000-000000000011';
set local role authenticated;
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000004';
select throws_ok($$select public.child_fees('f3000000-0000-0000-0000-000000000011')$$, '42501', null, 'a parent of a student who left loses access');
set local request.jwt.claim.sub = 'f1000000-0000-0000-0000-000000000001';
select is((select balance from public.fee_balances('f2000000-0000-0000-0000-000000000001')
           where person_id = 'f3000000-0000-0000-0000-000000000011'), 1000.00::numeric, 'the school still sees what a student who left owes');

-- Deleting a whole school still removes everything.
reset role;
select lives_ok($$delete from public.businesses where id = 'f2000000-0000-0000-0000-000000000001'$$, 'a school with fee records can still be deleted');
select is((select count(*)::int from public.fee_payments where business_id = 'f2000000-0000-0000-0000-000000000001'), 0, 'with its payments');

select * from finish();
rollback;
