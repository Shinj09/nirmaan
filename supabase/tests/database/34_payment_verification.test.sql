-- Payment verification (0040): a claim is not money, one check counts once, part payments and refunds add up, and nobody else's money is seen.
-- All people, businesses and payments below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','staff','other','shop','rival','bag','cap','r1','r2','r3','r4']);
create temp table tok (k text primary key, t uuid, id uuid);
grant select on ids to authenticated, anon;
grant select, insert, update on tok to authenticated, anon;
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.t(p text) returns uuid language sql stable as $$ select t from tok where k = p $$;
create function pg_temp.o(p text) returns uuid language sql stable as $$ select id from tok where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kathmandu')::date $$;
insert into auth.users (id, email, raw_user_meta_data) select id, k || '@verify.test', jsonb_build_object('full_name', 'Fake ' || k) from ids where k in ('owner','admin','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type, phone) values
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Verify Shop', 'verify-shop', 'retail shop', '9800000001'), (pg_temp.i('rival'), pg_temp.i('other'), 'Rival', 'verify-rival', 'retail shop', '');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('shop'), pg_temp.i('admin'), 'admin'), (pg_temp.i('shop'), pg_temp.i('staff'), 'staff');
insert into public.websites (business_id, config, is_published) values (pg_temp.i('shop'), '{}', true), (pg_temp.i('rival'), '{}', true);
insert into public.products (id, business_id, name, price) values (pg_temp.i('bag'), pg_temp.i('shop'), 'Bag', 1000), (pg_temp.i('cap'), pg_temp.i('rival'), 'Cap', 300);
create function pg_temp.buy(p text, p_n int, p_payment text default 'qr') returns void language plpgsql as $$
declare v uuid;
begin
  v := (public.place_order('verify-shop', 'Asha', (9810000000 + p_n)::text, 'Street', '', jsonb_build_array(jsonb_build_object('product_id', pg_temp.i('bag'), 'quantity', 2)), p_payment) ->> 'token')::uuid;
  insert into tok (k, t) values (p, v);
end; $$;
create function pg_temp.st(p text) returns text language sql stable as $$ select status || ' ' || payment_status || ' ' || paid_amount || ' ' || refunded_amount from public.orders where id = pg_temp.o(p) $$;
create function pg_temp.claim(p text) returns uuid language sql stable as $$ select id from public.payment_submissions where order_id = pg_temp.o(p) and status in ('sent', 'checking') $$;
create function pg_temp.sales() returns numeric language sql as $$ select (public.business_analytics(pg_temp.i('shop'), pg_temp.today(), pg_temp.today()) ->> 'total')::numeric $$;

-- Ways to pay: the owner only.
set local role authenticated;
select pg_temp.login('admin') \g /dev/null
select throws_ok($$select public.save_payment_method(pg_temp.i('shop'), null, '{"kind":"esewa","name":"eSewa","payee_name":"Admin","account_no":"9811111111"}')$$, '42501', null, 'an admin cannot decide where the money goes');
select throws_ok($$insert into public.payment_methods (business_id, kind, name) values (pg_temp.i('shop'), 'manual', 'x')$$, '42501', null, 'nor write it directly');
select pg_temp.login('owner') \g /dev/null
select throws_ok($$insert into public.payment_settings (business_id, qr_on) values (pg_temp.i('shop'), true)$$, '23514', null, 'pay first needs a way to pay');
select throws_ok($$select public.save_payment_method(pg_temp.i('shop'), null, '{"kind":"bank","name":"Bank","payee_name":"Fake Shop"}')$$, '22023', null, 'a bank without an account or QR is refused');
select throws_ok($$select public.save_payment_method(pg_temp.i('rival'), null, '{"kind":"esewa","name":"eSewa","payee_name":"Me","account_no":"9811111111"}')$$, '42501', null, 'not for another business');
select lives_ok($$select public.save_payment_method(pg_temp.i('shop'), null, '{"kind":"esewa","name":"eSewa","payee_name":"Fake Shop","account_no":"9800000001"}')$$, 'the owner adds eSewa');
select lives_ok($$select public.save_payment_method(pg_temp.i('shop'), null, '{"kind":"bank","name":"Bank","payee_name":"Fake Shop","account_no":"00112233","bank_name":"Fake Bank","bank_branch":"Patan","is_default":true}')$$, 'and a bank as the first choice');
select is((select string_agg(name, ',') from public.payment_methods where is_default), 'Bank', 'there is one first choice');
insert into public.payment_settings (business_id, qr_on, whatsapp) values (pg_temp.i('shop'), true, '9779800000055');
select pg_temp.login('other') \g /dev/null
select is((select count(*)::int from public.payment_methods), 0, 'another business sees none of it');

-- The customer.
set local role anon;
select throws_ok('select * from public.payment_submissions', '42501', null, 'a visitor cannot read claims');
select pg_temp.buy('a', 1); select pg_temp.buy('b', 2); select pg_temp.buy('c', 3); select pg_temp.buy('d', 4); select pg_temp.buy('w', 5, 'whatsapp'); select pg_temp.buy('x', 6);
reset role;
update tok set id = o.id from public.orders o where o.track_token = tok.t;
set local role anon;
select is(jsonb_path_query_array(public.order_page(pg_temp.t('a')), '$.pay.methods[*].name'), '["Bank", "eSewa"]', 'the customer sees the ways to pay, the first choice first');
select is(public.order_page(pg_temp.t('a')) ->> 'whatsapp', '9779800000055', 'and the number for payments');
select throws_ok($$select public.submit_payment(pg_temp.t('a'), null, 2000)$$, '22023', null, 'a claim needs a number or a picture');
select throws_ok($$select public.submit_payment(pg_temp.t('a'), 'AAAA1111', -5)$$, '22023', null, 'and a real amount');
select throws_ok($$select public.submit_payment(pg_temp.t('a'), null, 2000, null, '', pg_temp.t('b')::text || '/11111111-1111-1111-1111-111111111111.jpg')$$, '22023', null, 'and not a picture of another order');
select lives_ok($$select public.submit_payment(pg_temp.t('a'), 'aaaa 1111', 2000, null, 'from Asha')$$, 'the customer says it is paid');
select lives_ok($$select public.submit_payment(pg_temp.t('a'), 'AAAA1111', 2000)$$, 'a second tap changes nothing');
select throws_ok($$select public.submit_payment(pg_temp.t('b'), 'AAAA1111', 2000)$$, '22023', null, 'the same transaction cannot pay another order');
select throws_ok($$select public.verify_payment(gen_random_uuid(), 2000)$$, '42501', null, 'a visitor cannot confirm');
select throws_ok($$update public.orders set payment_status = 'paid'$$, '42501', null, 'or write the status');

-- The team.
set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select is(pg_temp.st('a'), 'payment_check payment_submitted 0.00 0.00', 'a claim is not money');
select is((select count(*)::int from public.payment_submissions where order_id = pg_temp.o('a')), 1, 'and is there once');
select is(pg_temp.sales(), 0::numeric, 'nor a sale');
select pg_temp.login('other') \g /dev/null
select is((select count(*)::int from public.payment_submissions) + (select count(*)::int from public.payment_events), 0, 'another business sees no claims');
reset role;
create temp table c as select k, (select s.id from public.payment_submissions s where s.order_id = tok.id) id from tok where k = 'a';
grant select on c to authenticated;
set local role authenticated;
select throws_ok($$select public.verify_payment((select id from c), 2000)$$, '42501', null, 'and cannot confirm them');
select throws_ok($$select public.reject_payment((select id from c), 'Not mine')$$, '42501', null, 'or reject them');
select pg_temp.login('owner') \g /dev/null
update public.payment_settings set staff_confirm = false;
select pg_temp.login('staff') \g /dev/null
select is((select count(*)::int from public.payment_submissions), 0, 'staff without the right see no claims');
select throws_ok($$select public.verify_payment((select id from c), 2000)$$, '42501', null, 'and cannot confirm');
select throws_ok($$select public.check_payment(pg_temp.o('a'), true)$$, '42501', null, 'also not the old way');
select throws_ok($$select public.receive_payment(pg_temp.o('w'), pg_temp.i('r1'), 2000, 'cash')$$, '42501', null, 'or write down cash');
update public.payment_settings set staff_confirm = true;
select is((select count(*)::int from public.payment_submissions), 0, 'staff cannot give themselves the right');
select pg_temp.login('owner') \g /dev/null
update public.payment_settings set staff_confirm = true;
select pg_temp.login('staff') \g /dev/null
select lives_ok($$select public.start_payment_check(pg_temp.claim('a'))$$, 'staff with the right open it');
select is(pg_temp.st('a'), 'payment_check verification_pending 0.00 0.00', 'the customer sees that the store is looking');
select throws_ok($$select public.verify_payment(pg_temp.claim('a'), 2500)$$, '22023', null, 'not more than is to pay');
select is(public.verify_payment(pg_temp.claim('a'), 2000) ->> 'already', 'false', 'the money is there');
select is(public.verify_payment((select id from c), 2000) ->> 'already', 'true', 'a second tap counts nothing twice');
select is(pg_temp.st('a'), 'confirmed paid 2000.00 0.00', 'paid and confirmed');
select is((select count(*)::int from public.order_payments), 1, 'one payment');
select is((select string_agg(kind || ':' || actor_name, ',' order by id) from public.payment_events where order_id = pg_temp.o('a')), 'submitted:,checking:Fake staff,accepted:Fake staff,confirmed:Fake staff', 'with its history');
select throws_ok('update public.payment_events set note = $$x$$', '42501', null, 'which nobody changes');
select throws_ok('delete from public.order_payments', '42501', null, 'or erases');
select throws_ok($$select public.refund_payment(pg_temp.o('a'), pg_temp.i('r2'), 500, 'bank', 'one bag broken')$$, '42501', null, 'staff do not write refunds');
select pg_temp.login('admin') \g /dev/null
select is(pg_temp.sales(), 2000::numeric, 'now it is a sale');

-- Refunds.
select throws_ok($$select public.refund_payment(pg_temp.o('a'), pg_temp.i('r2'), 2001, 'bank', 'too much')$$, '22023', null, 'not more than was paid');
select lives_ok($$select public.refund_payment(pg_temp.o('a'), pg_temp.i('r2'), 500, 'bank', 'one bag broken')$$, 'an admin gives a part back');
select lives_ok($$select public.refund_payment(pg_temp.o('a'), pg_temp.i('r2'), 500, 'bank', 'one bag broken')$$, 'a second tap');
select is(pg_temp.st('a'), 'confirmed paid 2000.00 500.00', 'counts once');
select is(pg_temp.sales(), 1500::numeric, 'and the sales go down');
select is(public.books_sync(pg_temp.i('shop')), 2, 'the books get both');
select is(public.books_sync(pg_temp.i('shop')), 0, 'once');
select is((select sum(l.debit - l.credit) from public.book_lines l join public.book_accounts a on a.id = l.account_id where a.key = 'bank'), 1500.00, 'the bank has the difference');
select is((select sum(l.credit - l.debit) from public.book_lines l join public.book_accounts a on a.id = l.account_id where a.key = 'sales'), 1500.00, 'and so have the sales');
select is((select (x ->> 'quantity')::int from jsonb_array_elements(public.business_analytics(pg_temp.i('shop'), pg_temp.today(), pg_temp.today()) -> 'items') x), 2, 'two bags were sold, once');
select lives_ok($$select public.refund_payment(pg_temp.o('a'), pg_temp.i('r3'), 1500, 'cash', 'all of it back')$$, 'the rest too');
select is(pg_temp.st('a'), 'confirmed refunded 2000.00 2000.00', 'refunded');
select is(pg_temp.sales(), 0::numeric, 'nothing is left');

-- Rejected, then sent again.
set local role anon;
select public.submit_payment(pg_temp.t('b'), 'BBBB1111', 2000) \g /dev/null
set local role authenticated;
select throws_ok($$select public.reject_payment(pg_temp.claim('b'), '')$$, '22023', null, 'a rejection needs a reason');
select lives_ok($$select public.reject_payment(pg_temp.claim('b'), 'Payment not received')$$, 'the money is not there');
select is(pg_temp.st('b'), 'awaiting_payment payment_rejected 0.00 0.00', 'the order waits again');
set local role anon;
select is(public.order_page(pg_temp.t('b')) #>> '{claim,reason}', 'Payment not received', 'the customer sees why');
select is(jsonb_typeof(public.order_page(pg_temp.t('b')) -> 'pay'), 'object', 'and how to pay');
select lives_ok($$select public.submit_payment(pg_temp.t('b'), 'BBBB2222', 800)$$, 'and sends it again, only a part');
set local role authenticated;
select is((select count(*)::int from public.payment_submissions where order_id = pg_temp.o('b')), 2, 'the rejected one is kept');

-- A part, checked without confirming the sale; then the rest.
select lives_ok($$select public.verify_payment(pg_temp.claim('b'), 800, false)$$, 'a part arrived');
select is(pg_temp.st('b'), 'awaiting_payment partially_paid 800.00 0.00', 'the order still waits');
select is(pg_temp.sales(), 800::numeric, 'only what arrived counts');
reset role;
update public.orders set created_at = now() - interval '3 days', updated_at = now() - interval '3 days' where id = pg_temp.o('b');
select is(public.release_unpaid_orders(), 0, 'an order with money in it is never closed by itself');
set local role anon;
select is((public.order_page(pg_temp.t('b')) ->> 'due')::numeric, 1200::numeric, 'the customer sees the rest');
select is(public.order_page(pg_temp.t('b')) ->> 'expired', 'false', 'and can still pay it');
set local role authenticated;
select throws_ok($$select public.edit_order(pg_temp.o('b'), 'Asha', '9810000002', 'Street', '', '[]')$$, '22023', null, 'its items stay as they were paid');
select lives_ok($$select public.receive_payment(pg_temp.o('b'), pg_temp.i('r4'), 1200, 'cash', false)$$, 'the rest in cash');
select lives_ok($$select public.receive_payment(pg_temp.o('b'), pg_temp.i('r4'), 1200, 'cash', false)$$, 'a second tap');
select is(pg_temp.st('b'), 'new paid 2000.00 0.00', 'paid, and the sale waits to be confirmed');
select is((public.business_analytics(pg_temp.i('shop'), pg_temp.today() - 5, pg_temp.today()) ->> 'count')::int, 2, 'two payments of one order are one sale');
select throws_ok($$select public.delete_order(pg_temp.o('b'))$$, '22023', null, 'an order with a payment history stays');

-- New evidence replaces the open one; the old one can no longer be confirmed.
set local role anon;
select public.submit_payment(pg_temp.t('c'), 'CCCC1111', 2000) \g /dev/null
set local role authenticated;
reset role; insert into c values ('c', pg_temp.claim('c')); set local role anon;
select lives_ok($$select public.submit_payment(pg_temp.t('c'), 'CCCC2222', 2000)$$, 'a corrected number');
set local role authenticated;
select throws_ok($$select public.verify_payment((select id from c where k = 'c'), 2000)$$, '22023', null, 'the replaced one cannot be confirmed');
select is((select count(*)::int from public.payment_submissions where order_id = pg_temp.o('c') and status = 'sent'), 1, 'one is open');

-- The old ways still work, and a WhatsApp order is written down as a payment too.
select lives_ok($$select public.check_payment(pg_temp.o('w'), true)$$, 'marked paid');
select is(pg_temp.st('w'), 'confirmed paid 2000.00 0.00', 'the money is written down');
set local role anon;
select public.send_payment(pg_temp.t('d'), 'DDDD1111') \g /dev/null
set local role authenticated;
select lives_ok($$select public.check_payment(pg_temp.o('d'), true)$$, 'a page from before 0040');
select is(pg_temp.st('d'), 'confirmed paid 2000.00 0.00', 'does the same');

-- An order marked paid before 0040 keeps counting, and can be refunded.
reset role;
update public.orders set status = 'delivered', paid_at = now(), payment_status = 'paid' where id = pg_temp.o('x');
set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select is(pg_temp.sales(), 8000::numeric, 'an old paid order counts by its total');
select lives_ok($$select public.refund_payment(pg_temp.o('x'), gen_random_uuid(), 500, 'cash', 'came too late')$$, 'and can be refunded in part');
select is(pg_temp.st('x') || ' ' || pg_temp.sales(), 'delivered paid 2000.00 500.00 7500.00', 'with the right rest');
select lives_ok($$update public.orders set status = 'cancelled' where id = pg_temp.o('a')$$, 'the refunded order is cancelled');
select throws_ok($$update public.orders set status = 'new' where id = pg_temp.o('a')$$, '22023', null, 'and does not come back');

-- What the review found.
set local role anon;
select pg_temp.buy('e', 7, 'whatsapp'); select pg_temp.buy('f', 8); select pg_temp.buy('g', 9); select pg_temp.buy('h', 10);
select public.submit_payment(pg_temp.t('f'), 'FFFF1111', 2000) \g /dev/null
select public.submit_payment(pg_temp.t('h'), 'HHHH1111', 500) \g /dev/null
reset role;
update tok set id = o.id from public.orders o where o.track_token = tok.t and tok.id is null;
insert into c values ('f', pg_temp.claim('f')), ('h', pg_temp.claim('h'));
set local role authenticated;
select throws_ok($$select public.confirm_order(pg_temp.o('e'))$$, '22023', 'Check the payment first.', 'an unpaid order is not confirmed');
select lives_ok($$select public.receive_payment(pg_temp.o('e'), gen_random_uuid(), 800, 'cash', false)$$, 'a deposit');
select lives_ok($$select public.confirm_order(pg_temp.o('e'))$$, 'then the order may be confirmed');
select is(pg_temp.st('e'), 'confirmed partially_paid 800.00 0.00', 'with the rest still open');
select is((select string_agg(kind, ',' order by id) from public.payment_events where order_id = pg_temp.o('e')), 'received,confirmed', 'and who confirmed it is kept');
update public.orders set status = 'cancelled' where id = pg_temp.o('e');
select lives_ok($$update public.orders set status = 'confirmed' where id = pg_temp.o('e')$$, 'a cancel by mistake can be undone when money is in');
select lives_ok($$select public.receive_payment(pg_temp.o('e'), gen_random_uuid(), 1200, 'bank')$$, 'the rest');
select lives_ok($$select public.edit_order(pg_temp.o('e'), 'Asha', '9810000007', 'Street', '', (select jsonb_build_array(jsonb_build_object('id', id, 'quantity', 1)) from public.order_items where order_id = pg_temp.o('e')))$$, 'one bag less');
select lives_ok($$select public.refund_payment(pg_temp.o('e'), gen_random_uuid(), 1000, 'bank', 'one bag less')$$, 'its money back');
select is(pg_temp.st('e'), 'confirmed paid 2000.00 1000.00', 'still paid');
select lives_ok($$select public.edit_order(pg_temp.o('e'), 'Asha', '9810000007', 'Street', '', (select jsonb_build_array(jsonb_build_object('id', id, 'quantity', 2)) from public.order_items where order_id = pg_temp.o('e')))$$, 'the second bag again');
select is((public.order_page(pg_temp.t('e')) ->> 'due')::numeric, 1000::numeric, 'has to be paid again');
update public.orders set status = 'cancelled' where id = pg_temp.o('f');
select throws_ok($$select public.verify_payment((select id from c where k = 'f'), 2000)$$, '22023', null, 'a payment of a cancelled order is not confirmed');
select lives_ok($$select public.reject_payment((select id from c where k = 'f'), 'Order cancelled')$$, 'it is rejected');
select throws_ok($$select public.check_payment(pg_temp.o('h'), true)$$, '22023', null, 'an old page cannot turn a part into the whole');
select lives_ok($$select public.reject_payment((select id from c where k = 'h'), 'Payment not received')$$, 'rejected');
select lives_ok($$select public.receive_payment(pg_temp.o('h'), gen_random_uuid(), 500, 'cash')$$, 'then cash comes in');
select is(pg_temp.st('h'), 'confirmed partially_paid 500.00 0.00', 'which counts more than the old rejection');
select is((select spent from public.customer_list(pg_temp.i('shop'), '9810000010')), 500::numeric, 'a customer spent what arrived');
select lives_ok($$select public.save_payment_method(pg_temp.i('shop'), (select id from public.payment_methods where name = 'eSewa'), '{"kind":"manual","name":"eSewa","payee_name":"Old","account_no":"9811111111","qr_text":"OLD-QR-TEXT","instructions":"Pay at the counter"}')$$, 'another kind');
select is((select payee_name || account_no || qr_text from public.payment_methods where name = 'eSewa'), '', 'does not keep the old account');

-- What the second review found.
reset role;
create function pg_temp.items(p text, p_n int) returns jsonb language sql stable as $$ select jsonb_agg(jsonb_build_object('id', id, 'quantity', p_n)) from public.order_items where order_id = pg_temp.o(p) $$;
set local role anon;
select pg_temp.buy('m', 11, 'whatsapp'); select pg_temp.buy('n', 12, 'whatsapp'); select pg_temp.buy('p', 13); select pg_temp.buy('q', 14); select pg_temp.buy('r', 15, 'whatsapp');
reset role;
update tok set id = o.id from public.orders o where o.track_token = tok.t and tok.id is null;
set local role authenticated;
select lives_ok($$select public.receive_payment(pg_temp.o('m'), gen_random_uuid(), 500, 'cash', false)$$, 'a deposit');
select lives_ok($$select public.refund_payment(pg_temp.o('m'), gen_random_uuid(), 500, 'cash', 'wrong order')$$, 'given back');
select is(pg_temp.st('m') || ' ' || (public.order_page(pg_temp.t('m')) ->> 'due'), 'awaiting_payment refunded 500.00 500.00 2000.00', 'the whole order is to pay again');
select throws_ok($$select public.confirm_order(pg_temp.o('m'))$$, '22023', 'Check the payment first.', 'and is not confirmed without money');
select lives_ok($$select public.receive_payment(pg_temp.o('m'), gen_random_uuid(), 1000, 'cash')$$, 'money comes in again');
select is(pg_temp.st('m'), 'confirmed partially_paid 1500.00 500.00', 'and counts');
set local role anon;
select lives_ok($$select public.submit_payment(pg_temp.t('m'), 'MMMM1111', 1000)$$, 'the customer pays the rest');
set local role authenticated;
select throws_ok($$select public.edit_order(pg_temp.o('m'), 'Asha', '9810000011', 'Street', '', pg_temp.items('m', 1))$$, '22023', null, 'the items stay while a payment is open');
select throws_ok($$select public.refund_payment(pg_temp.o('m'), gen_random_uuid(), 1000, 'cash', 'changed mind')$$, '22023', null, 'and nothing is given back before it is answered');
select lives_ok($$select public.verify_payment(pg_temp.claim('m'), 1000)$$, 'it can always be answered');
select is(pg_temp.st('m'), 'confirmed paid 2500.00 500.00', 'paid');
create temp table was as select pg_temp.sales() n;
update public.orders set status = 'cancelled' where id = pg_temp.o('m');
select is(pg_temp.sales(), (select n from was), 'a cancelled order keeps its money until it is given back');
select lives_ok($$select public.refund_payment(pg_temp.o('m'), gen_random_uuid(), 2000, 'bank', 'cancelled')$$, 'which is written down');
select is(pg_temp.sales(), (select n - 2000 from was), 'and lowers the sales');
select lives_ok($$select public.books_sync(pg_temp.i('shop'))$$, 'the books follow');
select is((select sum(l.credit - l.debit) from public.book_lines l join public.book_accounts a on a.id = l.account_id where a.key = 'sales'), pg_temp.sales(), 'and agree with the analytics');
-- Marked paid before 0040, then made bigger.
reset role;
update public.orders set status = 'confirmed', paid_at = now(), payment_status = 'paid' where id = pg_temp.o('n');
set local role authenticated;
select lives_ok($$select public.edit_order(pg_temp.o('n'), 'Asha', '9810000012', 'Street', '', pg_temp.items('n', 3))$$, 'one bag more on an old paid order');
select is(pg_temp.st('n') || ' ' || (public.order_page(pg_temp.t('n')) ->> 'due'), 'confirmed partially_paid 2000.00 0.00 1000.00', 'only what was paid counts as paid');
-- Nothing to pay, then something.
reset role;
update public.order_items set unit_price = 0, line_total = 0 where order_id = pg_temp.o('r');
update public.orders set total = 0 where id = pg_temp.o('r');
set local role authenticated;
select lives_ok($$select public.check_payment(pg_temp.o('r'), true)$$, 'an order without a price is confirmed');
select lives_ok($$select public.edit_order(pg_temp.o('r'), 'Asha', '9810000015', 'Street', '', pg_temp.items('r', 1) || jsonb_build_array(jsonb_build_object('product_id', pg_temp.i('bag'), 'quantity', 1)))$$, 'then gets a bag');
select is(pg_temp.st('r') || ' ' || (public.order_page(pg_temp.t('r')) ->> 'due'), 'confirmed unpaid 0.00 0.00 1000.00', 'which is not paid yet');
update was set n = pg_temp.sales();
update public.orders set status = 'delivered' where id = pg_temp.o('r');
select is(pg_temp.sales(), (select n from was), 'nor a sale after it was delivered');
-- First the refund, then the bag less, then the bag again: the same as the other way round.
set local role anon;
select pg_temp.buy('s', 16, 'whatsapp'); select pg_temp.buy('u', 17);
reset role;
update tok set id = o.id from public.orders o where o.track_token = tok.t and tok.id is null;
update public.orders set status = 'confirmed', paid_at = now(), payment_status = 'paid' where id = pg_temp.o('u');
set local role authenticated;
select public.receive_payment(pg_temp.o('s'), gen_random_uuid(), 2000, 'cash') \g /dev/null
select public.refund_payment(pg_temp.o('s'), gen_random_uuid(), 1000, 'cash', 'one bag less') \g /dev/null
select public.edit_order(pg_temp.o('s'), 'Asha', '9810000016', 'Street', '', pg_temp.items('s', 1)) \g /dev/null
select is(pg_temp.st('s') || ' ' || (public.order_page(pg_temp.t('s')) ->> 'due'), 'confirmed paid 2000.00 1000.00 0', 'settled');
select public.edit_order(pg_temp.o('s'), 'Asha', '9810000016', 'Street', '', pg_temp.items('s', 2)) \g /dev/null
select is((public.order_page(pg_temp.t('s')) ->> 'due')::numeric, 1000::numeric, 'the bag added again is to pay');
-- Cancelling an order marked paid before 0040.
update was set n = pg_temp.sales();
update public.orders set status = 'cancelled' where id = pg_temp.o('u');
select is(pg_temp.sales(), (select n from was), 'an old paid order also keeps its money when it is cancelled');
select public.refund_payment(pg_temp.o('u'), gen_random_uuid(), 500, 'bank', 'cancelled') \g /dev/null
select is(pg_temp.sales(), (select n - 500 from was), 'and a refund lowers it');
-- A rejected payment opens the 48 hours again.
set local role anon;
select public.submit_payment(pg_temp.t('p'), 'PPPP1111', 2000) \g /dev/null
reset role;
update public.orders set created_at = now() - interval '50 hours', updated_at = now() - interval '50 hours' where id = pg_temp.o('p');
set local role authenticated;
select public.reject_payment(pg_temp.claim('p'), 'Incorrect amount') \g /dev/null
reset role;
select is(public.release_unpaid_orders(), 0, 'an order with a new rejection is not closed');
set local role anon;
select is(public.order_page(pg_temp.t('p')) ->> 'expired', 'false', 'the customer sees the reason and the way to pay');
select lives_ok($$select public.submit_payment(pg_temp.t('p'), 'PPPP2222', 2000)$$, 'and can answer');
-- Staff without the right.
set local role authenticated;
select public.receive_payment(pg_temp.o('q'), gen_random_uuid(), 500, 'bank', false) \g /dev/null
update public.payment_settings set staff_confirm = false;
select pg_temp.login('staff') \g /dev/null
update public.orders set status = 'cancelled' where id = pg_temp.o('q');
select throws_ok($$update public.orders set status = 'confirmed' where id = pg_temp.o('q')$$, '22023', 'Check the payment first.', 'cancelling is no way around the check');
select pg_temp.login('owner') \g /dev/null
update public.payment_settings set staff_confirm = true;

-- The files themselves, through the rules of the storage.
set local role anon;
select throws_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, '42501', null, 'only by a plain upload');
select set_config('storage.operation', 'storage.object.sign_upload_url', true) \g /dev/null
select throws_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, '42501', null, 'not with a signed link, which gets around the limits');
select set_config('storage.operation', 'storage.object.upload', true) \g /dev/null
select lives_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, 'a customer sends a picture');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('a')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, '42501', null, 'not for a settled order');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', gen_random_uuid()::text || '/11111111-1111-1111-1111-111111111111.webp')$$, '42501', null, 'not for a guessed one');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/22222222-1111-1111-1111-111111111111.webp')$$, 'a second one');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/33333333-1111-1111-1111-111111111111.webp')$$, '42501', null, 'but not many');
select is((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 0, 'a visitor sees none of them');
set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select throws_ok($$select public.delete_order(pg_temp.o('g'))$$, '22023', null, 'an order with a picture is not deleted, so no picture is left without its order');
set local role anon;
select lives_ok($$select public.submit_payment(pg_temp.t('g'), null, 2000, null, '', pg_temp.t('g')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, 'a picture alone is enough for a claim');
select lives_ok($$select public.submit_payment(pg_temp.t('g'), 'GGGG1111', 800, null, '', pg_temp.t('g')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, 'the same picture with a corrected number');
select lives_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/33333333-1111-1111-1111-111111111111.webp')$$, 'each claim allows one more picture');
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 3, 'the owner sees them');
select public.verify_payment(pg_temp.claim('g'), 800, false) \g /dev/null
set local role anon;
select lives_ok($$insert into storage.objects (bucket_id, name) values ('payment-proofs', pg_temp.t('g')::text || '/44444444-1111-1111-1111-111111111111.webp')$$, 'also after a part was confirmed');
select throws_ok($$select public.submit_payment(pg_temp.t('g'), 'GGGG2222', 1200, null, '', pg_temp.t('g')::text || '/11111111-1111-1111-1111-111111111111.webp')$$, '22023', 'The store already used this picture. Please add the one of your new payment.', 'but a used picture does not pay twice');
set local role authenticated;
select pg_temp.login('other') \g /dev/null
select is((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 0, 'another business does not');
select pg_temp.login('owner') \g /dev/null
update public.payment_settings set staff_confirm = false;
select pg_temp.login('staff') \g /dev/null
select is((select count(*)::int from storage.objects where bucket_id = 'payment-proofs'), 0, 'nor do staff without the right');
reset role;
select is((select count(*)::int from public.account_files(pg_temp.i('owner')) f where f::text like '%payment-proofs%'), 4, 'they go when the account goes');
set local role authenticated;
select pg_temp.login('owner') \g /dev/null

-- Pictures: only for an order that takes a payment, only for the team.
set local role anon;
select is(public.proof_can_upload(pg_temp.t('c')::text || '/11111111-1111-1111-1111-111111111111.jpg'), true, 'an open order takes a picture');
select is(public.proof_can_upload(pg_temp.t('d')::text || '/11111111-1111-1111-1111-111111111111.jpg'), false, 'a paid one does not');
select is(public.proof_can_upload(gen_random_uuid()::text || '/11111111-1111-1111-1111-111111111111.jpg'), false, 'nor a guessed one');
select is(public.proof_can_upload(pg_temp.t('c')::text || '/../x.jpg'), false, 'nor a strange name');
set local role authenticated;
select is(public.proof_can_view(pg_temp.t('c')::text || '/11111111-1111-1111-1111-111111111111.jpg'), true, 'the owner may look');
select pg_temp.login('other') \g /dev/null
select is(public.proof_can_view(pg_temp.t('c')::text || '/11111111-1111-1111-1111-111111111111.jpg'), false, 'another business may not');

-- Removing ways to pay.
select throws_ok($$select public.delete_payment_method((select id from public.payment_methods limit 1))$$, '42501', null, 'not by another business');
select pg_temp.login('owner') \g /dev/null
select lives_ok($$select public.delete_payment_method((select id from public.payment_methods where name = 'Bank'))$$, 'the owner removes one');
select is((select string_agg(name || is_default, ',') from public.payment_methods), 'eSewatrue', 'the other becomes the first choice');
select throws_ok($$select public.delete_payment_method((select id from public.payment_methods))$$, '22023', null, 'the last one stays while customers pay first');
reset role;
select is((select count(*)::int from public.business_activity where action = 'payment_method'), 4, 'and it is all in the activity log');
select * from finish();
rollback;
