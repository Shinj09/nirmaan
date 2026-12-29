-- Customers (0036): joined by phone number, only for the owner and admins of that business, fake orders left out.
begin;
create extension if not exists pgtap with schema extensions;
select plan(29);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','staff','other','shop','rival','school']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
grant select on ids to authenticated, anon;
insert into auth.users (id, email) select id, k || '@cust.test' from ids where k in ('owner','admin','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Salon', 'cust-shop', 'beauty salon'), (pg_temp.i('rival'), pg_temp.i('other'), 'Rival', 'cust-rival', 'beauty salon'),
  (pg_temp.i('school'), pg_temp.i('owner'), 'School', 'cust-school', 'school');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('shop'), pg_temp.i('admin'), 'admin'), (pg_temp.i('shop'), pg_temp.i('staff'), 'staff');
insert into public.orders (business_id, customer_name, customer_phone, delivery_address, status, total, created_at) values
  (pg_temp.i('shop'), 'Sita', '9800000001', 'x', 'delivered', 500, now() - interval '9 days'),
  (pg_temp.i('shop'), 'Sita Rai', '+977 980-0000001', 'x', 'new', 300, now() - interval '2 days'),
  (pg_temp.i('shop'), 'Fake', '9811111111', 'x', 'awaiting_payment', 9999, now()),
  (pg_temp.i('shop'), 'Fake Two', '9822222222', 'x', 'cancelled', 9999, now()),
  (pg_temp.i('shop'), 'Unchecked', '9833333333', 'x', 'payment_check', 9999, now()),
  (pg_temp.i('rival'), 'Secret', '9800000001', 'x', 'delivered', 777, now());
insert into public.bookings (business_id, booking_no, service_name, price, lane, starts_at, ends_at, customer_name, phone, status, source) values
  (pg_temp.i('shop'), 1, 'Haircut', 200, pg_temp.i('shop'), now() - interval '1 day', now() - interval '23 hours', 'Sita R', '9800000001', 'done', 'team'),
  (pg_temp.i('shop'), 2, 'Facial', 1500, pg_temp.i('shop'), now() + interval '1 day', now() + interval '25 hours', 'Gita', '9800000002', 'confirmed', 'team'),
  (pg_temp.i('shop'), 3, 'Facial', 1500, pg_temp.i('shop'), now() + interval '2 days', now() + interval '50 hours', 'No Phone', '', 'confirmed', 'team');
insert into public.enquiries (business_id, name, phone, email, subject) values (pg_temp.i('shop'), 'Sita', '00977 9800000001', 'sita@cust.test', 'Price?');

select is(public.phone_key('+977 980-0000001'), '9800000001', 'the country code is taken off');
select is(public.phone_key('01-4412345'), '014412345', 'a landline stays');
select is(public.phone_key('- - - - -'), null, 'no digits is no number');

set local role anon;
select throws_ok($$select * from public.customer_list(pg_temp.i('shop'))$$, '42501', null, 'a visitor cannot see customers');
select throws_ok('select * from public.customers', '42501', null, 'a visitor cannot read the table');
reset role;
set local role authenticated;
select pg_temp.login('staff') \g /dev/null
select throws_ok($$select * from public.customer_list(pg_temp.i('shop'))$$, '42501', 'Only the owner and admins can see customers.', 'staff cannot open the list');
select throws_ok($$select * from public.customer_history(pg_temp.i('shop'), '9800000001')$$, '42501', null, 'nor one customer');
select throws_ok($$select public.save_customer(pg_temp.i('shop'), 'A', '9800000009', '', '', true)$$, '42501', null, 'nor write');
select throws_ok($$select public.forget_customer(pg_temp.i('shop'), '9800000001')$$, '42501', null, 'nor remove');
select pg_temp.login('other') \g /dev/null
select throws_ok($$select * from public.customer_list(pg_temp.i('shop'))$$, '42501', null, 'another business cannot see them');
select results_eq($$select name, spent from public.customer_list(pg_temp.i('rival'))$$, $$values ('Secret', 777::numeric)$$, 'the same number at another shop stays there');
select throws_ok($$select public.phone_key('1')$$, '42501', null, 'the helpers are not callable');
select throws_ok($$select * from public.customer_contacts(pg_temp.i('shop'))$$, '42501', null, 'nor the raw contacts');

select pg_temp.login('admin') \g /dev/null
select results_eq($$select name, orders, bookings, enquiries, spent, email, saved, total from public.customer_list(pg_temp.i('shop')) where phone_key = '9800000001'$$,
  $$values ('Sita', 2::bigint, 1::bigint, 1::bigint, 1000::numeric, 'sita@cust.test', false, 2::bigint)$$, 'one customer from two orders, a booking and an enquiry');
select set_eq($$select name from public.customer_list(pg_temp.i('shop'))$$, array['Sita', 'Gita'], 'unpaid, unchecked and cancelled orders make no customer');
select is((select spent from public.customer_list(pg_temp.i('shop')) where name = 'Gita'), 0::numeric, 'a booking counts as money only when it is done');
select is((select count(*)::int from public.customer_history(pg_temp.i('shop'), '9800000001')), 4, 'the history has all four');
select is((select count(*)::int from public.customer_history(pg_temp.i('shop'), null)), 0, 'no number, no history');
select is((select string_agg(name, ',') from public.customer_list(pg_temp.i('shop'), 'GIT')), 'Gita', 'found by a part of the name');
select is((select string_agg(name, ',') from public.customer_list(pg_temp.i('shop'), '+977 9800000002')), 'Gita', 'found by phone number');
select is((select count(*)::int from public.customer_list(pg_temp.i('shop'), '%')), 0, 'a percent sign is not a wildcard');
select is((select name from public.customer_list(pg_temp.i('shop'), '', 'spent') limit 1), 'Sita', 'sorted by money');

select lives_ok($$select public.save_customer(pg_temp.i('shop'), 'Sita Rai', '9800000001', '', 'Likes short hair', false)$$, 'a note is saved');
select results_eq($$select name, note, email, saved, orders from public.customer_list(pg_temp.i('shop'), 'rai')$$,
  $$values ('Sita Rai', 'Likes short hair', 'sita@cust.test', true, 2::bigint)$$, 'the saved name wins, the rest stays');
select throws_ok($$select public.save_customer(pg_temp.i('shop'), 'X', '+977 9800000001', '', '', true)$$, '22023', 'This phone number is already in your list.', 'adding by hand never overwrites a note');
select lives_ok($$select public.save_customer(pg_temp.i('shop'), 'Walk-in', '9800000007', '', '', true)$$, 'a walk-in customer without any order');
select lives_ok($$select public.forget_customer(pg_temp.i('shop'), '9800000001')$$, 'the note can be removed');
select results_eq($$select name, note, orders from public.customer_list(pg_temp.i('shop')) where phone_key = '9800000001'$$,
  $$values ('Sita', '', 2::bigint)$$, 'and the orders are still there');
select pg_temp.login('owner') \g /dev/null
select throws_ok($$select * from public.customer_list(pg_temp.i('school'))$$, '22023', null, 'a school has no customer list');
select * from finish();
rollback;
