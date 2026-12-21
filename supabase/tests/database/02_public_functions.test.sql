-- Public functions used by anonymous website visitors:
-- get_public_site, get_public_products and place_order.
-- They must only expose PUBLISHED sites and AVAILABLE products, and the database
-- (not the browser) must decide prices.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a1', 'owner-a@test.invalid'),
  ('b0000000-0000-0000-0000-0000000000b1', 'owner-b@test.invalid');

insert into public.businesses (id, owner_id, name, slug) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000a1', 'Test Shop A', 'test-shop-a'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-0000000000b1', 'Test Shop B', 'test-shop-b');

insert into public.websites (business_id, config, is_published) values
  ('a0000000-0000-0000-0000-00000000000a', '{"brand":{"name":"A"}}', true),
  ('b0000000-0000-0000-0000-00000000000b', '{"brand":{"name":"B draft"}}', false);

insert into public.products (id, business_id, name, price, is_available) values
  ('a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-00000000000a', 'A Momo', 150, true),
  ('a0000000-0000-0000-0000-0000000000f2', 'a0000000-0000-0000-0000-00000000000a', 'A Sold Out', 99, false),
  ('b0000000-0000-0000-0000-0000000000f1', 'b0000000-0000-0000-0000-00000000000b', 'B Chowmein', 200, true);

set local role anon;

-- ---------- Reading ----------
select is(get_public_site('test-shop-a') ->> 'brand', '{"name": "A"}',
  'a published site is visible to visitors');
select is(get_public_site('test-shop-b'), null,
  'a draft site is NOT visible to visitors');
select is(get_public_site('does-not-exist'), null,
  'an unknown slug returns nothing');
select is(jsonb_array_length(get_public_products('test-shop-a')), 1,
  'only available products are listed');
select is(get_public_products('test-shop-a') -> 0 ->> 'name', 'A Momo',
  'the listed product is the available one');
select is(get_public_products('test-shop-b'), '[]'::jsonb,
  'a draft site lists no products');

-- ---------- Ordering ----------
select is(
  place_order('test-shop-a', 'Test Customer', '9800000001', 'Test Street', '',
    '[{"product_id":"a0000000-0000-0000-0000-0000000000f1","quantity":2,"price":1}]'::jsonb) ->> 'total',
  '300.00',
  'the database uses its own price (150 x 2), ignoring a fake price sent by the browser');

select throws_ok(
  $$select place_order('test-shop-b', 'Test Customer', '9800000001', 'Test Street', '',
      '[{"product_id":"b0000000-0000-0000-0000-0000000000f1","quantity":1}]'::jsonb)$$,
  'P0001', 'This store is not accepting orders right now.',
  'a draft store cannot take orders');

select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000001', 'Test Street', '',
      '[{"product_id":"b0000000-0000-0000-0000-0000000000f1","quantity":1}]'::jsonb)$$,
  'P0001', 'One of the items is no longer available.',
  'a product from ANOTHER business cannot be ordered through store A');

select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000001', 'Test Street', '',
      '[{"product_id":"a0000000-0000-0000-0000-0000000000f2","quantity":1}]'::jsonb)$$,
  'P0001', 'One of the items is no longer available.',
  'an unavailable product cannot be ordered');

select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000001', 'Test Street', '',
      '[{"product_id":"a0000000-0000-0000-0000-0000000000f1","quantity":0}]'::jsonb)$$,
  'P0001', 'Invalid quantity.', 'quantity 0 is refused');

select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000001', 'Test Street', '',
      '[{"product_id":"a0000000-0000-0000-0000-0000000000f1","quantity":51}]'::jsonb)$$,
  'P0001', 'Invalid quantity.', 'quantity above 50 is refused');

select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', 'not-a-phone', 'Test Street', '', '[]'::jsonb)$$,
  'P0001', 'Please enter a valid phone number.', 'an invalid phone number is refused');

select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000001', 'Test Street', '', '[]'::jsonb)$$,
  'P0001', 'Your cart is empty.', 'an empty cart is refused');

-- A failed order must leave nothing half-written behind (the whole function is one transaction).
reset role;
select results_eq(
  $$select count(*) from orders where business_id = 'a0000000-0000-0000-0000-00000000000a'$$,
  array[1::bigint], 'only the one successful order exists; failed attempts left no rows');
select results_eq(
  $$select count(*) from orders where business_id = 'b0000000-0000-0000-0000-00000000000b'$$,
  array[0::bigint], 'the draft store has no orders');

-- Spam limit: at most 5 orders per phone number per hour, per store.
set local role anon;
select lives_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000009', 'Test Street', '',
      '[{"product_id":"a0000000-0000-0000-0000-0000000000f1","quantity":1}]'::jsonb)
    from generate_series(1, 5)$$,
  '5 orders from one phone number within an hour are accepted');
select throws_ok(
  $$select place_order('test-shop-a', 'Test Customer', '9800000009', 'Test Street', '',
      '[{"product_id":"a0000000-0000-0000-0000-0000000000f1","quantity":1}]'::jsonb)$$,
  'P0001', 'Too many orders from this phone number. Please call the store.',
  'the 6th order from one phone number within an hour is refused');

-- Visitors cannot call the logged-in-only or server-only functions.
select throws_ok($$select claim_ai_usage('a0000000-0000-0000-0000-00000000000a', 'builder_turn', 10)$$,
  '42501', null, 'anon cannot call claim_ai_usage');
select throws_ok($$select claim_public_chat('x', 10, 10)$$,
  '42501', null, 'anon cannot call the server-only chat limiter');

select * from finish();
rollback;
