-- Official details: only the owner and admins read or change them; visitors get the public part, when switched on.
begin;
select plan(13);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','staff','other','biz','biz2']);
grant select on ids to authenticated, anon;
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
insert into auth.users (id, email) select id, k || '@det.test' from ids where k in ('owner','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values (pg_temp.i('biz'), pg_temp.i('owner'), 'Det Shop', 'det-shop', 'shop'), (pg_temp.i('biz2'), pg_temp.i('other'), 'Two', 'det-two', 'shop');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('biz'), pg_temp.i('staff'), 'staff');
insert into public.websites (business_id, config, is_published) values (pg_temp.i('biz'), '{}', true);

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = 'owner'), 'role', 'authenticated')::text, true) \g /dev/null
select lives_ok($$insert into public.business_details (business_id, pan_no, district, contact_name, contact_phone) select id, '123456789', 'Kaski', 'Secret Person', '9800000009' from ids where k = 'biz'$$, 'the owner saves the details');
select throws_ok($$update public.business_details set pan_no = '12345'$$, '23514', null, 'a PAN has nine digits');
select throws_ok($$insert into public.business_details (business_id) select id from ids where k = 'biz2'$$, '42501', null, 'not for someone else''s business');
select lives_ok($$update public.profiles set phone = '9800000001' where id = auth.uid()$$, 'a person saves their phone');
select is((select count(*)::int from public.profiles), 1, 'and sees only their own profile');
select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = 'staff'), 'role', 'authenticated')::text, true) \g /dev/null
select is((select count(*)::int from public.business_details), 0, 'staff do not see the details');
update public.business_details set pan_no = '999999999';
select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = 'other'), 'role', 'authenticated')::text, true) \g /dev/null
select is((select count(*)::int from public.business_details), 0, 'another owner does not see them');
reset role;
select is((select pan_no from public.business_details where business_id = pg_temp.i('biz')), '123456789', 'staff changed nothing');

set local role anon;
select throws_ok('select * from public.business_details', '42501', null, 'visitors cannot read the table');
select is(public.public_business_details('det-shop'), null, 'nothing is public until it is switched on');
reset role;
update public.business_details set show_on_site = true where business_id = pg_temp.i('biz');
set local role anon;
select is(public.public_business_details('det-shop') ->> 'pan_no', '123456789', 'then the PAN shows');
select ok(public.public_business_details('det-shop')::text !~ 'Secret|9800000009', 'the contact person stays private');
reset role;
update public.websites set is_published = false where business_id = pg_temp.i('biz');
select is(public.public_business_details('det-shop'), null, 'an unpublished website shows nothing');
select * from finish();
rollback;
