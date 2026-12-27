-- "Delete my account" (0030) removes the right person's data, all of it, and nobody else's.
begin;
select plan(18);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','teacher','parent','other','school','shop','kid','staffrow','room','family']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
grant select on ids to authenticated, service_role;
insert into auth.users (id, email) select id, k || '@del.test' from ids where k in ('owner','teacher','parent','other');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('school'), pg_temp.i('owner'), 'Del School', 'del-school', 'school'), (pg_temp.i('shop'), pg_temp.i('other'), 'Other shop', 'del-shop', 'shop');
insert into public.memberships (business_id, user_id, role) values (pg_temp.i('school'), pg_temp.i('teacher'), 'staff');
insert into public.people (id, business_id, kind, full_name, user_id) values
  (pg_temp.i('kid'), pg_temp.i('school'), 'student', 'Kid', null), (pg_temp.i('staffrow'), pg_temp.i('school'), 'staff', 'Teacher', pg_temp.i('teacher'));
insert into public.guardian_links (business_id, person_id, user_id) values (pg_temp.i('school'), pg_temp.i('kid'), pg_temp.i('parent'));
insert into public.fee_bills (business_id, person_id, bill_no, period) values (pg_temp.i('school'), pg_temp.i('kid'), 1, 'Poush');
insert into public.fee_payments (business_id, person_id, receipt_no, amount, method, paid_on, received_by) values (pg_temp.i('school'), pg_temp.i('kid'), 1, 100, 'cash', current_date, pg_temp.i('teacher'));
insert into public.orders (business_id, customer_name, customer_phone, delivery_address, total) values (pg_temp.i('school'), 'A', '9800000001', 'Here', 10), (pg_temp.i('shop'), 'B', '9800000002', 'There', 20);
delete from public.chat_threads where business_id = pg_temp.i('school');
insert into public.chat_threads (id, business_id, kind, person_id, guardian_id) values (pg_temp.i('room'), pg_temp.i('school'), 'staff', null, null), (pg_temp.i('family'), pg_temp.i('school'), 'family', pg_temp.i('kid'), pg_temp.i('parent'));
alter table public.chat_messages disable trigger user;
insert into public.chat_messages (thread_id, business_id, sender_id, sender_kind, body) values
  (pg_temp.i('room'), pg_temp.i('school'), pg_temp.i('teacher'), 'school', 'From teacher'), (pg_temp.i('room'), pg_temp.i('school'), pg_temp.i('owner'), 'school', 'From owner'),
  (pg_temp.i('family'), pg_temp.i('school'), pg_temp.i('parent'), 'guardian', 'From parent'), (pg_temp.i('family'), pg_temp.i('school'), pg_temp.i('teacher'), 'school', 'To parent');
insert into storage.objects (bucket_id, name, owner_id) values
  ('business-media', pg_temp.i('school') || '/a.jpg', pg_temp.i('teacher')::text), ('staff-photos', pg_temp.i('school') || '/b.jpg', pg_temp.i('owner')::text),
  ('chat-photos', pg_temp.i('family') || '/c.jpg', pg_temp.i('parent')::text), ('business-media', pg_temp.i('shop') || '/d.jpg', pg_temp.i('other')::text);

select ok(not has_function_privilege('authenticated', 'public.delete_account_data(uuid)', 'execute'), 'a user cannot call the deletion directly');
select ok(not has_function_privilege('anon', 'public.delete_account_data(uuid)', 'execute'), 'a visitor cannot call the deletion');
select ok(not has_function_privilege('authenticated', 'public.account_files(uuid)', 'execute'), 'a user cannot list files of an account');
select ok(not has_function_privilege('anon', 'public.account_summary()', 'execute'), 'a visitor has no summary');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = 'owner'), 'role', 'authenticated')::text, true) \g /dev/null
select is(public.account_summary() #>> '{owned,0,students}', '1', 'the owner is told how many students go');
select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = 'teacher'), 'role', 'authenticated')::text, true) \g /dev/null
select is(public.account_summary() ->> 'owned', '[]', 'a teacher owns nothing');
select is(public.account_summary() ->> 'teams', '["Del School"]', 'a teacher sees the team they leave');
reset role;

select is((select count(*)::int from public.account_files(pg_temp.i('owner'))), 3, 'the owner''s files: the school''s photos, staff photos and chat photos');
select is((select array_agg(name) from public.account_files(pg_temp.i('parent'))), array[pg_temp.i('family') || '/c.jpg'], 'the parent''s files: only the photo they sent');
select is((select count(*)::int from public.account_files(pg_temp.i('teacher'))), 0, 'a school photo the teacher uploaded stays with the school');

select throws_ok('select public.delete_account_data(gen_random_uuid())', 'P0002', null, 'an unknown account is refused');
select public.delete_account_data(pg_temp.i('parent')) \g /dev/null
select is((select count(*)::int from public.guardian_links) + (select count(*)::int from public.chat_messages where body = 'From parent'), 0, 'the parent''s link and messages are gone');
select is((select count(*)::int from public.people where id = pg_temp.i('kid')) + (select count(*)::int from public.fee_payments where person_id = pg_temp.i('kid')), 2, 'the school keeps its student and the receipt');
select public.delete_account_data(pg_temp.i('teacher')) \g /dev/null
select is((select count(*)::int from public.chat_messages where sender_id is null), 0, 'no message of a deleted person stays behind');
select is((select user_id from public.people where id = pg_temp.i('staffrow')), null, 'the school''s staff list stays, without the login');
select public.delete_account_data(pg_temp.i('owner')) \g /dev/null
select is((select count(*)::int from public.people where business_id = pg_temp.i('school')) + (select count(*)::int from public.orders where business_id = pg_temp.i('school'))
        + (select count(*)::int from public.fee_bills where business_id = pg_temp.i('school')) + (select count(*)::int from public.chat_threads where business_id = pg_temp.i('school')), 0, 'the owner''s school is gone with all its records');
select is((select array_agg(email::text) from auth.users where email like '%@del.test'), array['other@del.test'], 'only the other person is left');
select is((select count(*)::int from public.orders where business_id = pg_temp.i('shop')), 1, 'the other shop is untouched');
select * from finish();
rollback;
