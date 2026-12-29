-- The activity log (0033): writes itself, shows only to the owner and admins, and keeps no customer details.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','staff','other','shop','shop2','order']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
create function pg_temp.last() returns text language sql as $$
  select action || ' ' || details::text from public.business_activity where business_id = (select id from ids where k = 'shop') order by id desc limit 1 $$;
grant select on ids to authenticated;
insert into auth.users (id, email) select id, k || '@act.test' from ids where k in ('owner','admin','staff','other');
update public.profiles p set full_name = initcap(i.k) || ' Person' from ids i where i.id = p.id;
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Act shop', 'act-shop', 'retail shop'), (pg_temp.i('shop2'), pg_temp.i('other'), 'Other', 'act-other', 'retail shop');
select is((select count(*)::int from public.business_activity where business_id = pg_temp.i('shop')), 0, 'making a business is not logged');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('shop'), pg_temp.i('admin'), 'admin'), (pg_temp.i('shop'), pg_temp.i('staff'), 'staff');
select is(pg_temp.last(), 'member_joined {"role": "staff"}', 'joining is logged');
insert into public.websites (business_id, config) values (pg_temp.i('shop'), '{"brand":{"name":"A"}}');
insert into public.orders (id, business_id, customer_name, customer_phone, delivery_address, total)
  values (pg_temp.i('order'), pg_temp.i('shop'), 'Secret Name', '9800000001', 'Secret Street', 150);

set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select public.set_member_role(pg_temp.i('shop'), pg_temp.i('staff'), 'admin') \g /dev/null
select public.set_member_role(pg_temp.i('shop'), pg_temp.i('staff'), 'staff') \g /dev/null
select is((select action || ' ' || details::text || ' ' || actor || ' ' || subject from public.business_activity_list(pg_temp.i('shop')) limit 1),
  'member_role {"to": "staff", "from": "admin"} Owner Person Staff Person', 'a role change names who did it and to whom');
insert into public.payment_settings (business_id, cod_on, qr_on, payee_name) values (pg_temp.i('shop'), true, false, 'Secret Payee');
update public.payment_settings set payee_name = 'Other Payee' where business_id = pg_temp.i('shop');
reset role;
select is(pg_temp.last(), 'payment_settings {"fields": ["payee_name"]}', 'a payment change says which field, not the value');
set local role authenticated;
update public.payment_settings set updated_at = now() where business_id = pg_temp.i('shop');
update public.businesses set phone = '9811111111' where id = pg_temp.i('shop');
reset role;
select is(pg_temp.last(), 'profile {"fields": ["phone"]}', 'a profile change is logged; saving without a change is not');
select is((select count(*)::int from public.business_activity where business_id = pg_temp.i('shop') and action = 'payment_settings'), 2, 'saving payment settings unchanged adds nothing');
set local role authenticated;
select pg_temp.login('admin') \g /dev/null
select public.publish_website(pg_temp.i('shop')) \g /dev/null
select is((select action || ' ' || actor from public.business_activity_list(pg_temp.i('shop')) limit 1), 'website_published Admin Person', 'publishing is logged, and an admin may read the log');
update public.websites set is_published = false, published_at = null where business_id = pg_temp.i('shop');
select is((select action from public.business_activity_list(pg_temp.i('shop')) limit 1), 'website_unpublished', 'unpublishing is logged');
select public.delete_order(pg_temp.i('order')) \g /dev/null
select ok((select action = 'order_deleted' and details ? 'order_no' and details ->> 'total' = '150.00' from public.business_activity_list(pg_temp.i('shop')) limit 1), 'a deleted order leaves its number and total');

select pg_temp.login('staff') \g /dev/null
select throws_ok($$select * from public.business_activity_list(pg_temp.i('shop'))$$, '42501', null, 'staff cannot read the log');
select pg_temp.login('other') \g /dev/null
select throws_ok($$select * from public.business_activity_list(pg_temp.i('shop'))$$, '42501', null, 'another business cannot read the log');
select pg_temp.login('owner') \g /dev/null
select throws_ok('select * from public.business_activity', '42501', null, 'the owner cannot read the table directly');
select throws_ok('delete from public.business_activity', '42501', null, 'the owner cannot erase the log');
select throws_ok($$select public.log_activity(pg_temp.i('shop'), 'profile')$$, '42501', null, 'nobody can write a made-up entry');
select is((select count(*)::int from public.business_activity_list(pg_temp.i('shop'), 0)), 0, 'loading older entries stops at the end');
reset role;
select ok(not has_function_privilege('anon', 'public.business_activity_list(uuid, bigint)', 'execute'), 'a visitor cannot read the log');
select is((select count(*)::int from public.business_activity where details::text ~ '(Secret|98[0-9]{8})'), 0, 'no names, phone numbers or payee in the log');

select set_config('request.jwt.claims', '', true) \g /dev/null
select lives_ok($$select public.delete_account_data(pg_temp.i('staff'))$$, 'a team member can still delete their account');
select is((select count(*)::int from public.business_activity where business_id = pg_temp.i('shop') and action = 'member_removed' and subject_id is null and actor_id is null), 1,
  'the log then says someone left, without who');
select public.delete_account_data(pg_temp.i('owner')) \g /dev/null
select is((select count(*)::int from public.business_activity where business_id = pg_temp.i('shop')), 0, 'deleting the business deletes its log');
select * from finish();
rollback;
