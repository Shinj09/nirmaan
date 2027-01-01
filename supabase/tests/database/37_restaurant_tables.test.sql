-- Tables and credit (0044): only the restaurant's team, prices from the menu, one sale per bill, debts paid back once.
begin;
create extension if not exists pgtap with schema extensions;
select plan(51);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','staff','other','cafe','rival','shop','momo','tea','gone','big','secret','l1','l2','l3','l4','l5','l6','pay1','pay2','pay3','manual','walk']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.line(p_line text, p_item text, p_n int) returns jsonb language sql stable as $$
  select jsonb_build_array(jsonb_build_object('line', pg_temp.i(p_line), 'id', pg_temp.i(p_item), 'quantity', p_n::text, 'price', '1')) $$;
create temp table bill (k text primary key, id uuid);
grant select on ids to authenticated, anon;
grant select, insert on bill to authenticated;
insert into auth.users (id, email) select id, k || '@tables.test' from ids where k in ('owner','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('cafe'), pg_temp.i('owner'), 'Cafe', 'tables-cafe', 'restaurant'), (pg_temp.i('rival'), pg_temp.i('other'), 'Rival', 'tables-rival', 'restaurant'),
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Shop', 'tables-shop', 'retail shop');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('cafe'), pg_temp.i('staff'), 'staff');
insert into public.products (id, business_id, name, price, in_stock) values (pg_temp.i('momo'), pg_temp.i('cafe'), 'Momo', 150, true),
  (pg_temp.i('tea'), pg_temp.i('cafe'), 'Tea', 30, true), (pg_temp.i('gone'), pg_temp.i('cafe'), 'Sold out soup', 90, false), (pg_temp.i('secret'), pg_temp.i('rival'), 'Secret', 5, true);

set local role anon;
select throws_ok('select * from public.table_bills', '42501', null, 'a visitor sees no tables');
select throws_ok($$select public.set_tables(pg_temp.i('cafe'), 5)$$, '42501', null, 'a visitor sets no tables');
select throws_ok($$select * from public.credit_list(pg_temp.i('cafe'))$$, '42501', null, 'a visitor does not see who owes');
reset role;
set local role authenticated;

select pg_temp.login('staff') \g /dev/null
select throws_ok($$select public.set_tables(pg_temp.i('cafe'), 5)$$, '42501', null, 'staff do not set the number of tables');
select throws_ok($$select public.add_to_table(pg_temp.i('cafe'), 1, pg_temp.line('l1', 'momo', 2))$$, '22023', 'This table does not exist.', 'no order before there are tables');
select pg_temp.login('owner') \g /dev/null
select throws_ok($$select public.set_tables(pg_temp.i('cafe'), 0)$$, '22023', null, 'zero tables are refused');
select throws_ok($$select public.set_tables(pg_temp.i('shop'), 5)$$, '42501', null, 'a shop has no tables');
select lives_ok($$select public.set_tables(pg_temp.i('cafe'), 5)$$, 'the owner sets the tables');
select pg_temp.login('other') \g /dev/null
select is((select count(*) from public.table_setup), 0::bigint, 'another restaurant does not see them');
select throws_ok($$select public.add_to_table(pg_temp.i('cafe'), 1, pg_temp.line('l1', 'momo', 2))$$, '42501', null, 'and cannot order there');

select pg_temp.login('staff') \g /dev/null
select lives_ok($$select public.add_to_table(pg_temp.i('cafe'), 3, pg_temp.line('l1', 'momo', 2))$$, 'staff add to a table');
select lives_ok($$select public.add_to_table(pg_temp.i('cafe'), 3, pg_temp.line('l1', 'momo', 2))$$, 'the same call again is fine');
select is((select sum(quantity) from public.table_items), 2::bigint, 'and adds nothing twice');
select is((select unit_price from public.table_items), 150.00, 'the price is the one of the menu, not the one that was sent');
select throws_ok($$select public.add_to_table(pg_temp.i('cafe'), 6, pg_temp.line('l2', 'tea', 1))$$, '22023', 'This table does not exist.', 'there is no table 6');
select throws_ok($$select public.add_to_table(pg_temp.i('cafe'), 3, pg_temp.line('l2', 'secret', 1))$$, '22023', null, 'the food of another restaurant is refused');
select throws_ok($$select public.add_to_table(pg_temp.i('cafe'), 3, pg_temp.line('l2', 'gone', 1))$$, '22023', 'Sold out soup is sold out.', 'sold out food is refused');
select throws_ok($$select public.add_to_table(pg_temp.i('cafe'), 3, pg_temp.line('l2', 'tea', 0))$$, '22023', null, 'zero of something is refused');
select throws_ok($$insert into public.table_items (id, bill_id, business_id, name, unit_price, quantity) select gen_random_uuid(), id, business_id, 'x', 1, 1 from public.table_bills$$, '42501', null, 'nobody writes a bill directly');
select throws_ok($$delete from public.table_bills$$, '42501', null, 'or deletes one');
select lives_ok($$select public.add_to_table(pg_temp.i('cafe'), 3, pg_temp.line('l2', 'momo', 1) || pg_temp.line('l3', 'tea', 2))$$, 'a second round');
insert into bill select 'three', id from public.table_bills where table_no = 3;

select pg_temp.login('owner') \g /dev/null
select throws_ok($$select public.set_tables(pg_temp.i('cafe'), 2)$$, '22023', 'Table 3 still has an open bill. Close it first.', 'an open table cannot disappear');
select throws_ok($$select public.set_module(pg_temp.i('cafe'), 'commerce.tables', false)$$, '22023', null, 'tables with open bills cannot be switched off');
select lives_ok($$select public.change_table_item(pg_temp.i('l1'), 1)$$, 'the owner takes one momo off');
reset role;
select is((select details ->> 'count' from public.business_activity where business_id = pg_temp.i('cafe') and action = 'table_item_removed'), '1', 'which is written in the activity log');
set local role authenticated;
select pg_temp.login('other') \g /dev/null
select throws_ok($$select public.change_table_item(pg_temp.i('l1'), 0)$$, '42501', null, 'another restaurant cannot change the bill');
select throws_ok($$select public.settle_table(pg_temp.i('rival'), (select id from bill), 'cash', 360)$$, '22023', null, 'or close it');

select pg_temp.login('staff') \g /dev/null
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill where k = 'three'), 'cash', 390)$$, '22023', 'The bill has just changed. Look at it once more.', 'a total that is no longer right is refused');
select throws_ok($$select public.settle_table(pg_temp.i('cafe'), (select id from bill where k = 'three'), 'credit', 360, ' ')$$, '22023', 'Write the name of who pays later.', 'credit needs a name');
select is(public.settle_table(pg_temp.i('cafe'), (select id from bill where k = 'three'), 'credit', 360, ' Hari ', '9800000001'), 1, 'staff close the table on credit');
select is(public.settle_table(pg_temp.i('cafe'), (select id from bill where k = 'three'), 'credit', 360, 'Hari'), 1, 'a second tap gives the same sale');
select is((select count(*) from public.table_bills), 0::bigint, 'the table is free');
select results_eq($$select name, quantity, line_total from public.sale_items order by name$$, $$values ('Momo', 2, 300.00), ('Tea', 2, 60.00)$$, 'two rounds of momo are one line');
select is((select total || customer_name || note from public.sales), '360.00HariTable 3', 'the sale has the total, the name and the table');
select throws_ok($$select * from public.credit_list(pg_temp.i('cafe'))$$, '42501', null, 'staff do not see who owes');
select throws_ok($$select public.collect_credit(pg_temp.i('cafe'), pg_temp.i('pay1'), array[(select id from bill)], 10, 'cash')$$, '42501', null, 'or write debts off');
select lives_ok($$select public.add_to_table(pg_temp.i('cafe'), 1, pg_temp.line('l4', 'tea', 1))$$, 'another table');
select is(public.settle_table(pg_temp.i('cafe'), (select id from public.table_bills), 'cash', 30), 2, 'is paid in cash');
-- The app before this version still sends six values.
select is(public.record_sale(p_business => pg_temp.i('cafe'), p_id => pg_temp.i('walk'), p_items => '[{"kind":"other","name":"Cake","price":"40","quantity":"1"}]', p_method => 'credit', p_day => public.nepal_today(), p_note => 'Gita'), 3, 'a counter sale works as before');

select pg_temp.login('owner') \g /dev/null
select results_eq($$select customer, note, still_owed from public.credit_list(pg_temp.i('cafe'))$$, $$values ('Hari', 'Table 3', 360.00), ('', 'Gita', 40.00)$$, 'the owner sees who owes what');
select throws_ok($$select public.collect_credit(pg_temp.i('cafe'), pg_temp.i('pay1'), array[(select id from bill)], 361, 'cash')$$, '22023', 'That is more than this person still owes.', 'nobody pays back more than they owe');
select lives_ok($$select public.collect_credit(pg_temp.i('cafe'), pg_temp.i('pay1'), array[(select id from bill)], 100, 'cash')$$, 'a part is paid back');
select lives_ok($$select public.collect_credit(pg_temp.i('cafe'), pg_temp.i('pay1'), array[(select id from bill)], 100, 'cash')$$, 'a second tap');
select is((select still_owed from public.credit_list(pg_temp.i('cafe')) where customer = 'Hari'), 260.00, 'counts once');
select throws_ok($$select public.void_sale((select id from bill), 'mistake')$$, '22023', null, 'a partly paid sale cannot be cancelled');
select lives_ok($$select public.reverse_book_entry(pg_temp.i('pay1'), 'wrong person')$$, 'the payment is taken back in the journal');
select is((select still_owed from public.credit_list(pg_temp.i('cafe')) where customer = 'Hari'), 360.00, 'and the debt is open again');
select lives_ok($$select public.collect_credit(pg_temp.i('cafe'), pg_temp.i('pay2'), array[(select id from bill)], 360, 'bank')$$, 'all of it is paid');
select public.books_sync(pg_temp.i('cafe')) \g /dev/null
select is((select sum(l.debit - l.credit) from public.book_lines l join public.book_accounts a on a.id = l.account_id where a.business_id = pg_temp.i('cafe') and a.key = 'receivable'), 40.00, 'the books say what the list says: only Gita owes');
select is((public.business_analytics(pg_temp.i('cafe'), public.nepal_today(), public.nepal_today()) ->> 'total')::numeric, 430.00, 'paying back a debt is not counted as a second sale');
select pg_temp.login('other') \g /dev/null
select throws_ok($$select public.collect_credit(pg_temp.i('rival'), pg_temp.i('pay3'), array[pg_temp.i('walk')], 40, 'cash')$$, '22023', null, 'a debt of another business cannot be touched');
select * from finish();
rollback;
