-- Module switches (0035): only the owner, only what the industry offers, visitors are refused when off, nothing is deleted.
begin;
create extension if not exists pgtap with schema extensions;
select plan(32);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','other','shop','salon','school','food','item','order']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.buy() returns jsonb language sql as $$
  select public.place_order('mod-shop', 'A', '9800000001', 'Here', '', jsonb_build_array(jsonb_build_object('product_id', (select id from ids where k = 'item'), 'quantity', 1))) $$;
grant select on ids to authenticated, anon;
insert into auth.users (id, email) select id, k || '@mod.test' from ids where k in ('owner','admin','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Shop', 'mod-shop', 'retail shop'), (pg_temp.i('salon'), pg_temp.i('owner'), 'Salon', 'mod-salon', 'beauty salon'),
  (pg_temp.i('school'), pg_temp.i('owner'), 'School', 'mod-school', 'school'), (pg_temp.i('food'), pg_temp.i('owner'), 'Food', 'mod-food', 'restaurant');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('shop'), pg_temp.i('admin'), 'admin');
insert into public.websites (business_id, config, is_published) select id, '{}', true from ids where k in ('shop','salon','school');
insert into public.products (id, business_id, name, price) values (pg_temp.i('item'), pg_temp.i('shop'), 'Cup', 100);
insert into public.booking_settings (business_id, is_open, hours) values (pg_temp.i('salon'), true, '[null,null,null,null,null,null,null]');
insert into public.admission_settings (business_id, is_open) values (pg_temp.i('school'), true);

select is((select count(*)::int from public.business_modules), 0, 'nobody starts with a changed switch');
select ok(public.business_has_module(pg_temp.i('shop'), 'commerce.orders') and public.business_has_module(pg_temp.i('salon'), 'service.bookings')
  and not public.business_has_module(pg_temp.i('shop'), 'service.bookings') and not public.business_has_module(pg_temp.i('food'), 'commerce.sizes'), 'the industry decides the start');
select ok(not public.business_has_module(gen_random_uuid(), 'commerce.orders'), 'an unknown business has nothing');

-- Everything works while it is on.
set local role anon;
select is(public.payment_options('mod-shop') ->> 'orders', 'true', 'the website is told that orders are on');
select lives_ok('select pg_temp.buy()', 'a visitor can order');
select is(public.booking_page('mod-salon') ->> 'open', 'true', 'the booking page is open');
select is(public.admission_form('mod-school') ->> 'open', 'true', 'the application form is open');
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'commerce.orders', false)$$, '42501', null, 'a visitor cannot switch');
select throws_ok('select * from public.business_modules', '42501', null, 'a visitor cannot read the switches');
reset role;

set local role authenticated;
select pg_temp.login('admin') \g /dev/null
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'commerce.orders', false)$$, '42501', 'Only the owner can switch this.', 'an admin cannot switch');
select pg_temp.login('other') \g /dev/null
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'commerce.orders', false)$$, '42501', null, 'another person cannot switch');
select pg_temp.login('owner') \g /dev/null
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'commerce.orders', false)$$, '22023', 'Open orders: 1. Finish or cancel them first.', 'an open order keeps the switch on');
update public.orders set status = 'cancelled' where business_id = pg_temp.i('shop');
select lives_ok($$select public.set_module(pg_temp.i('shop'), 'commerce.orders', false)$$, 'then the owner can switch orders off');
select lives_ok($$select public.set_module(pg_temp.i('salon'), 'service.bookings', false)$$, 'bookings go off');
select lives_ok($$select public.set_module(pg_temp.i('school'), 'school.admissions', false)$$, 'admissions go off');
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'core.website', false)$$, '22023', null, 'a basic part cannot be switched off');
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'service.bookings', true)$$, '22023', null, 'a shop cannot switch on salon booking');
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'made.up', true)$$, '22023', null, 'an unknown module is refused');
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'commerce.orders', null)$$, '42501', null, 'neither on nor off is refused');
select throws_ok($$insert into public.business_modules (business_id, module_id, is_on) values (pg_temp.i('shop'), 'service.bookings', true)$$, '42501', null, 'no way around the function');
select is((select count(*)::int from public.business_modules), 3, 'the owner sees the three switches');
select is((select count(*)::int from public.orders where business_id = pg_temp.i('shop')), 1, 'the old order is still there');
select is((select action || ' ' || details::text from public.business_activity_list(pg_temp.i('shop')) limit 1), 'module {"on": false, "module": "commerce.orders"}', 'the switch is in the activity log');
select pg_temp.login('other') \g /dev/null
select is((select count(*)::int from public.business_modules), 0, 'another business sees none of them');
reset role;

set local role anon;
select throws_ok('select pg_temp.buy()', 'This store is not accepting orders right now.', 'a visitor cannot order any more');
select is(public.payment_options('mod-shop') ->> 'orders', 'false', 'the website is told that orders are off');
select is(public.booking_page('mod-salon'), null, 'the booking page is gone');
select throws_ok($$select public.request_booking('mod-salon', '{}')$$, 'This salon is not taking online bookings right now.', 'no booking by a direct call');
select throws_ok($$select public.submit_admission('mod-school', '{}')$$, 'This school is not taking applications right now.', 'no application by a direct call');
reset role;

set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select public.set_module(pg_temp.i('shop'), 'commerce.orders', true) \g /dev/null
select is((select count(*)::int from public.business_modules where business_id = pg_temp.i('shop')), 0, 'back to the start leaves no switch behind');
select public.set_module(pg_temp.i('food'), 'commerce.sizes', true) \g /dev/null
insert into public.products (business_id, name, price) values (pg_temp.i('food'), 'Pizza', 500);
select public.save_variants((select id from public.products where name = 'Pizza' and business_id = pg_temp.i('food')), '[{"size":"Large","stock":5}]') \g /dev/null
select throws_ok($$select public.set_module(pg_temp.i('food'), 'commerce.sizes', false)$$, '22023', 'Some items still have sizes or colours. Remove those first.', 'sizes in use stay on');
reset role;
update public.businesses set business_type = 'school' where id = pg_temp.i('food');
select ok(not public.business_has_module(pg_temp.i('food'), 'commerce.sizes'), 'a switch does not survive a change to an industry that does not offer it');
select * from finish();
rollback;
