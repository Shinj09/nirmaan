-- Walk-in sales, books and analytics (0039): right totals, nothing erased, and no other business's money.
begin;
create extension if not exists pgtap with schema extensions;
select plan(53);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','staff','other','shop','rival','school','pupil','shirt','shirtM','cut','o1','o2','o3','b1','fee','s1','s2','s3','theirs','m1','m2','secret']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.today() returns date language sql stable as $$ select (now() at time zone 'Asia/Kathmandu')::date $$;
grant select on ids to authenticated, anon;
insert into auth.users (id, email) select id, k || '@books.test' from ids where k in ('owner','admin','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Salon', 'books-shop', 'beauty salon'), (pg_temp.i('rival'), pg_temp.i('other'), 'Rival', 'books-rival', 'beauty salon'),
  (pg_temp.i('school'), pg_temp.i('owner'), 'School', 'books-school', 'school');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('shop'), pg_temp.i('admin'), 'admin'), (pg_temp.i('shop'), pg_temp.i('staff'), 'staff');
insert into public.products (id, business_id, name, price) values (pg_temp.i('shirt'), pg_temp.i('shop'), 'Shirt', 800), (pg_temp.i('secret'), pg_temp.i('rival'), 'Secret item', 5);
insert into public.product_variants (id, business_id, product_id, size, colour, stock) values (pg_temp.i('shirtM'), pg_temp.i('shop'), pg_temp.i('shirt'), 'M', '', 3);
insert into public.booking_services (id, business_id, name, minutes, price) values (pg_temp.i('cut'), pg_temp.i('shop'), 'Haircut', 30, 500);
insert into public.orders (id, business_id, customer_name, customer_phone, delivery_address, status, total, payment_method, paid_at, created_at) values
  (pg_temp.i('o1'), pg_temp.i('shop'), 'Sita', '9800000001', 'x', 'confirmed', 1600, 'qr', now(), now()),
  (pg_temp.i('o2'), pg_temp.i('shop'), 'Gita', '9800000002', 'x', 'awaiting_payment', 9999, 'qr', null, now()),
  (pg_temp.i('o3'), pg_temp.i('rival'), 'Secret', '9800000003', 'x', 'delivered', 7777, 'cod', null, now());
insert into public.order_items (order_id, business_id, product_id, name, unit_price, quantity, line_total) values
  (pg_temp.i('o1'), pg_temp.i('shop'), pg_temp.i('shirt'), 'Shirt old name', 800, 2, 1600), (pg_temp.i('o3'), pg_temp.i('rival'), pg_temp.i('secret'), 'Secret item', 7777, 1, 7777);
insert into public.bookings (id, business_id, booking_no, service_name, price, lane, starts_at, ends_at, customer_name, phone, status, source) values
  (pg_temp.i('b1'), pg_temp.i('shop'), 1, 'Haircut', 500, pg_temp.i('shop'), now() - interval '40 days', now() - interval '39 days', 'Sita', '9800000001', 'done', 'team');
insert into public.people (id, business_id, kind, full_name) values (pg_temp.i('pupil'), pg_temp.i('school'), 'student', 'Ram');
insert into public.fee_payments (id, business_id, person_id, receipt_no, amount, method, paid_on) values (pg_temp.i('fee'), pg_temp.i('school'), pg_temp.i('pupil'), 1, 3500, 'esewa', pg_temp.today());

set local role anon;
select throws_ok($$select public.business_analytics(pg_temp.i('shop'), pg_temp.today(), pg_temp.today())$$, '42501', null, 'a visitor sees no analytics');
select throws_ok('select * from public.sales', '42501', null, 'a visitor cannot read sales');
select throws_ok($$select public.record_sale(pg_temp.i('shop'), pg_temp.i('s1'), '[]', 'cash', pg_temp.today())$$, '42501', null, 'a visitor cannot record a sale');
reset role;
set local role authenticated;

-- Staff: record sales, see their own, nothing else.
select pg_temp.login('staff') \g /dev/null
select is(public.record_sale(pg_temp.i('shop'), pg_temp.i('s1'), jsonb_build_array(
  jsonb_build_object('kind', 'service', 'id', pg_temp.i('cut'), 'price', '450', 'quantity', '1'),
  jsonb_build_object('kind', 'product', 'id', pg_temp.i('shirt'), 'variant', pg_temp.i('shirtM'), 'price', '800', 'quantity', '2')), 'cash', pg_temp.today()), 1, 'staff can record a sale');
select is(public.record_sale(pg_temp.i('shop'), pg_temp.i('s1'), '[]', 'cash', pg_temp.today()), 1, 'a second tap gives the same number');
select is((select count(*)::int from public.sales), 1, 'and saves nothing twice');
select is((select total from public.sales), 2050.00, 'the database adds up the lines');
select is((select name from public.sale_items where kind = 'product'), 'Shirt (M)', 'the name comes from the list');
select is((select stock from public.product_variants where id = pg_temp.i('shirtM')), 1, 'counted pieces go down');
select throws_ok($$select public.record_sale(pg_temp.i('shop'), pg_temp.i('s2'), jsonb_build_array(jsonb_build_object('kind', 'product', 'id', pg_temp.i('shirt'), 'variant', pg_temp.i('shirtM'), 'price', '1', 'quantity', '2')), 'cash', pg_temp.today())$$, '22023', null, 'more than the pieces left is refused');
select throws_ok($$select public.record_sale(pg_temp.i('shop'), pg_temp.i('s2'), jsonb_build_array(jsonb_build_object('kind', 'product', 'id', pg_temp.i('secret'), 'price', '1', 'quantity', '1')), 'cash', pg_temp.today())$$, '22023', null, 'another business''s item is refused');
select throws_ok($$select public.record_sale(pg_temp.i('shop'), pg_temp.i('s2'), '[{"kind":"other","name":"x","price":"-5","quantity":"1"}]', 'cash', pg_temp.today())$$, '22023', null, 'a negative price is refused');
select throws_ok($$select public.record_sale(pg_temp.i('shop'), pg_temp.i('s2'), '[{"kind":"other","name":"x","price":"5","quantity":"1"}]', 'cash', pg_temp.today() + 1)$$, '22023', null, 'tomorrow is refused');
select throws_ok($$select public.record_sale(pg_temp.i('rival'), pg_temp.i('s2'), '[{"kind":"other","name":"x","price":"5","quantity":"1"}]', 'cash', pg_temp.today())$$, '42501', null, 'not for another business');
select throws_ok($$select public.void_sale(pg_temp.i('s1'), 'a mistake')$$, '42501', null, 'staff cannot cancel a sale');
select throws_ok($$select public.business_analytics(pg_temp.i('shop'), pg_temp.today(), pg_temp.today())$$, '42501', null, 'staff see no analytics');
select throws_ok($$select public.books_sync(pg_temp.i('shop'))$$, '42501', null, 'nor the books');
select throws_ok($$insert into public.sales (id, business_id, sale_no, sold_on, method, total) values (gen_random_uuid(), pg_temp.i('shop'), 9, pg_temp.today(), 'cash', 5)$$, '42501', null, 'nobody writes a sale directly');

-- The admin records one too; staff do not see it.
select pg_temp.login('admin') \g /dev/null
select is(public.record_sale(pg_temp.i('shop'), pg_temp.i('s2'), '[{"kind":"other","name":"Hair oil","price":"300.50","quantity":"1"}]', 'credit', pg_temp.today()), 2, 'the next number follows');
select is((select count(*)::int from public.sales), 2, 'an admin sees all sales');
select pg_temp.login('staff') \g /dev/null
select is((select count(*)::int from public.sales), 1, 'staff see only their own');
select is((select count(*)::int from public.sale_items), 2, 'and only its lines');

-- The books.
select pg_temp.login('admin') \g /dev/null
select is(public.books_sync(pg_temp.i('shop')), 4, 'order, booking and two sales are written; the unpaid order is not');
select is(public.books_sync(pg_temp.i('shop')), 0, 'a second time there is nothing to write');
create function pg_temp.bal(p text) returns numeric language sql as $$
  select (a ->> 'opening')::numeric + (a ->> 'debit')::numeric - (a ->> 'credit')::numeric
  from jsonb_array_elements(public.book_report(pg_temp.i('shop'), pg_temp.today() - 100, pg_temp.today()) -> 'accounts') a where a ->> 'key' = p $$;
select is(pg_temp.bal('cash'), 2550.00, 'cash: the booking and the cash sale');
select is(pg_temp.bal('bank'), 1600.00, 'bank: the QR order');
select is(pg_temp.bal('receivable'), 300.50, 'sold on credit: the customer owes it');
select is(pg_temp.bal('services'), -950.00, 'services: 500 and 450');
select is(pg_temp.bal('sales'), -3500.50, 'sales: 1600, 1600 and 300.50');
select throws_ok($$update public.book_lines set debit = 1$$, '42501', null, 'entries cannot be changed');
select throws_ok($$delete from public.book_entries$$, '42501', null, 'nor erased');
select is(public.add_book_entry(pg_temp.i('shop'), pg_temp.i('m1'), pg_temp.today(), 'Shop rent', jsonb_build_array(
  jsonb_build_object('account', (select id from public.book_accounts where key = 'rent' and business_id = pg_temp.i('shop')), 'debit', '1000', 'credit', '0'),
  jsonb_build_object('account', (select id from public.book_accounts where key = 'cash' and business_id = pg_temp.i('shop')), 'debit', '0', 'credit', '1000'))), 5, 'an expense by hand');
select throws_ok($$select public.add_book_entry(pg_temp.i('shop'), pg_temp.i('m2'), pg_temp.today(), 'Wrong', '[{"key":"rent","debit":"10","credit":"0"},{"key":"cash","debit":"0","credit":"9"}]')$$, '22023', 'Both sides of the entry must be the same amount.', 'two different sides are refused');
select is(pg_temp.bal('cash'), 1550.00, 'cash went down by the rent');
select is(public.reverse_book_entry(pg_temp.i('m1'), 'paid from bank'), 6, 'an entry by hand can be taken back');
select throws_ok($$select public.reverse_book_entry(pg_temp.i('m1'), 'again please')$$, '22023', null, 'only once');
select throws_ok($$select public.reverse_book_entry((select id from public.book_entries where source = 'order'), 'by hand')$$, '22023', null, 'automatic entries follow their source');
select is(pg_temp.bal('cash'), 2550.00, 'and cash is back');

-- A cancelled sale and a changed order are taken back, not erased.
select lives_ok($$select public.void_sale(pg_temp.i('s1'), 'wrong customer')$$, 'an admin can cancel a sale');
select is((select stock from public.product_variants where id = pg_temp.i('shirtM')), 3, 'the pieces come back');
reset role;
update public.orders set total = 1500 where id = pg_temp.i('o1');
set local role authenticated;
select is(public.books_sync(pg_temp.i('shop')), 3, 'one taken back, one taken back and written again');
select is(pg_temp.bal('bank'), 1500.00, 'the books follow the order');
select is((public.book_report(pg_temp.i('shop'), pg_temp.today() - 100, pg_temp.today()) -> 'checks') - array['by_hand', 'taken_back', 'late', 'cancelled_sales'], '{"entries": 9, "missing": 0, "unbalanced": 0}'::jsonb, 'numbers have no gaps and all entries balance');

-- Closing a period.
select throws_ok($$select public.close_books(pg_temp.i('shop'), pg_temp.today() - 1)$$, '42501', null, 'an admin cannot close a period');
select pg_temp.login('owner') \g /dev/null
select lives_ok($$select public.close_books(pg_temp.i('shop'), pg_temp.today() - 1)$$, 'the owner can');
select throws_ok($$select public.record_sale(pg_temp.i('shop'), pg_temp.i('s3'), '[{"kind":"other","name":"x","price":"5","quantity":"1"}]', 'cash', pg_temp.today() - 1)$$, '22023', null, 'nothing new goes into a closed period');
reset role;
update public.bookings set status = 'no_show' where id = pg_temp.i('b1');
set local role authenticated;
select public.books_sync(pg_temp.i('shop')) \g /dev/null
select is((select entry_date from public.book_entries where source = 'reversal' order by entry_no desc limit 1), pg_temp.today(), 'a late change to a closed day is written today');

-- Analytics: the same money, and only this business's.
select is((public.business_analytics(pg_temp.i('shop'), pg_temp.today(), pg_temp.today()) ->> 'total')::numeric, 1800.50, 'the order and the credit sale');
select is(public.business_analytics(pg_temp.i('shop'), pg_temp.today(), pg_temp.today()) -> 'items' -> 0 ->> 'name', 'Shirt', 'the best seller, under today''s name');
select is(((public.business_analytics(pg_temp.i('school'), pg_temp.today(), pg_temp.today())) -> 'sources' -> 0 ->> 'id'), 'fee', 'a school sees its fees');
select throws_ok($$select public.business_analytics(pg_temp.i('rival'), pg_temp.today(), pg_temp.today())$$, '42501', null, 'not another business');
select is((select count(*)::int from public.book_entries where business_id <> pg_temp.i('shop')), 0, 'nor its books');
reset role;
select lives_ok($$delete from public.businesses where id = pg_temp.i('shop')$$, 'deleting a business takes its books along');
select * from finish();
rollback;
