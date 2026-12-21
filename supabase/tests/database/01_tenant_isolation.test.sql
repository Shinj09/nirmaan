-- Tenant isolation: a member of Business A must never see or change Business B's data,
-- and staff must not do what only owners/admins may do.
-- Run with:  npm run test:db   (needs local Supabase: npx supabase start)
-- Everything runs inside one transaction and is rolled back, so no data is kept.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

-- ---------- Fixtures (created as the database owner, before any role switch) ----------
insert into auth.users (id, email) values
  ('a0000000-0000-0000-0000-0000000000a1', 'owner-a@test.invalid'),
  ('a0000000-0000-0000-0000-0000000000a2', 'staff-a@test.invalid'),
  ('b0000000-0000-0000-0000-0000000000b1', 'owner-b@test.invalid');

-- The on_business_created trigger makes each owner an 'owner' member.
insert into public.businesses (id, owner_id, name, slug) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000a1', 'Test Shop A', 'test-shop-a'),
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-0000000000b1', 'Test Shop B', 'test-shop-b');

insert into public.memberships (business_id, user_id, role) values
  ('a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000a2', 'staff');

insert into public.websites (business_id, config, is_published) values
  ('a0000000-0000-0000-0000-00000000000a', '{"brand":{"name":"A"}}', true),
  ('b0000000-0000-0000-0000-00000000000b', '{"brand":{"name":"B draft"}}', false);

insert into public.products (id, business_id, name, price) values
  ('a0000000-0000-0000-0000-0000000000f1', 'a0000000-0000-0000-0000-00000000000a', 'A Momo', 150),
  ('b0000000-0000-0000-0000-0000000000f1', 'b0000000-0000-0000-0000-00000000000b', 'B Chowmein', 200);

insert into public.orders (id, business_id, customer_name, customer_phone, delivery_address, total) values
  ('a0000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-00000000000a', 'Test Customer', '9800000001', 'Test Street', 150),
  ('b0000000-0000-0000-0000-0000000000d1', 'b0000000-0000-0000-0000-00000000000b', 'Test Customer', '9800000002', 'Test Street', 200);

insert into public.order_items (order_id, business_id, product_id, name, unit_price, quantity, line_total) values
  ('a0000000-0000-0000-0000-0000000000d1', 'a0000000-0000-0000-0000-00000000000a', 'a0000000-0000-0000-0000-0000000000f1', 'A Momo', 150, 1, 150),
  ('b0000000-0000-0000-0000-0000000000d1', 'b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-0000000000f1', 'B Chowmein', 200, 1, 200);

insert into public.ai_usage (business_id, user_id) values
  ('b0000000-0000-0000-0000-00000000000b', 'b0000000-0000-0000-0000-0000000000b1');

-- ======================================================================
-- 1. Owner of A: sees only A
-- ======================================================================
set local role authenticated;
set local request.jwt.claim.sub = 'a0000000-0000-0000-0000-0000000000a1';

select results_eq($$select slug from businesses order by slug$$, array['test-shop-a'],
  'owner A sees only business A');
select results_eq($$select name from products order by name$$, array['A Momo'],
  'owner A sees only A''s products');
select results_eq($$select count(*) from websites$$, array[1::bigint],
  'owner A sees only A''s website');
select results_eq($$select customer_phone from orders$$, array['9800000001'],
  'owner A sees only A''s orders');
select results_eq($$select name from order_items$$, array['A Momo'],
  'owner A sees only A''s order items');
select is_empty($$select * from ai_usage$$,
  'owner A sees none of B''s AI usage');
select is_empty($$select * from memberships where business_id = 'b0000000-0000-0000-0000-00000000000b'$$,
  'owner A sees none of B''s memberships');
select is_empty($$select * from profiles where id <> 'a0000000-0000-0000-0000-0000000000a1'$$,
  'owner A sees no other user''s profile');

-- Writes into B are refused (RLS turns them into "0 rows" or an error).
select is_empty($$update products set price = 1 where business_id = 'b0000000-0000-0000-0000-00000000000b' returning id$$,
  'owner A cannot change B''s product prices');
select is_empty($$delete from products where business_id = 'b0000000-0000-0000-0000-00000000000b' returning id$$,
  'owner A cannot delete B''s products');
select is_empty($$update orders set status = 'cancelled' where business_id = 'b0000000-0000-0000-0000-00000000000b' returning id$$,
  'owner A cannot change B''s order status');
select is_empty($$update websites set is_published = true where business_id = 'b0000000-0000-0000-0000-00000000000b' returning id$$,
  'owner A cannot publish B''s website');
select is_empty($$update businesses set name = 'hacked' where id = 'b0000000-0000-0000-0000-00000000000b' returning id$$,
  'owner A cannot rename business B');
select throws_ok(
  $$insert into products (business_id, name, price) values ('b0000000-0000-0000-0000-00000000000b', 'planted', 1)$$,
  '42501', null, 'owner A cannot add a product to B');
select throws_ok(
  $$insert into businesses (owner_id, name, slug) values ('b0000000-0000-0000-0000-0000000000b1', 'fake', 'fake-shop')$$,
  '42501', null, 'owner A cannot create a business owned by someone else');
select throws_ok(
  $$insert into memberships (business_id, user_id, role) values ('b0000000-0000-0000-0000-00000000000b', 'a0000000-0000-0000-0000-0000000000a1', 'owner')$$,
  '42501', null, 'owner A cannot add themself as a member of B');

-- Orders: members may change the status only, never the money or customer details.
select throws_ok(
  $$update orders set total = 0 where id = 'a0000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'even owner A cannot edit an order total directly');
select throws_ok(
  $$delete from orders where id = 'a0000000-0000-0000-0000-0000000000d1'$$,
  '42501', null, 'owner A cannot delete orders');

-- Ownership and the public link cannot be changed from the browser (migration 0008).
select throws_ok(
  $$update businesses set owner_id = 'b0000000-0000-0000-0000-0000000000b1' where id = 'a0000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'owner A cannot hand business A to someone else');
select throws_ok(
  $$update businesses set slug = 'test-shop-b' where id = 'a0000000-0000-0000-0000-00000000000a'$$,
  '42501', null, 'owner A cannot change the public link (slug) directly');
select throws_ok(
  $$update order_items set unit_price = 0$$,
  '42501', null, 'nobody can edit order item prices from the browser');

-- AI allowance cannot be spent on another business.
select is(claim_ai_usage('b0000000-0000-0000-0000-00000000000b', 'builder_turn', 10), false,
  'owner A cannot use B''s AI allowance');

-- The landing-page chat counter is server-only.
select throws_ok($$select * from public_chat_usage$$, '42501', null,
  'logged-in users cannot read the chat usage table');
select throws_ok($$select claim_public_chat('x', 10, 10)$$, '42501', null,
  'logged-in users cannot call the server-only chat limiter');

-- ======================================================================
-- 2. Staff of A: can read A, cannot do admin things
-- ======================================================================
set local request.jwt.claim.sub = 'a0000000-0000-0000-0000-0000000000a2';

select results_eq($$select name from products$$, array['A Momo'],
  'staff A can read A''s products');
select is_empty($$update products set price = 1 where business_id = 'a0000000-0000-0000-0000-00000000000a' returning id$$,
  'staff A cannot change prices');
select throws_ok(
  $$insert into products (business_id, name, price) values ('a0000000-0000-0000-0000-00000000000a', 'staff item', 1)$$,
  '42501', null, 'staff A cannot add products');
select is_empty($$update websites set is_published = false where business_id = 'a0000000-0000-0000-0000-00000000000a' returning id$$,
  'staff A cannot unpublish the website');
select is_empty($$update businesses set name = 'renamed' where id = 'a0000000-0000-0000-0000-00000000000a' returning id$$,
  'staff A cannot rename the business');
select throws_ok($$update memberships set role = 'owner' where user_id = 'a0000000-0000-0000-0000-0000000000a2'$$,
  '42501', null, 'staff A cannot promote themself to owner');
select is(claim_ai_usage('a0000000-0000-0000-0000-00000000000a', 'builder_turn', 10), false,
  'staff A cannot spend the AI allowance');
-- Current, intended behaviour: staff handle incoming orders.
select results_eq($$update orders set status = 'confirmed' where id = 'a0000000-0000-0000-0000-0000000000d1' returning status$$,
  array['confirmed'], 'staff A can update an order status');

-- ======================================================================
-- 3. Anonymous visitor: no direct table access at all
-- ======================================================================
set local role anon;
reset request.jwt.claim.sub;

select throws_ok($$select * from businesses$$, '42501', null, 'anon is refused: reads no businesses');
select throws_ok($$select * from products$$, '42501', null, 'anon is refused: reads no products directly');
select throws_ok($$select * from websites$$, '42501', null, 'anon is refused: reads no website rows (drafts stay private)');
select throws_ok($$select * from orders$$, '42501', null, 'anon is refused: reads no orders (customer phone numbers stay private)');
select throws_ok($$select * from order_items$$, '42501', null, 'anon is refused: reads no order items');
select throws_ok($$select * from memberships$$, '42501', null, 'anon is refused: reads no memberships');
select throws_ok($$select * from profiles$$, '42501', null, 'anon is refused: reads no profiles');

-- Belt and braces: visitors hold no table permissions at all, and nobody in the
-- browser may TRUNCATE (TRUNCATE ignores Row Level Security).
reset role;
select is_empty(
  $$select table_name from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'$$,
  'anon holds no permission on any public table');
select is_empty(
  $$select table_name from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'authenticated'
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')$$,
  'logged-in users cannot TRUNCATE, add triggers or reference tables');

-- ======================================================================
-- 4. Denied writes really changed nothing (checked as the database owner)
-- ======================================================================
reset role;
select results_eq($$select price from products where id = 'b0000000-0000-0000-0000-0000000000f1'$$,
  array[200.00::numeric(12,2)], 'B''s product price is unchanged');
select results_eq($$select name from businesses where id = 'b0000000-0000-0000-0000-00000000000b'$$,
  array['Test Shop B'], 'business B''s name is unchanged');
select results_eq($$select status from orders where id = 'b0000000-0000-0000-0000-0000000000d1'$$,
  array['new'], 'B''s order status is unchanged');
select results_eq($$select is_published from websites where business_id = 'b0000000-0000-0000-0000-00000000000b'$$,
  array[false], 'B''s website is still a draft');
select results_eq($$select total from orders where id = 'a0000000-0000-0000-0000-0000000000d1'$$,
  array[150.00::numeric(12,2)], 'A''s order total is unchanged');
select results_eq($$select role from memberships where user_id = 'a0000000-0000-0000-0000-0000000000a2'$$,
  array['staff'], 'staff A is still staff');

select * from finish();
rollback;
