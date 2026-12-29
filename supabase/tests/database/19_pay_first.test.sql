-- Pay first: payment options, the customer's order page, transaction numbers and the team's check.
-- All people, businesses and payments below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('9a100000-0000-0000-0000-000000000001', 'pay-owner@test.invalid', '{"full_name":"Pay Owner"}'),
  ('9a100000-0000-0000-0000-000000000002', 'pay-admin@test.invalid', '{"full_name":"Pay Admin"}'),
  ('9a100000-0000-0000-0000-000000000003', 'pay-staff@test.invalid', '{"full_name":"Pay Staff"}'),
  ('9a100000-0000-0000-0000-000000000004', 'pay-other@test.invalid', '{"full_name":"Other Owner"}');
insert into public.businesses (id, owner_id, name, slug, business_type, phone) values
  ('9a200000-0000-0000-0000-000000000001', '9a100000-0000-0000-0000-000000000001', 'Test Pay Shop', 'test-pay-shop', 'retail shop', '9800000001'),
  ('9a200000-0000-0000-0000-000000000002', '9a100000-0000-0000-0000-000000000004', 'Other Pay Shop', 'other-pay-shop', 'retail shop', '');
insert into public.memberships (business_id, user_id, role) values
  ('9a200000-0000-0000-0000-000000000001', '9a100000-0000-0000-0000-000000000002', 'admin'),
  ('9a200000-0000-0000-0000-000000000001', '9a100000-0000-0000-0000-000000000003', 'staff');
insert into public.websites (business_id, config, is_published) values
  ('9a200000-0000-0000-0000-000000000001', '{}', true), ('9a200000-0000-0000-0000-000000000002', '{}', true);
insert into public.products (id, business_id, name, price) values
  ('9a300000-0000-0000-0000-000000000001', '9a200000-0000-0000-0000-000000000001', 'Bag', 1500),
  ('9a300000-0000-0000-0000-000000000002', '9a200000-0000-0000-0000-000000000002', 'Cap', 300);

create function public.t_buy(p_phone text, p_payment text default null, p_slug text default 'test-pay-shop', p_item text default '9a300000-0000-0000-0000-000000000001')
returns jsonb language sql as $$
  select public.place_order(p_slug, 'Secret Name', p_phone, 'Secret Street', '', jsonb_build_array(jsonb_build_object('product_id', p_item, 'quantity', 2)), p_payment); $$;
create temp table tok (k text primary key, t uuid);
grant select, insert on tok to anon, authenticated;

-- Nothing set up: customers agree with the store on WhatsApp (0032).
set local role anon;
select is(public.payment_options('test-pay-shop'), '{"cod": true, "qr": false, "orders": true, "bot": false}'::jsonb, 'without settings a shop takes orders to agree on');
select is(public.payment_options('nowhere'), null, 'an unknown shop has no options');
select is(public.place_order('test-pay-shop', 'Name', '9800000100', 'Street', '', '[{"product_id":"9a300000-0000-0000-0000-000000000001","quantity":1}]') ->> 'payment',
  'whatsapp', 'the old way of ordering still works');
select throws_ok($$select public.t_buy('9800000100', 'qr')$$, 'P0001', null, 'and QR payment is refused while it is off');
select throws_ok($$select public.t_buy('9800000100', 'free')$$, 'P0001', null, 'as is a made-up method');
select throws_ok($$select * from public.payment_settings$$, '42501', null, 'visitors cannot read payment settings');

-- Only the owner decides where the money goes.
set local role authenticated;
set local request.jwt.claim.sub = '9a100000-0000-0000-0000-000000000002';
select throws_ok($$insert into public.payment_settings (business_id, qr_on, qr_text, payee_name) values ('9a200000-0000-0000-0000-000000000001', true, 'ADMIN-QR-TEXT', 'Admin')$$,
  '42501', null, 'an admin cannot set the QR');
set local request.jwt.claim.sub = '9a100000-0000-0000-0000-000000000001';
select throws_ok($$insert into public.payment_settings (business_id, qr_on) values ('9a200000-0000-0000-0000-000000000001', true)$$, '23514', null, 'QR payment needs a QR and a name');
select throws_ok($$insert into public.payment_settings (business_id, cod_on) values ('9a200000-0000-0000-0000-000000000001', false)$$, '23514', null, 'one option must stay on');
insert into public.payment_settings (business_id, cod_on, qr_on, qr_text, payee_name) values ('9a200000-0000-0000-0000-000000000001', false, true, 'FAKE-QR-TEXT', 'Fake Payee');
set local request.jwt.claim.sub = '9a100000-0000-0000-0000-000000000002';
update public.payment_settings set qr_text = 'ADMIN-QR-TEXT';
set local request.jwt.claim.sub = '9a100000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.payment_settings), 0, 'another shop cannot see it');
reset role;
select is((select string_agg(qr_text || ' ' || payee_name, ',') from public.payment_methods where business_id = '9a200000-0000-0000-0000-000000000001'), 'FAKE-QR-TEXT Fake Payee', 'it became the first way to pay (0040), and an admin cannot change it either');

-- A customer orders and pays.
set local role anon;
select is(public.payment_options('test-pay-shop') - 'methods', '{"cod": false, "qr": true, "orders": true, "bot": false}'::jsonb, 'the shop now asks for payment first');
select is((select string_agg(k || '=' || (m ->> k), ',' order by k) from jsonb_array_elements(public.payment_options('test-pay-shop') -> 'methods') m, jsonb_object_keys(m) k where k <> 'id'), 'name=QR payment', 'and names the ways to pay, without the account or QR (0041)');
select throws_ok($$select public.t_buy('9800000200')$$, 'P0001', null, 'an order without payment is refused, also from an old page');
insert into tok select 'a', (public.t_buy('9800000200', 'qr') ->> 'token')::uuid;
insert into tok select 'b', (public.t_buy('9800000201', 'qr') ->> 'token')::uuid;
select is(public.order_page((select t from tok where k = 'a')) ->> 'status', 'awaiting_payment', 'the order waits for its payment');
select is((public.order_page((select t from tok where k = 'a')) ->> 'total')::numeric, 3000::numeric, 'with the price from the database');
select is(public.order_page((select t from tok where k = 'a')) #>> '{pay,qr}', 'FAKE-QR-TEXT', 'and shows the QR');
select ok(public.order_page((select t from tok where k = 'a'))::text not like '%Secret%' and public.order_page((select t from tok where k = 'a'))::text not like '%9800000200%',
  'but never the customer''s name, phone or address');
select is(public.order_page(gen_random_uuid()), null, 'a guessed link shows nothing');
select throws_ok($$select public.send_payment((select t from tok where k = 'a'), 'x')$$, '22023', null, 'a transaction number must look like one');
select lives_ok($$select public.send_payment((select t from tok where k = 'a'), ' ab12 cd34 ')$$, 'the customer sends it');
select is(public.order_page((select t from tok where k = 'a')) ->> 'status', 'payment_check', 'now the shop has to look');
select is(public.order_page((select t from tok where k = 'a')) ->> 'paid', 'false', 'it is NOT marked as paid');
select is(public.order_page((select t from tok where k = 'a')) -> 'pay', 'null'::jsonb, 'and the QR is gone');
select throws_ok($$select public.send_payment((select t from tok where k = 'b'), 'AB12CD34')$$, '22023',
  'This transaction number was already used for another order. Please check it, or contact the store.', 'one payment cannot pay for two orders');
select throws_ok($$select public.check_payment((select t from tok where k = 'a'), true)$$, '42501', null, 'visitors cannot mark an order as paid');
select throws_ok($$select public.claim_order_alert((select t from tok where k = 'a'))$$, '42501', null, 'or claim alerts');

-- The team.
reset role;
create temp table ids as select k, o.id from tok join public.orders o on o.track_token = tok.t;
grant select on ids to authenticated;
set local role authenticated;
set local request.jwt.claim.sub = '9a100000-0000-0000-0000-000000000004';
select throws_ok($$select public.check_payment((select id from ids where k = 'a'), true)$$, '42501', null, 'another shop cannot check it');
set local request.jwt.claim.sub = '9a100000-0000-0000-0000-000000000003';
select throws_ok($$update public.orders set status = 'confirmed' where id = (select id from ids where k = 'a')$$, '22023', 'Check the payment first.', 'the payment step cannot be skipped');
select throws_ok($$update public.orders set paid_at = now() where id = (select id from ids where k = 'a')$$, '42501', null, 'or written by hand');
select lives_ok($$select public.check_payment((select id from ids where k = 'a'), false)$$, 'staff did not find the money');
select is((select status || ' ' || payment_problem || ' ' || coalesce(payment_ref, '-') from public.orders where id = (select id from ids where k = 'a')), 'awaiting_payment true -',
  'the order waits again and the number is free');
set local role anon;
select lives_ok($$select public.send_payment((select t from tok where k = 'b'), 'AB12CD34')$$, 'so the right order can use it');
select lives_ok($$select public.send_payment((select t from tok where k = 'a'), 'ZZ99-1')$$, 'and the first customer sends the correct one');
set local role authenticated;
select lives_ok($$select public.check_payment((select id from ids where k = 'a'), true)$$, 'staff found the money');
select is((select status from public.orders where id = (select id from ids where k = 'a')), 'confirmed', 'the order is confirmed');
select is((select paid_by from public.orders where id = (select id from ids where k = 'a')), '9a100000-0000-0000-0000-000000000003'::uuid, 'and it is kept who said so');
select throws_ok($$select public.check_payment((select id from ids where k = 'a'), false)$$, '22023', null, 'a paid order cannot be un-paid');
select lives_ok($$update public.orders set status = 'preparing' where id = (select id from ids where k = 'a')$$, 'the rest works as before');
select throws_ok($$update public.orders set status = 'awaiting_payment' where id = (select id from ids where k = 'a')$$, '22023', null, 'and it cannot go back to unpaid');
select lives_ok($$update public.orders set status = 'cancelled' where id = (select id from ids where k = 'b')$$, 'an unpaid order can be cancelled');
select throws_ok($$update public.orders set status = 'new' where id = (select id from ids where k = 'b')$$, '22023', null, 'but not brought back as if it were paid');
set local role anon;
select throws_ok($$select public.send_payment((select t from tok where k = 'b'), 'NEW12345')$$, '22023', null, 'and a cancelled order takes no payment');

-- Limits.
insert into tok select 'c', (public.t_buy('9800000300', 'qr') ->> 'token')::uuid;
insert into tok select 'd', (public.t_buy('9800000301', 'qr') ->> 'token')::uuid;
select public.send_payment((select t from tok where k = 'c'), 'TRY-000' || n) from generate_series(1, 5) n;
select throws_ok($$select public.send_payment((select t from tok where k = 'c'), 'TRY-0006')$$, '54000', null, 'five tries, then the customer has to call');
reset role;
update public.orders set created_at = now() - interval '49 hours' where track_token = (select t from tok where k = 'd');
select is(public.order_page((select t from tok where k = 'd')) -> 'pay', 'null'::jsonb, 'after 48 hours the QR is no longer shown');
select throws_ok($$select public.send_payment((select t from tok where k = 'd'), 'LATE1234')$$, '22023', null, 'and a payment is no longer taken');

-- Alerts: not while unpaid, then once.
insert into tok select 'e', (public.t_buy('9800000400', 'qr') ->> 'token')::uuid;
select is(public.claim_order_alert((select t from tok where k = 'e')), null, 'an unpaid order is not announced');
select public.send_payment((select t from tok where k = 'e'), 'ALERT123');
select is(public.claim_order_alert((select t from tok where k = 'e')) ->> 'check_payment', 'true', 'it is when the customer says it is paid');
select is(public.claim_order_alert((select t from tok where k = 'e')), null, 'only once');

select * from finish();
rollback;
