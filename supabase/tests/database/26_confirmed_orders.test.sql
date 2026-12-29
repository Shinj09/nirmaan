-- Website orders wait until the team marks them paid, and one connection cannot flood a store.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values ('9f100000-0000-0000-0000-000000000001', 'wait-owner@test.invalid'), ('9f100000-0000-0000-0000-000000000002', 'wait-staff@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type, phone) values
  ('9f200000-0000-0000-0000-000000000001', '9f100000-0000-0000-0000-000000000001', 'Wait Shop', 'wait-shop', 'retail shop', '9800000001'),
  ('9f200000-0000-0000-0000-000000000002', '9f100000-0000-0000-0000-000000000001', 'Wait Shop 2', 'wait-shop-2', 'retail shop', '');
insert into public.memberships (business_id, user_id, role) values ('9f200000-0000-0000-0000-000000000001', '9f100000-0000-0000-0000-000000000002', 'staff');
insert into public.websites (business_id, config, is_published) values
  ('9f200000-0000-0000-0000-000000000001', '{"contact":{"whatsapp":"9779800000009"}}', true), ('9f200000-0000-0000-0000-000000000002', '{}', true);
insert into public.products (id, business_id, name, price) values
  ('9f300000-0000-0000-0000-000000000001', '9f200000-0000-0000-0000-000000000001', 'Bag', 1500),
  ('9f300000-0000-0000-0000-000000000002', '9f200000-0000-0000-0000-000000000001', 'Shirt', 900),
  ('9f300000-0000-0000-0000-000000000003', '9f200000-0000-0000-0000-000000000002', 'Cap', 300);
insert into public.product_variants (id, business_id, product_id, size, stock) values
  ('9f400000-0000-0000-0000-000000000001', '9f200000-0000-0000-0000-000000000001', '9f300000-0000-0000-0000-000000000002', 'M', 40);

create function public.t_wait(n int, p_payment text default null, p_slug text default 'wait-shop', p_item text default '9f300000-0000-0000-0000-000000000001') returns uuid language sql as $$
  select (public.place_order(p_slug, 'Test', (9810000000 + n)::text, 'Street', '', jsonb_build_array(jsonb_build_object('product_id', p_item, 'quantity', 1)), p_payment) ->> 'token')::uuid; $$;
create temp table tok (k text primary key, t uuid);
grant select, insert on tok to anon, authenticated;

set local role anon;
insert into tok select 'a', public.t_wait(1);
insert into tok select 'old', public.t_wait(2, 'cod');
insert into tok select 'c', public.t_wait(3, 'whatsapp');
select is(public.order_page((select t from tok where k = 'a')) ->> 'status', 'awaiting_payment', 'an order without payment only waits');
select is(public.order_page((select t from tok where k = 'old')) ->> 'payment', 'whatsapp', 'also from an old page that says cash on delivery');
select is(public.order_page((select t from tok where k = 'a')) ->> 'whatsapp', '9779800000009', 'the customer sees the number of the store');
select throws_ok($$select public.send_payment((select t from tok where k = 'a'), 'FAKE1234')$$, '22023', null, 'a transaction number does not move it on');
select throws_ok($$select public.limit_visitor_orders('9f200000-0000-0000-0000-000000000001')$$, '42501', null, 'visitors cannot call the counter');
select throws_ok($$select * from public.order_visits$$, '42501', null, 'or read it');

reset role;
create temp table ids as select k, o.id from tok join public.orders o on o.track_token = tok.t;
grant select on ids to authenticated;
select is(public.claim_order_alert((select t from tok where k = 'a')) ->> 'check_payment', 'false', 'an order to agree on WhatsApp rings the store''s phones (0040)');
select is(public.claim_order_alert((select t from tok where k = 'a')), null, 'once');
set local role authenticated;
set local request.jwt.claim.sub = '9f100000-0000-0000-0000-000000000002';
select throws_ok($$update public.orders set status = 'confirmed' where id = (select id from ids where k = 'a')$$, '22023', 'Check the payment first.', 'staff cannot confirm it without marking it paid');
select lives_ok($$select public.check_payment((select id from ids where k = 'a'), true)$$, 'staff mark it paid');
select is((select status || ' ' || (paid_at is not null) || ' ' || (paid_by = '9f100000-0000-0000-0000-000000000002') from public.orders where id = (select id from ids where k = 'a')),
  'confirmed true true', 'that confirms it and keeps who did it');
select lives_ok($$update public.orders set status = 'cancelled' where id = (select id from ids where k = 'c')$$, 'a fake one can be cancelled');
select throws_ok($$update public.orders set status = 'confirmed' where id = (select id from ids where k = 'c')$$, '22023', null, 'and does not come back confirmed');

-- Counted pieces.
set local role anon;
select throws_ok($$select public.place_order('wait-shop', 'Test', '9820000001', 'Street', '', '[{"product_id":"9f300000-0000-0000-0000-000000000002","variant_id":"9f400000-0000-0000-0000-000000000001","quantity":11}]')$$,
  'P0001', 'For more than 10 pieces of Shirt (M), please contact the store.', 'one order cannot empty the shelf');

-- One connection, a new phone number every time.
set local request.headers = '{"cf-connecting-ip":"203.0.113.7","x-forwarded-for":"198.51.100.1"}';
select lives_ok($$select public.t_wait(n) from generate_series(100, 107) n$$, 'eight orders in an hour are fine');
select throws_ok($$select public.t_wait(108)$$, 'P0001', 'Too many orders from this internet connection. Please try again later, or contact the store.', 'the ninth is refused');
set local request.headers = '{"cf-connecting-ip":"203.0.113.7","x-forwarded-for":"198.51.100.99"}';
select throws_ok($$select public.t_wait(109)$$, 'P0001', null, 'also with a made-up forwarded address');
select lives_ok($$select public.t_wait(110, null, 'wait-shop-2', '9f300000-0000-0000-0000-000000000003')$$, 'another store still takes an order');
set local request.headers = '{"cf-connecting-ip":"203.0.113.8"}';
select lives_ok($$select public.t_wait(111)$$, 'and so does this one from another connection');
set local request.headers = '{"cf-connecting-ip":"2001:db8:1:2::1"}';
select public.t_wait(n) from generate_series(120, 127) n;
set local request.headers = '{"cf-connecting-ip":"2001:db8:1:2:ffff::9"}';
select throws_ok($$select public.t_wait(128)$$, 'P0001', null, 'a new address in the same home block does not help');
set local request.headers = '{"cf-connecting-ip":"nonsense"}';
select lives_ok($$select public.t_wait(130)$$, 'an unreadable address does not break ordering');
reset role;
select is((select count(*)::int from public.order_visits where visitor like '%203.0%'), 0, 'addresses are stored scrambled');

-- Closing by itself.
update public.orders set created_at = now() - interval '49 hours' where id = (select id from ids where k = 'old');
update public.order_visits set created_at = now() - interval '3 days';
select public.release_unpaid_orders();
select is((select status from public.orders where id = (select id from ids where k = 'old')), 'cancelled', 'an order nobody paid closes after 48 hours');
select is((select status from public.orders where id = (select id from ids where k = 'a')), 'confirmed', 'a paid one stays');
select is((select count(*)::int from public.order_visits), 0, 'and old counts are removed');

select * from finish();
rollback;
