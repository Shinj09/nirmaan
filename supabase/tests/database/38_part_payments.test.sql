-- Part payments (0045): one sale, money now and the rest on credit, and the same numbers everywhere.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','staff','other','cafe','rival','momo','cut','l1','s1','s2','s3','s4','pay1']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.sell(p_sale text, p_paid numeric, p_how text, p_name text default 'Hari', p_method text default 'credit') returns int language sql as $$
  select public.record_sale(pg_temp.i('cafe'), pg_temp.i(p_sale), '[{"kind":"other","name":"Cake","price":"100","quantity":"2"}]', p_method, public.nepal_today(), '', p_name, '', p_paid, p_how) $$;
create function pg_temp.numbers() returns jsonb language sql as $$ select public.business_analytics(pg_temp.i('cafe'), public.nepal_today(), public.nepal_today()) $$;
create function pg_temp.method(p text) returns numeric language sql as $$ select (m ->> 'amount')::numeric from jsonb_array_elements(pg_temp.numbers() -> 'methods') m where m ->> 'id' = p $$;
create function pg_temp.balance(p text) returns numeric language sql as $$
  select coalesce(sum(l.debit - l.credit), 0) from public.book_lines l join public.book_accounts a on a.id = l.account_id where a.business_id = pg_temp.i('cafe') and a.key = p $$;
create temp table bill (id uuid);
grant select on ids to authenticated, anon;
grant select, insert on bill to authenticated;
insert into auth.users (id, email) select id, k || '@part.test' from ids where k in ('owner','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('cafe'), pg_temp.i('owner'), 'Cafe', 'part-cafe', 'restaurant'), (pg_temp.i('rival'), pg_temp.i('other'), 'Rival', 'part-rival', 'restaurant');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('cafe'), pg_temp.i('staff'), 'staff');
insert into public.products (id, business_id, name, price) values (pg_temp.i('momo'), pg_temp.i('cafe'), 'Momo', 110);
insert into public.booking_services (id, business_id, name, minutes, price) values (pg_temp.i('cut'), pg_temp.i('cafe'), 'Singer', 30, 50);

set local role anon;
select throws_ok($$select * from public.counter_payments(pg_temp.i('cafe'))$$, '42501', null, 'a visitor sees no payments');
reset role;
set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select public.set_tables(pg_temp.i('cafe'), 3) \g /dev/null

select pg_temp.login('staff') \g /dev/null
select public.add_to_table(pg_temp.i('cafe'), 2, jsonb_build_array(jsonb_build_object('line', pg_temp.i('l1'), 'id', pg_temp.i('momo'), 'quantity', '3'))) \g /dev/null
insert into bill select id from public.table_bills;
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', 330, 'cash')$$, '22023', null, 'all of it is not a part');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', -5, 'cash')$$, '22023', null, 'a negative part is refused');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', 10.005, 'cash')$$, '22023', null, 'and a part of a paisa');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', 'NaN', 'cash')$$, '22023', null, 'and no number at all');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', 100, 'credit')$$, '22023', 'Choose how the first part was paid.', 'the part came in as cash or by bank');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, '', '', 100, 'cash')$$, '22023', null, 'the rest needs a name');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill), 'cash', 330, 'Hari', '', 100, 'cash')$$, '22023', null, 'a paid bill has no part');
select is((select count(*) from public.table_bills), 1::bigint, 'after all that the bill is still open');
select is(public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', 100, 'cash'), 1, 'staff take 100 now and leave 230 open');
select is(public.settle_table(pg_temp.i('cafe'), (select id from bill), 'credit', 330, 'Hari', '', 100, 'cash'), 1, 'a second tap gives the same sale');
select results_eq($$select total, paid_now, paid_method from public.sales$$, $$values (330.00, 100.00, 'cash')$$, 'one sale with both pieces');
select throws_ok($$select * from public.counter_payments(pg_temp.i('cafe'))$$, '42501', null, 'staff do not see the whole income');
select throws_ok($$select pg_temp.sell('s1', 50, 'bank', '')$$, '22023', null, 'the counter needs a name too');
select is(pg_temp.sell('s1', 50, 'bank', 'Gita'), 2, 'a counter sale with a part by QR');
select is(pg_temp.sell('s2', 0, '', '', 'cash'), 3, 'a sale that is paid whole works as before');

select pg_temp.login('owner') \g /dev/null
select results_eq($$select customer, total, still_owed from public.credit_list(pg_temp.i('cafe'))$$, $$values ('Hari', 330.00, 230.00), ('Gita', 200.00, 150.00)$$, 'only the rest is owed');
select is((pg_temp.numbers() ->> 'total')::numeric, 730.00, 'analytics: the whole food is sold once');
select is((pg_temp.numbers() ->> 'count')::int, 3, 'in three sales, not five');
select is(pg_temp.method('cash'), 300.00, 'cash is what came in as cash');
select is(pg_temp.method('bank'), 50.00, 'bank is what came by QR');
select is(pg_temp.method('credit'), 380.00, 'credit is only the rest');
select is((select (x ->> 'quantity')::int from jsonb_array_elements(pg_temp.numbers() -> 'items') x where x ->> 'name' = 'Momo'), 3, 'three momos, not six');
select is(jsonb_array_length(pg_temp.numbers() -> 'sources'), 1, 'both pieces are walk-in sales');
select public.books_sync(pg_temp.i('cafe')) \g /dev/null
select is(public.books_sync(pg_temp.i('cafe')), 0, 'the books have nothing more to write the second time');
select results_eq($$select pg_temp.balance('cash'), pg_temp.balance('bank'), pg_temp.balance('receivable'), pg_temp.balance('sales')$$, $$values (300.00, 50.00, 380.00, -730.00)$$, 'the books say the same');

select lives_ok($$select public.collect_credit(pg_temp.i('cafe'), pg_temp.i('pay1'), array[(select id from bill)], 30, 'bank')$$, 'Hari pays 30 back');
select is((pg_temp.numbers() ->> 'repaid')::numeric, 30.00, 'analytics shows it as paid back');
select is((pg_temp.numbers() ->> 'total')::numeric, 730.00, 'not as a new sale');
select results_eq($$select kind, method, amount, customer, still_owed from public.counter_payments(pg_temp.i('cafe')) order by kind, amount$$,
  $$values ('back', 'bank', 30.00, 'Hari', 200.00), ('full', 'cash', 200.00, '', 0.00), ('part', 'bank', 50.00, 'Gita', 150.00), ('part', 'cash', 100.00, 'Hari', 200.00)$$, 'the payments list has every piece of money');
select throws_ok($$select public.void_sale((select id from bill), 'mistake')$$, '22023', null, 'a sale with money paid back later cannot be cancelled');
select lives_ok($$select public.void_sale(pg_temp.i('s1'), 'mistake')$$, 'one with only its first part can');
select public.books_sync(pg_temp.i('cafe')) \g /dev/null
select results_eq($$select pg_temp.balance('cash'), pg_temp.balance('bank'), pg_temp.balance('receivable')$$, $$values (300.00, 30.00, 200.00)$$, 'and both its pieces leave the books');
select is((select count(*) from public.counter_payments(pg_temp.i('cafe')) where customer = 'Gita'), 0::bigint, 'and the payments');

-- A service in a part paid sale is split too, to the paisa.
select is(public.record_sale(pg_temp.i('cafe'), pg_temp.i('s3'), jsonb_build_array(jsonb_build_object('kind', 'service', 'id', pg_temp.i('cut'), 'price', '50', 'quantity', '1'), '{"kind":"other","name":"Tea","price":"49.99","quantity":"1"}'::jsonb), 'credit', public.nepal_today(), '', 'Sita', '', 33.33, 'cash'), 4, 'a service and a tea, 33.33 now');
select public.books_sync(pg_temp.i('cafe')) \g /dev/null
select results_eq($$select pg_temp.balance('services'), pg_temp.balance('sales')$$, $$values (-50.00, -579.99)$$, 'the two pieces add up to the service and the tea');
select pg_temp.login('other') \g /dev/null
select throws_ok($$select * from public.counter_payments(pg_temp.i('cafe'))$$, '42501', null, 'another business sees none of it');
select * from finish();
rollback;
