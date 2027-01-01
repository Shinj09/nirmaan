-- The faster reads (0029) must show every person exactly what the plain rules show.
begin;
select plan(9);

create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','admin','lead','subject','plain','gone','parent','teacherparent','oldparent','stranger','owner2',
  'school','school2','plead','psubject','pplain','ptp','kid1','kid2','kid3','c1','c2','staffroom','t1','t2','f1','f2','f3','other']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
grant select on ids to authenticated;

insert into auth.users (id, email) select id, k || '@fast.test' from ids
where k in ('owner','admin','lead','subject','plain','gone','parent','teacherparent','oldparent','stranger','owner2');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('school'), pg_temp.i('owner'), 'Fast', 'fast-one', 'school'), (pg_temp.i('school2'), pg_temp.i('owner2'), 'Other', 'fast-two', 'school');
insert into public.memberships (business_id, user_id, role) values
  (pg_temp.i('school'), pg_temp.i('admin'), 'admin'), (pg_temp.i('school'), pg_temp.i('lead'), 'staff'), (pg_temp.i('school'), pg_temp.i('subject'), 'staff'),
  (pg_temp.i('school'), pg_temp.i('plain'), 'staff'), (pg_temp.i('school'), pg_temp.i('teacherparent'), 'staff'), (pg_temp.i('school'), pg_temp.i('gone'), 'staff')
on conflict do nothing;
insert into public.people (id, business_id, kind, full_name, user_id) values
  (pg_temp.i('plead'), pg_temp.i('school'), 'staff', 'Lead', pg_temp.i('lead')), (pg_temp.i('psubject'), pg_temp.i('school'), 'staff', 'Subject', pg_temp.i('subject')),
  (pg_temp.i('pplain'), pg_temp.i('school'), 'staff', 'Plain', pg_temp.i('plain')), (pg_temp.i('ptp'), pg_temp.i('school'), 'staff', 'Both', pg_temp.i('teacherparent'));
insert into public.classes (id, business_id, name, section, class_teacher_id) values
  (pg_temp.i('c1'), pg_temp.i('school'), 'Class 1', 'A', pg_temp.i('plead')), (pg_temp.i('c2'), pg_temp.i('school'), 'Class 1', 'B', pg_temp.i('ptp'));
insert into public.subjects (business_id, class_id, name, teacher_id) values (pg_temp.i('school'), pg_temp.i('c1'), 'Maths', pg_temp.i('psubject'));
insert into public.people (id, business_id, kind, full_name, class_name, section, active) values
  (pg_temp.i('kid1'), pg_temp.i('school'), 'student', 'Kid 1', 'Class 1', 'A', true), (pg_temp.i('kid2'), pg_temp.i('school'), 'student', 'Kid 2', 'Class 1', 'A', true),
  (pg_temp.i('kid3'), pg_temp.i('school'), 'student', 'Kid 3', 'Class 1', 'B', false);
insert into public.guardian_links (business_id, person_id, user_id) values
  (pg_temp.i('school'), pg_temp.i('kid1'), pg_temp.i('parent')), (pg_temp.i('school'), pg_temp.i('kid2'), pg_temp.i('teacherparent')), (pg_temp.i('school'), pg_temp.i('kid3'), pg_temp.i('oldparent'));
delete from public.chat_threads where business_id in (pg_temp.i('school'), pg_temp.i('school2'));
insert into public.chat_threads (id, business_id, kind, class_id, person_id, guardian_id, last_message_at) values
  (pg_temp.i('staffroom'), pg_temp.i('school'), 'staff', null, null, null, now()), (pg_temp.i('other'), pg_temp.i('school2'), 'staff', null, null, null, now()),
  (pg_temp.i('t1'), pg_temp.i('school'), 'class', pg_temp.i('c1'), null, null, now()), (pg_temp.i('t2'), pg_temp.i('school'), 'class', pg_temp.i('c2'), null, null, now()),
  (pg_temp.i('f1'), pg_temp.i('school'), 'family', null, pg_temp.i('kid1'), pg_temp.i('parent'), now()), (pg_temp.i('f2'), pg_temp.i('school'), 'family', null, pg_temp.i('kid2'), pg_temp.i('teacherparent'), now()),
  (pg_temp.i('f3'), pg_temp.i('school'), 'family', null, pg_temp.i('kid3'), pg_temp.i('oldparent'), now());
-- Messages are placed directly here: who may write is tested with the chats.
alter table public.chat_messages disable trigger user;
insert into public.chat_messages (thread_id, business_id, sender_id, sender_kind, body)
select t.id, t.business_id, s.id, 'school', 'Hello' from public.chat_threads t, ids s
where t.business_id in (pg_temp.i('school'), pg_temp.i('school2')) and s.k in ('owner', 'lead', 'teacherparent');
insert into public.chat_reads (thread_id, user_id, last_read_at) values (pg_temp.i('t1'), pg_temp.i('admin'), now() + interval '1 minute');
delete from public.memberships where user_id = pg_temp.i('gone');
insert into public.products (business_id, name, price) values (pg_temp.i('school'), 'Book', 100), (pg_temp.i('school2'), 'Pen', 20);
insert into public.attendance (business_id, person_id, day, status) values (pg_temp.i('school'), pg_temp.i('kid1'), current_date, 'present');

-- For each person: the quick answer next to the slow one, worked out rule by rule.
create temp table answers (who text, what text, quick text, plain text);
do $$
declare p record; b uuid; t text; q text; s text;
begin
  for p in select k, id from ids where k in ('owner','admin','lead','subject','plain','gone','parent','teacherparent','oldparent','stranger','owner2') loop
    perform set_config('request.jwt.claims', json_build_object('sub', p.id, 'role', 'authenticated')::text, true);
    foreach b in array array[pg_temp.i('school'), pg_temp.i('school2')] loop
      insert into answers select p.k, 'access', (select string_agg(o.thread_id || o.access || o.unread, ',' order by o.thread_id) from public.chat_threads_open(b) o),
        case when public.is_member(b) then (select string_agg(x.id || public.chat_access(x.id) || public.chat_unread(x.id), ',' order by x.id)
                                            from public.chat_threads x where x.business_id = b and public.chat_access(x.id) <> 'none') end;
      insert into answers select p.k, 'unread', public.chat_unread_total(b)::text,
        (select coalesce(sum(public.chat_unread(x.id)), 0)::text from public.chat_threads x where x.business_id = b and public.is_member(b) and public.chat_access(x.id) <> 'none');
    end loop;
    foreach t in array array['products', 'people', 'attendance'] loop
      execute format('select string_agg(id::text, '','' order by id) from public.%I where business_id in ($1, $2) and public.is_member(business_id)', t) into s using pg_temp.i('school'), pg_temp.i('school2');
      set local role authenticated;
      execute format('select string_agg(id::text, '','' order by id) from public.%I where business_id in ($1, $2)', t) into q using pg_temp.i('school'), pg_temp.i('school2');
      reset role;
      insert into answers values (p.k, t, q, s);
    end loop;
  end loop;
end $$;

select is((select count(*)::int from answers), 77, 'eleven kinds of people were compared');
select is((select string_agg(who || ' ' || what, ', ') from answers where quick is distinct from plain), null, 'the quick answer is the plain answer for everyone');
select ok((select count(distinct quick) from answers where what = 'access') >= 5, 'the people in this test do see different conversations');
select ok((select bool_and(quick is null or quick = '0') from answers where who in ('stranger', 'gone', 'parent', 'oldparent')), 'strangers, former staff and parents see nothing of the team');
select ok((select quick like '%read%' from answers where who = 'owner' and what = 'access' and quick is not null), 'the conversation about a former student is read only for the office');
select is((select count(*)::int from pg_policies where schemaname = 'public' and qual like '%my_business_ids%'), 15, 'fifteen lists use the quick member check');
select ok(not has_function_privilege('authenticated', 'public.chat_threads_open(uuid)', 'execute'), 'users cannot call the conversation helper');
select ok(not has_function_privilege('anon', 'public.my_business_ids()', 'execute'), 'visitors cannot call the member helper');

set local role anon;
select throws_ok('select count(*) from public.products', '42501', null, 'a visitor still cannot read the tables');
reset role;
select * from finish();
rollback;
