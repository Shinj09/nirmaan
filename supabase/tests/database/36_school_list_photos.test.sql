-- Reading photos of school lists (0043): off until the owner agrees, only for the school's own team, with a daily limit.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','staff','other','school','shop']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.login(p text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = p), 'role', 'authenticated')::text, true) $$;
grant select on ids to authenticated, anon;
insert into auth.users (id, email) select id, k || '@list.test' from ids where k in ('owner','admin','staff','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('school'), pg_temp.i('owner'), 'School', 'list-school', 'school'), (pg_temp.i('shop'), pg_temp.i('owner'), 'Shop', 'list-shop', 'retail shop');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('school'), pg_temp.i('admin'), 'admin'), (pg_temp.i('school'), pg_temp.i('staff'), 'staff');

select ok(not public.business_has_module(pg_temp.i('school'), 'school.photos'), 'it is off at the start');
select ok(public.business_has_module(pg_temp.i('school'), 'school.classes') and public.business_has_module(pg_temp.i('school'), 'school.admissions')
  and public.business_has_module(pg_temp.i('shop'), 'commerce.orders'), 'everything else stays as it was');

set local role anon;
select throws_ok($$select public.claim_list_photo(pg_temp.i('school'), 'marks')$$, '42501', null, 'a visitor cannot ask');
reset role;
set local role authenticated;
select pg_temp.login('owner') \g /dev/null
select is(public.claim_list_photo(pg_temp.i('school'), 'students'), 'off', 'nothing is read before the owner agrees');
select pg_temp.login('admin') \g /dev/null
select throws_ok($$select public.set_module(pg_temp.i('school'), 'school.photos', true)$$, '42501', null, 'an admin cannot agree for the school');
select pg_temp.login('owner') \g /dev/null
select throws_ok($$select public.set_module(pg_temp.i('shop'), 'school.photos', true)$$, '22023', null, 'a shop cannot switch it on');
select lives_ok($$select public.set_module(pg_temp.i('school'), 'school.photos', true)$$, 'the owner agrees');
select is(public.claim_list_photo(pg_temp.i('school'), 'students'), 'ok', 'the owner reads students');
select is(public.claim_list_photo(pg_temp.i('shop'), 'students'), 'off', 'not in a shop');
select is(public.claim_list_photo(pg_temp.i('school'), 'fees'), 'role', 'an unknown list is refused');
select pg_temp.login('staff') \g /dev/null
select is(public.claim_list_photo(pg_temp.i('school'), 'students'), 'role', 'a teacher cannot read student lists');
select is(public.claim_list_photo(pg_temp.i('school'), 'staff'), 'role', 'nor staff lists');
select is(public.claim_list_photo(pg_temp.i('school'), 'marks'), 'ok', 'a teacher reads marks');
select is(public.claim_list_photo(pg_temp.i('school'), 'attendance'), 'ok', 'and the register');
select pg_temp.login('other') \g /dev/null
select is(public.claim_list_photo(pg_temp.i('school'), 'marks'), 'role', 'another person gets nothing');
reset role;
insert into public.ai_usage (business_id, user_id, kind) select pg_temp.i('school'), pg_temp.i('owner'), 'list_photo' from generate_series(1, 57);
set local role authenticated;
select pg_temp.login('staff') \g /dev/null
select is(public.claim_list_photo(pg_temp.i('school'), 'marks'), 'limit', 'the 61st photo of a day is refused');
select pg_temp.login('owner') \g /dev/null
select lives_ok($$select public.set_module(pg_temp.i('school'), 'school.photos', false)$$, 'the owner can change their mind');
select is(public.claim_list_photo(pg_temp.i('school'), 'students'), 'off', 'and it stops at once');
reset role;
select * from finish();
rollback;
