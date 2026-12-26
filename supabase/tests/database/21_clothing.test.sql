-- Clothing: sizes and colours, counted pieces, size charts and unpaid orders.
-- All people, businesses and orders below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('9c100000-0000-0000-0000-000000000001', 'cloth-owner@test.invalid', '{"full_name":"Cloth Owner"}'),
  ('9c100000-0000-0000-0000-000000000002', 'cloth-staff@test.invalid', '{"full_name":"Cloth Staff"}'),
  ('9c100000-0000-0000-0000-000000000003', 'cloth-other@test.invalid', '{"full_name":"Other Owner"}');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('9c200000-0000-0000-0000-000000000001', '9c100000-0000-0000-0000-000000000001', 'Test Boutique', 'test-boutique', 'boutique'),
  ('9c200000-0000-0000-0000-000000000002', '9c100000-0000-0000-0000-000000000003', 'Other Boutique', 'other-boutique', 'boutique');
insert into public.memberships (business_id, user_id, role) values
  ('9c200000-0000-0000-0000-000000000001', '9c100000-0000-0000-0000-000000000002', 'staff');
insert into public.websites (business_id, config, is_published) values
  ('9c200000-0000-0000-0000-000000000001', '{}', true), ('9c200000-0000-0000-0000-000000000002', '{}', true);
insert into public.products (id, business_id, name, price) values
  ('9c300000-0000-0000-0000-000000000001', '9c200000-0000-0000-0000-000000000001', 'Kurta', 2000),
  ('9c300000-0000-0000-0000-000000000002', '9c200000-0000-0000-0000-000000000001', 'Scarf', 500),
  ('9c300000-0000-0000-0000-000000000003', '9c200000-0000-0000-0000-000000000002', 'Other Kurta', 900);
insert into public.payment_settings (business_id, cod_on, qr_on, qr_text, payee_name) values
  ('9c200000-0000-0000-0000-000000000001', true, true, 'FAKE-QR-TEXT', 'Fake Payee');

-- Buys n pieces of a Kurta size.
create function public.t_buy(p_phone text, p_size text, p_n int default 1, p_payment text default null)
returns jsonb language sql security definer as $$
  select public.place_order('test-boutique', 'Name', p_phone, 'Street', '', jsonb_build_array(jsonb_build_object(
    'product_id', '9c300000-0000-0000-0000-000000000001', 'quantity', p_n,
    'variant_id', (select id from public.product_variants where product_id = '9c300000-0000-0000-0000-000000000001' and size = p_size))), p_payment); $$;
create function public.t_left(p_size text) returns int language sql security definer as $$
  select stock from public.product_variants where product_id = '9c300000-0000-0000-0000-000000000001' and size = p_size; $$;
create function public.t_id(p_size text) returns uuid language sql security definer as $$
  select id from public.product_variants where product_id = '9c300000-0000-0000-0000-000000000001' and size = p_size; $$;

-- Who may set the sizes.
set local role anon;
select throws_ok($$select * from public.product_variants$$, '42501', null, 'visitors cannot read the real stock');
select throws_ok($$select * from public.size_charts$$, '42501', null, 'or the charts table');
select throws_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[]')$$, '42501', null, 'or save sizes');
select throws_ok($$select public.release_unpaid_orders()$$, '42501', null, 'or cancel unpaid orders');
set local role authenticated;
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000002';
select throws_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"size":"M","stock":5}]')$$, '42501', null, 'staff cannot change the list');
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000003';
select throws_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"size":"M","stock":5}]')$$, '42501', null, 'nor can another shop');
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000001';
select lives_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"size":" M ","colour":"Red","stock":3},{"size":"L","colour":"Red","stock":10}]')$$, 'the owner can');
select throws_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"size":"M","stock":1},{"size":"m","stock":1}]')$$, '23505', null, 'the same size twice is refused');
select throws_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"stock":1}]')$$, '23514', null, 'as is one with no size and no colour');
select throws_ok($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"size":"S","stock":-1}]')$$, '22023', null, 'or less than nothing');
select throws_ok($$update public.product_variants set stock = 99$$, '42501', null, 'the count cannot be written directly');
select is(public.t_left('M'), 3, 'a refused list changes nothing');

-- What visitors see.
set local role anon;
select is(jsonb_path_query_first(public.get_public_products('test-boutique'), '$[*] ? (@.name == "Kurta").options[1].left')::int, 5, 'visitors see at most 5 left');
select is(jsonb_path_query_first(public.get_public_products('test-boutique'), '$[*] ? (@.name == "Kurta").options[0].size') #>> '{}', 'M', 'in the owner''s order, without spaces');
select is(jsonb_path_query_first(public.get_public_products('test-boutique'), '$[*] ? (@.name == "Scarf").options')::text, '[]', 'an item without sizes has none');
select throws_ok($$select public.place_order('test-boutique', 'Name', '9800000001', 'Street', '', '[{"product_id":"9c300000-0000-0000-0000-000000000001","quantity":1}]')$$,
  'P0001', 'Please choose a size or colour for Kurta.', 'a size must be chosen');
select lives_ok($$select public.place_order('test-boutique', 'Name', '9800000001', 'Street', '', '[{"product_id":"9c300000-0000-0000-0000-000000000002","quantity":1}]')$$, 'an item without sizes is ordered as before');
select throws_ok(format($$select public.place_order('test-boutique', 'Name', '9800000001', 'Street', '', '[{"product_id":"9c300000-0000-0000-0000-000000000002","quantity":1,"variant_id":"%s"}]')$$, public.t_id('M')),
  'P0001', null, 'a size of another item is refused');
select throws_ok(format($$select public.place_order('other-boutique', 'Name', '9800000001', 'Street', '', '[{"product_id":"9c300000-0000-0000-0000-000000000003","quantity":1,"variant_id":"%s"}]')$$, public.t_id('M')),
  'P0001', null, 'and so is a size of another shop');

-- Orders take pieces, and the last one is sold once.
select lives_ok($$select public.t_buy('9800000002', 'M', 2)$$, 'two of three are bought');
select is(public.t_left('M'), 1, 'one is left');
select throws_ok($$select public.t_buy('9800000003', 'M', 2)$$, 'P0001', 'Only 1 left of Kurta (M, Red).', 'two more are refused');
select throws_ok(format($$select public.place_order('test-boutique', 'Name', '9800000003', 'Street', '', '[{"product_id":"9c300000-0000-0000-0000-000000000001","quantity":1,"variant_id":"%1$s"},{"product_id":"9c300000-0000-0000-0000-000000000001","quantity":1,"variant_id":"%1$s"}]')$$, public.t_id('M')),
  'P0001', null, 'also when split over two lines');
select is(public.t_left('M'), 1, 'and a refused order takes nothing');
select lives_ok($$select public.t_buy('9800000003', 'M')$$, 'the last one is bought');
select throws_ok($$select public.t_buy('9800000004', 'M')$$, 'P0001', 'Kurta (M, Red) is sold out. Please remove it from your cart.', 'then it is sold out');
reset role;
select is((select name from public.order_items i join public.orders o on o.id = i.order_id where o.customer_phone = '9800000003'), 'Kurta (M, Red)', 'the order names the size and colour');

-- Cancelling puts them back, once.
set local role authenticated;
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000002';
update public.orders set status = 'cancelled' where customer_phone = '9800000002';
select is(public.t_left('M'), 2, 'cancelling puts the pieces back');
update public.orders set status = 'cancelled' where customer_phone = '9800000002';
select is(public.t_left('M'), 2, 'only once');
select is(public.change_stock(public.t_id('M'), -1), 1, 'staff can tap "sold in the shop"');
select throws_ok($$update public.orders set status = 'confirmed' where customer_phone = '9800000002'$$, '22023', null, 'a cancelled order cannot come back without enough pieces');
select throws_ok($$select public.change_stock(public.t_id('M'), -2)$$, '22023', null, 'the count never goes below zero');
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000003';
select throws_ok($$select public.change_stock(public.t_id('M'), 1)$$, '42501', null, 'another shop cannot change it');
select is((select count(*)::int from public.product_variants), 0, 'or see it');

-- The owner saves an old form: only the difference counts.
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000001';
select lives_ok(format($$select public.save_variants('9c300000-0000-0000-0000-000000000001', '[{"id":"%s","size":"M","colour":"Red","stock":8,"was":3},{"id":"%s","size":"L","colour":"Blue","stock":10,"was":10}]')$$, public.t_id('M'), public.t_id('L')), 'saving over newer sales works');
select is(public.t_left('M'), 6, '5 pieces were added to the 1 that was left, not to the 3 on the old form');

-- An unpaid QR order keeps its pieces for 2 hours.
set local role anon;
create temp table tok as select (public.t_buy('9800000005', 'L', 4, 'qr') ->> 'token')::uuid t;
select is(public.t_left('L'), 6, 'an unpaid order keeps pieces');
select isnt(public.order_page((select t from tok)) ->> 'hold_until', null, 'the customer sees until when');
reset role;
select is(public.release_unpaid_orders(), 0, 'nothing is cancelled early');
update public.orders set updated_at = now() - interval '3 hours', status = 'payment_check', payment_ref = 'FAKE1234' where customer_phone = '9800000005';
select is(public.release_unpaid_orders(), 0, 'or once the customer says it is paid');
update public.orders set status = 'awaiting_payment', payment_ref = null where customer_phone = '9800000005';
select is(public.release_unpaid_orders(), 1, 'after 2 hours it is');
select is(public.t_left('L'), 10, 'and the pieces are back');

-- Size charts.
set local role authenticated;
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000002';
select throws_ok($$insert into public.size_charts (business_id, name, rows) values ('9c200000-0000-0000-0000-000000000001', 'Women', '[{"size":"M","chest":38}]')$$, '42501', null, 'staff cannot add a chart');
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000003';
insert into public.size_charts (business_id, name, rows) values ('9c200000-0000-0000-0000-000000000002', 'Theirs', '[{"size":"M","chest":38}]');
set local request.jwt.claim.sub = '9c100000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.size_charts), 0, 'charts of another shop are not visible');
select throws_ok($$insert into public.size_charts (business_id, name, rows) values ('9c200000-0000-0000-0000-000000000001', 'Bad', '[{"size":"M"}]')$$, '23514', null, 'a row needs a measurement');
select throws_ok($$insert into public.size_charts (business_id, name, rows) values ('9c200000-0000-0000-0000-000000000001', 'Bad', '[{"size":"M","chest":38,"html":"x"}]')$$, '23514', null, 'and nothing unknown');
insert into public.size_charts (business_id, name, rows) values ('9c200000-0000-0000-0000-000000000001', 'Women', '[{"size":"M","chest":38}]');
update public.products set size_chart_id = (select id from public.size_charts) where id = '9c300000-0000-0000-0000-000000000001';
select is(jsonb_path_query_first(public.get_public_products('test-boutique'), '$[*] ? (@.name == "Kurta").size_chart[0].chest')::int, 38, 'visitors get the chart with the item');
reset role;
select throws_ok($$update public.products set size_chart_id = (select id from public.size_charts where name = 'Theirs') where id = '9c300000-0000-0000-0000-000000000001'$$, '23503', null, 'an item cannot use another shop''s chart');
delete from public.size_charts where name = 'Women';
select is((select size_chart_id from public.products where id = '9c300000-0000-0000-0000-000000000001'), null, 'deleting a chart keeps the item');

-- Sold out by count; deleting a size keeps old orders.
update public.product_variants set stock = 0 where product_id = '9c300000-0000-0000-0000-000000000001';
select is(jsonb_path_query_first(public.get_public_products('test-boutique'), '$[*] ? (@.name == "Kurta").in_stock')::text, 'false', 'no pieces left shows as sold out');
delete from public.product_variants where product_id = '9c300000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.order_items where name like 'Kurta (%'), 3, 'old orders keep their lines');

select * from finish();
rollback;
