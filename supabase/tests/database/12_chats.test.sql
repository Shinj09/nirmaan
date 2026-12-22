-- Chats: staff room, class chats and private guardian conversations. Who can read, write, delete and hide.
-- All people and the school below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('c1000000-0000-0000-0000-000000000001', 'ch-owner@test.invalid', '{"full_name":"Test Owner"}'),
  ('c1000000-0000-0000-0000-000000000002', 'ch-classteacher@test.invalid', '{"full_name":"Test Class Teacher"}'),
  ('c1000000-0000-0000-0000-000000000003', 'ch-maths@test.invalid', '{"full_name":"Test Maths Teacher"}'),
  ('c1000000-0000-0000-0000-000000000004', 'ch-other@test.invalid', '{"full_name":"Test Other Teacher"}'),
  ('c1000000-0000-0000-0000-000000000005', 'ch-mother@test.invalid', '{"full_name":"Test Mother"}'),
  ('c1000000-0000-0000-0000-000000000006', 'ch-father@test.invalid', '{"full_name":"Test Father"}'),
  ('c1000000-0000-0000-0000-000000000007', 'ch-outsider@test.invalid', '{"full_name":"Test Outsider"}');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 'Test Chat School', 'test-chat-school', 'school');
insert into public.memberships (business_id, user_id, role) values
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'staff'),
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', 'staff'),
  ('c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000004', 'staff');
insert into public.people (id, business_id, kind, full_name, class_name, section, roll_no, user_id) values
  ('c3000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000001', 'staff', 'Test Class Teacher', '', '', '', 'c1000000-0000-0000-0000-000000000002'),
  ('c3000000-0000-0000-0000-000000000003', 'c2000000-0000-0000-0000-000000000001', 'staff', 'Test Maths Teacher', '', '', '', 'c1000000-0000-0000-0000-000000000003'),
  ('c3000000-0000-0000-0000-000000000004', 'c2000000-0000-0000-0000-000000000001', 'staff', 'Test Other Teacher', '', '', '', 'c1000000-0000-0000-0000-000000000004'),
  ('c3000000-0000-0000-0000-000000000011', 'c2000000-0000-0000-0000-000000000001', 'student', 'Test Child', 'Grade 4', 'A', '1', null),
  ('c3000000-0000-0000-0000-000000000012', 'c2000000-0000-0000-0000-000000000001', 'student', 'Test Classmate', 'Grade 4', 'A', '2', null);
insert into public.classes (id, business_id, name, section, class_teacher_id) values
  ('c4000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'Grade 4', 'A', 'c3000000-0000-0000-0000-000000000002'),
  ('c4000000-0000-0000-0000-000000000002', 'c2000000-0000-0000-0000-000000000001', 'Grade 5', '', 'c3000000-0000-0000-0000-000000000004');
insert into public.subjects (id, business_id, class_id, name, teacher_id) values
  ('c5000000-0000-0000-0000-000000000001', 'c2000000-0000-0000-0000-000000000001', 'c4000000-0000-0000-0000-000000000001', 'Maths', 'c3000000-0000-0000-0000-000000000003');
insert into public.guardian_links (business_id, person_id, user_id, relation) values
  ('c2000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000011', 'c1000000-0000-0000-0000-000000000005', 'Mother'),
  ('c2000000-0000-0000-0000-000000000001', 'c3000000-0000-0000-0000-000000000012', 'c1000000-0000-0000-0000-000000000006', 'Father');

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(n text) returns uuid language sql as $$ select id from ids where name = n $$;

select ok((select exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_messages')),
  'chat messages are sent live');
select is((select public from storage.buckets where id = 'chat-photos'), false, 'the photo bucket is private');

set local role anon;
select throws_ok($$select * from public.chat_inbox('c2000000-0000-0000-0000-000000000001')$$, '42501', null, 'visitors cannot list chats');
select throws_ok($$select count(*) from public.chat_messages$$, '42501', null, 'nor read messages');

set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000007';
select throws_ok($$select public.open_staff_room('c2000000-0000-0000-0000-000000000001')$$, '42501', null, 'outsiders cannot open the staff room');

-- Owner: sees the staff room and every class chat.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where kind = 'class'), 2, 'the owner sees every class chat');
insert into ids select 'staff', thread_id from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where kind = 'staff';
insert into ids select 'class4', thread_id from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where class_id = 'c4000000-0000-0000-0000-000000000001';
insert into public.chat_messages (thread_id, body) values (pg_temp.id('staff'), '  Staff meeting at 3  ');
select is((select body || ' / ' || sender_name from public.chat_messages where thread_id = pg_temp.id('staff')),
  'Staff meeting at 3 / Test Owner', 'a message is saved trimmed, with the sender''s name');

-- A teacher who does not teach Grade 4 A.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where kind = 'class'), 1, 'a teacher sees only the class chats they teach in');
select is((select count(*)::int from public.chat_messages where thread_id = pg_temp.id('staff')), 1, 'every team member reads the staff room');
select throws_ok($$insert into public.chat_messages (thread_id, body) values (pg_temp.id('class4'), 'hi')$$, '42501', null, 'and cannot write in another class''s chat');
select throws_ok($$select public.open_class_chat('c4000000-0000-0000-0000-000000000001')$$, '42501', null, 'nor open it');

-- The Grade 4 A maths teacher is in its class chat.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000003';
select is((select thread_id from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where kind = 'class'), pg_temp.id('class4'), 'a subject teacher is in that class''s chat');
select lives_ok($$insert into public.chat_messages (thread_id, body) values (pg_temp.id('class4'), 'Maths test on Friday')$$, 'and can write there');

-- The mother: only her own conversation with the school.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000005';
select throws_ok($$select public.open_staff_room('c2000000-0000-0000-0000-000000000001')$$, '42501', null, 'a guardian cannot open the staff room');
select is((select count(*)::int from public.chat_messages), 0, 'a guardian reads no staff or class messages');
insert into ids values ('family', public.open_family_chat('c3000000-0000-0000-0000-000000000011'));
select is(public.open_family_chat('c3000000-0000-0000-0000-000000000011'), pg_temp.id('family'), 'opening it again gives the same conversation');
with x as (insert into public.chat_messages (thread_id, body) values (pg_temp.id('family'), 'Aarav was sick yesterday') returning id)
  insert into ids select 'mother1', id from x;
select is((select sender_kind || ' / ' || sender_role || ' / ' || sender_name from public.chat_messages where id = pg_temp.id('mother1')),
  'guardian / Mother / Test Mother', 'her message is marked as from the guardian');
select throws_ok($$select public.open_family_chat('c3000000-0000-0000-0000-000000000012')$$, '42501', null, 'she cannot open a conversation about another child');
select throws_ok($$insert into public.chat_messages (thread_id, body, created_at) values (pg_temp.id('family'), 'x', now() - interval '1 day')$$,
  '42501', null, 'nobody can set the time of a message');
select throws_ok($$insert into public.chat_messages (thread_id, body, sender_id) values (pg_temp.id('family'), 'x', 'c1000000-0000-0000-0000-000000000002')$$,
  '42501', null, 'or pretend to be someone else');
select throws_ok($$update public.chat_messages set body = 'changed' where id = pg_temp.id('mother1')$$, '42501', null, 'messages cannot be edited');

-- Another parent cannot see it.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000006';
select is((select count(*)::int from public.chat_messages where thread_id = pg_temp.id('family')), 0, 'another parent cannot read it');
select throws_ok($$insert into public.chat_messages (thread_id, body) values (pg_temp.id('family'), 'hello')$$, '42501', null, 'or write in it');
select throws_ok($$select public.open_family_chat('c3000000-0000-0000-0000-000000000011')$$, '42501', null, 'or open one about that child');

-- The class teacher sees it, reads it and replies.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000002';
select is((select unread from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where thread_id = pg_temp.id('family')), 1, 'the class teacher sees the new message');
select is((select subtitle from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where thread_id = pg_temp.id('family')),
  'Mother of Test Child · Grade 4 A', 'with who it is about');
select lives_ok($$select public.mark_chat_read(pg_temp.id('family'))$$, 'and can mark it read');
select is((select unread from public.chat_inbox('c2000000-0000-0000-0000-000000000001') where thread_id = pg_temp.id('family')), 0, 'then it is no longer unread');
with x as (insert into public.chat_messages (thread_id, body) values (pg_temp.id('family'), 'Thank you, I hope he is better') returning id)
  insert into ids select 'teacher1', id from x;
select is((select sender_role from public.chat_messages where id = pg_temp.id('teacher1')), 'Class teacher', 'the reply says it is from the class teacher');
select is((select count(*)::int from public.chat_family_contacts('c2000000-0000-0000-0000-000000000001')), 2, 'the class teacher can start a conversation with the class''s guardians');

-- A subject teacher does not see family conversations.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.chat_messages where thread_id = pg_temp.id('family')), 0, 'a subject teacher does not read family conversations');
select is((select count(*)::int from public.chat_family_contacts('c2000000-0000-0000-0000-000000000001')), 0, 'nor see the guardians');
select throws_ok($$select public.open_family_chat('c3000000-0000-0000-0000-000000000011', 'c1000000-0000-0000-0000-000000000005')$$, '42501', null, 'nor start one');

-- The owner reads everything.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.chat_messages where thread_id = pg_temp.id('family')), 2, 'the owner reads family conversations');
select is(public.chat_unread_total('c2000000-0000-0000-0000-000000000001'), 3, 'and sees 3 unread messages in total');
select is((select title from public.chat_inbox('c2000000-0000-0000-0000-000000000001') limit 1), 'Staff room', 'the staff room is listed first');

-- Deleting: own messages only, within 10 minutes.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000005';
select throws_ok($$select public.delete_chat_message(pg_temp.id('teacher1'))$$, '42501', null, 'a guardian cannot delete the teacher''s message');
select is(public.delete_chat_message(pg_temp.id('mother1')), null, 'she deletes her own message');
select is((select body || '|' || (deleted_at is not null)::text from public.chat_messages where id = pg_temp.id('mother1')), '|true', 'its text is gone and it shows as deleted');
with x as (insert into public.chat_messages (thread_id, body) values (pg_temp.id('family'), 'Older message') returning id)
  insert into ids select 'mother2', id from x;
reset role;
update public.chat_messages set created_at = now() - interval '11 minutes' where id = pg_temp.id('mother2');
set local role authenticated;
select throws_ok($$select public.delete_chat_message(pg_temp.id('mother2'))$$, '22023', null, 'after 10 minutes a message stays');

-- Hiding: owner/admins only. Hidden messages are kept, and only owner/admins see them.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000002';
select throws_ok($$select public.hide_chat_message(pg_temp.id('mother2'))$$, '42501', null, 'a teacher cannot hide messages');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000001';
select lives_ok($$select public.hide_chat_message(pg_temp.id('teacher1'))$$, 'the owner hides a message');
select isnt((select hidden_at from public.chat_messages where id = pg_temp.id('teacher1')), null, 'the owner still sees it, marked hidden');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000005';
select is((select count(*)::int from public.chat_messages where id = pg_temp.id('teacher1')), 0, 'the guardian no longer sees it');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.chat_messages where id = pg_temp.id('teacher1')), 0, 'nor does its sender');
select throws_ok($$select public.delete_chat_message(pg_temp.id('teacher1'))$$, '22023', null, 'and its sender cannot wipe it: it is kept as a record');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000001';
select lives_ok($$select public.hide_chat_message(pg_temp.id('teacher1'), false)$$, 'the owner can show it again');

-- Photos.
reset role;
insert into ids values ('photo', gen_random_uuid()), ('photo2', gen_random_uuid()), ('photo3', gen_random_uuid());
insert into storage.objects (bucket_id, name, owner_id) values
  ('chat-photos', pg_temp.id('family') || '/' || pg_temp.id('photo') || '.jpg', 'c1000000-0000-0000-0000-000000000005'),
  ('chat-photos', pg_temp.id('family') || '/' || pg_temp.id('photo2') || '.jpg', 'c1000000-0000-0000-0000-000000000002');
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000005';
select is(public.chat_can_upload(pg_temp.id('family') || '/' || pg_temp.id('photo3') || '.jpg'), true, 'a guardian can upload into her conversation');
select is(public.chat_can_upload(pg_temp.id('class4') || '/' || pg_temp.id('photo3') || '.jpg'), false, 'but not into a class chat');
select is(public.chat_can_upload('../' || pg_temp.id('photo3') || '.jpg'), false, 'and odd file names are refused');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('chat-photos', %L, %L)$$,
  pg_temp.id('class4') || '/' || pg_temp.id('photo3') || '.jpg', 'c1000000-0000-0000-0000-000000000005'), '42501', null, 'the storage rule refuses the upload');
select lives_ok(format($$insert into public.chat_messages (thread_id, body, photo_path) values (%L, '', %L)$$,
  pg_temp.id('family'), pg_temp.id('family') || '/' || pg_temp.id('photo') || '.jpg'), 'she sends a photo she uploaded');
select throws_ok(format($$insert into public.chat_messages (thread_id, body, photo_path) values (%L, 'again', %L)$$,
  pg_temp.id('family'), pg_temp.id('family') || '/' || pg_temp.id('photo') || '.jpg'), '42501', null, 'a photo is used only once');
select throws_ok(format($$insert into public.chat_messages (thread_id, body, photo_path) values (%L, 'not mine', %L)$$,
  pg_temp.id('family'), pg_temp.id('family') || '/' || pg_temp.id('photo2') || '.jpg'), '42501', null, 'and only her own uploads');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000002';
select is(public.chat_can_view_photo(pg_temp.id('family') || '/' || pg_temp.id('photo') || '.jpg'), true, 'the class teacher can open the photo');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000003';
select is(public.chat_can_view_photo(pg_temp.id('family') || '/' || pg_temp.id('photo') || '.jpg'), false, 'a subject teacher cannot');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000006';
select is(public.chat_can_view_photo(pg_temp.id('family') || '/' || pg_temp.id('photo') || '.jpg'), false, 'nor another parent');
select is((select count(*)::int from storage.objects where bucket_id = 'chat-photos'), 0, 'another parent sees no chat files at all');

-- Sending too fast.
reset role;
alter table public.chat_messages disable trigger chat_message_checks;
insert into public.chat_messages (thread_id, business_id, sender_id, body)
  select pg_temp.id('family'), 'c2000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000005', 'spam ' || g from generate_series(1, 20) g;
alter table public.chat_messages enable trigger chat_message_checks;
set local role authenticated;
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000005';
select throws_ok($$insert into public.chat_messages (thread_id, body) values (pg_temp.id('family'), 'one more')$$, '54000', null, 'more than 20 messages a minute are refused');

-- When the guardian is disconnected, the school keeps the record but she loses access.
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000001';
delete from public.guardian_links where user_id = 'c1000000-0000-0000-0000-000000000005';
select is(public.chat_access(pg_temp.id('family')), 'read', 'the school can still read it but no longer write');
set local request.jwt.claim.sub = 'c1000000-0000-0000-0000-000000000005';
select is((select count(*)::int from public.chat_messages where thread_id = pg_temp.id('family')), 0, 'the disconnected guardian sees nothing');
select throws_ok($$select public.open_family_chat('c3000000-0000-0000-0000-000000000011')$$, '42501', null, 'and cannot open it again');

select * from finish();
rollback;
