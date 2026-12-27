-- Editing and deleting orders: who may do it, what is protected, and the count of pieces.
-- All people, businesses and orders below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('9d100000-0000-0000-0000-000000000001', 'mo-owner@test.invalid', '{"full_name":"Owner"}'),
  ('9d100000-0000-0000-0000-000000000002', 'mo-staff@test.invalid', '{"full_name":"Staff"}'),
  ('9d100000-0000-0000-0000-000000000003', 'mo-other@test.invalid', '{"full_name":"Other Owner"}'),
  ('9d100000-0000-0000-0000-000000000004', 'mo-admin@test.invalid', '{"full_name":"Admin"}');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('9d200000-0000-0000-0000-000000000001', '9d100000-0000-0000-0000-000000000001', 'Order Shop', 'mo-shop', 'boutique'),
  ('9d200000-0000-0000-0000-000000000002', '9d100000-0000-0000-0000-000000000003', 'Other Shop', 'mo-other', 'boutique');
insert into public.memberships (business_id, user_id, role) values
  ('9d200000-0000-0000-0000-000000000001', '9d100000-0000-0000-0000-000000000002', 'staff'),
  ('9d200000-0000-0000-0000-000000000001', '9d100000-0000-0000-0000-000000000004', 'admin');
insert into public.products (id, business_id, name, price) values
  ('9d300000-0000-0000-0000-000000000001', '9d200000-0000-0000-0000-000000000001', 'Kurta', 2000),
  ('9d300000-0000-0000-0000-000000000002', '9d200000-0000-0000-0000-000000000001', 'Scarf', 500),
  ('9d300000-0000-0000-0000-000000000003', '9d200000-0000-0000-0000-000000000002', 'Foreign', 900);
insert into public.product_variants (id, business_id, product_id, size, colour, stock) values
  ('9d400000-0000-0000-0000-000000000001', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000001', 'M', 'Red', 3),
  ('9d400000-0000-0000-0000-000000000002', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000001', 'L', 'Red', 5);
-- Order 1: cash, 2 x Kurta M sold at 1800 (an old price) and 1 scarf. Its 2 pieces are already taken from the 3 above.
insert into public.orders (id, business_id, customer_name, customer_phone, delivery_address, payment_method, status, total, paid_at) values
  ('9d500000-0000-0000-0000-000000000001', '9d200000-0000-0000-0000-000000000001', 'Asha', '9800000001', 'Patan', 'cod', 'new', 4100, null),
  ('9d500000-0000-0000-0000-000000000002', '9d200000-0000-0000-0000-000000000001', 'Paid', '9800000002', 'Patan', 'qr', 'confirmed', 500, now()),
  ('9d500000-0000-0000-0000-000000000003', '9d200000-0000-0000-0000-000000000001', 'Checking', '9800000003', 'Patan', 'qr', 'payment_check', 500, null),
  ('9d500000-0000-0000-0000-000000000004', '9d200000-0000-0000-0000-000000000001', 'Done', '9800000004', 'Patan', 'cod', 'delivered', 500, null),
  ('9d500000-0000-0000-0000-000000000005', '9d200000-0000-0000-0000-000000000001', 'Waiting', '9800000005', 'Patan', 'qr', 'awaiting_payment', 500, null);
insert into public.order_items (id, order_id, business_id, product_id, variant_id, name, unit_price, quantity, line_total) values
  ('9d600000-0000-0000-0000-000000000001', '9d500000-0000-0000-0000-000000000001', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000001', '9d400000-0000-0000-0000-000000000001', 'Kurta (M, Red)', 1800, 2, 3600),
  ('9d600000-0000-0000-0000-000000000002', '9d500000-0000-0000-0000-000000000001', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000002', null, 'Scarf', 500, 1, 500),
  ('9d600000-0000-0000-0000-000000000003', '9d500000-0000-0000-0000-000000000002', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000002', null, 'Scarf', 500, 1, 500),
  ('9d600000-0000-0000-0000-000000000004', '9d500000-0000-0000-0000-000000000003', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000002', null, 'Scarf', 500, 1, 500),
  ('9d600000-0000-0000-0000-000000000005', '9d500000-0000-0000-0000-000000000005', '9d200000-0000-0000-0000-000000000001', '9d300000-0000-0000-0000-000000000002', null, 'Scarf', 500, 1, 500);

create function public.t_edit(p_n int, p_items jsonb default null, p_name text default 'Asha', p_phone text default '9800000001')
returns numeric language sql as $$ select public.edit_order(('9d500000-0000-0000-0000-00000000000' || p_n)::uuid, p_name, p_phone, 'Patan', '', p_items); $$;
create function public.t_delete(p_n int) returns void language sql as $$ select public.delete_order(('9d500000-0000-0000-0000-00000000000' || p_n)::uuid); $$;
create function public.t_stock(p_size text) returns int language sql security definer as $$
  select stock from public.product_variants where product_id = '9d300000-0000-0000-0000-000000000001' and size = p_size; $$;

-- Who may.
set local role anon;
select throws_ok($$select public.t_edit(1)$$, '42501', null, 'visitors cannot edit');
select throws_ok($$select public.t_delete(1)$$, '42501', null, 'or delete');
set local role authenticated;
set local request.jwt.claim.sub = '9d100000-0000-0000-0000-000000000003';
select throws_ok($$select public.t_edit(1)$$, '42501', null, 'another shop cannot edit');
select throws_ok($$select public.t_delete(1)$$, '42501', null, 'or delete');
set local request.jwt.claim.sub = '9d100000-0000-0000-0000-000000000002';
select throws_ok($$select public.t_edit(1)$$, '42501', null, 'staff cannot edit');
select throws_ok($$select public.t_delete(1)$$, '42501', null, 'or delete');
select throws_ok($$delete from public.orders$$, '42501', null, 'nobody deletes directly');
select throws_ok($$update public.orders set total = 1$$, '42501', null, 'or writes a total directly');

-- Details only.
set local request.jwt.claim.sub = '9d100000-0000-0000-0000-000000000004';
select is(public.t_edit(1, null, ' Asha Rai ', '9811111111'), 4100::numeric, 'an admin corrects the details and the total stays');
select results_eq($$select customer_name, customer_phone from public.orders where id = '9d500000-0000-0000-0000-000000000001'$$,
  $$values ('Asha Rai'::text, '9811111111'::text)$$, 'and they are saved');
select throws_ok($$select public.t_edit(1, null, 'Asha', 'call me')$$, '22023', null, 'a phone number must look like one');
select is(public.t_edit(2, null, 'Paid Person', '9800000002'), 500::numeric, 'a paid order''s details can be corrected');

-- Items, prices and pieces.
set local request.jwt.claim.sub = '9d100000-0000-0000-0000-000000000001';
select is(public.t_edit(1, '[{"id":"9d600000-0000-0000-0000-000000000001","quantity":1},{"product_id":"9d300000-0000-0000-0000-000000000001","variant_id":"9d400000-0000-0000-0000-000000000002","quantity":2}]'),
  5800::numeric, 'a line that stays keeps its sold price, an added one has today''s');
select is(public.t_stock('M'), 4, 'one M went back');
select is(public.t_stock('L'), 3, 'and two L were taken');
select is((select count(*)::int from public.order_items where order_id = '9d500000-0000-0000-0000-000000000001'), 2, 'the scarf left out is gone');
select throws_ok($$select public.t_edit(1, '[{"id":"9d600000-0000-0000-0000-000000000001","quantity":6}]')$$, '22023', 'Only 5 left of Kurta (M, Red).', 'more pieces than there are is refused');
select is(public.t_stock('M') || ' ' || public.t_stock('L'), '4 3', 'and changes no count');
select is((select total from public.orders where id = '9d500000-0000-0000-0000-000000000001'), 5800::numeric, 'nor the total');
select throws_ok($$select public.t_edit(1, '[]')$$, '22023', null, 'an order cannot be left empty');
select throws_ok($$select public.t_edit(1, '[{"id":"9d600000-0000-0000-0000-000000000003","quantity":1}]')$$, '22023', null, 'a line of another order is refused');
select throws_ok($$select public.t_edit(1, '[{"id":"9d600000-0000-0000-0000-000000000001","quantity":1},{"id":"9d600000-0000-0000-0000-000000000001","quantity":1}]')$$, '22023', null, 'and the same line twice');
select throws_ok($$select public.t_edit(1, '[{"product_id":"9d300000-0000-0000-0000-000000000003","quantity":1}]')$$, '22023', null, 'and another shop''s item');
select throws_ok($$select public.t_edit(1, '[{"product_id":"9d300000-0000-0000-0000-000000000001","quantity":1}]')$$, '22023', null, 'a size must be chosen');
select throws_ok($$select public.t_edit(2, '[{"id":"9d600000-0000-0000-0000-000000000003","quantity":2}]')$$, '22023', null, 'a paid order keeps its items');
select throws_ok($$select public.t_edit(3, '[{"id":"9d600000-0000-0000-0000-000000000004","quantity":2}]')$$, '22023', null, 'and so does one whose payment is being checked');
select is(public.t_edit(5, '[{"id":"9d600000-0000-0000-0000-000000000005","quantity":3}]'), 1500::numeric, 'an unpaid QR order can still change');

-- Deleting.
select throws_ok($$select public.t_delete(2)$$, '22023', null, 'a paid order stays');
select throws_ok($$select public.t_delete(3)$$, '22023', null, 'so does one with a payment to check');
select throws_ok($$select public.t_delete(4)$$, '22023', null, 'and a delivered one');
select lives_ok($$select public.t_delete(1)$$, 'a fake order is deleted');
select is(public.t_stock('M') || ' ' || public.t_stock('L'), '5 5', 'and all its pieces go back');
select is((select count(*)::int from public.order_items where order_id = '9d500000-0000-0000-0000-000000000001'), 0, 'with its lines');
update public.orders set status = 'cancelled' where id = '9d500000-0000-0000-0000-000000000004';
select throws_ok($$select public.t_edit(4)$$, '22023', null, 'a cancelled order is not edited');
select lives_ok($$select public.t_delete(4)$$, 'a delivered order can go once it is cancelled');

select * from finish();
rollback;
