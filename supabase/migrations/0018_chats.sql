-- Chats for schools: a staff room, one staff chat per class, and a private conversation between
-- each guardian and the school about their child.
--
-- Who can read and write (founder decisions, 2026-12-22):
--   staff room  : every team member of the school.
--   class chat  : owner/admins, the class teacher, and the teachers of that class's subjects.
--   family chat : one per guardian and child: that guardian, the child's class teacher, and owner/admins.
--                 Other teachers and other parents never see it. There are no parent groups.
--   A sender can delete their own message for 10 minutes: its text and photo are removed. After that it
--   stays as a record. Owner/admins can hide any message: it is kept, and shown only to owner/admins.
--   Photos go to the private 'chat-photos' bucket. Only people who can read the message can open them.
-- One function, chat_access(), decides all of this; the table rules, live updates and photo rules use it.

create table if not exists public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('staff', 'class', 'family')),
  class_id uuid,
  person_id uuid,
  guardian_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz,
  check ((kind = 'class') = (class_id is not null)),
  check ((kind = 'family') = (person_id is not null)),
  foreign key (class_id, business_id) references public.classes(id, business_id) on delete cascade,
  foreign key (person_id, business_id) references public.people(id, business_id) on delete cascade
);
create unique index if not exists chat_threads_staff_uniq on public.chat_threads(business_id) where kind = 'staff';
create unique index if not exists chat_threads_class_uniq on public.chat_threads(class_id) where kind = 'class';
create unique index if not exists chat_threads_family_uniq on public.chat_threads(person_id, guardian_id) where kind = 'family';
create index if not exists chat_threads_business_idx on public.chat_threads(business_id, last_message_at desc);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  sender_id uuid default auth.uid() references auth.users(id) on delete set null,
  sender_name text not null default '',
  sender_role text not null default '',
  sender_kind text not null default 'school' check (sender_kind in ('school', 'guardian')),
  body text not null default '' check (char_length(body) <= 2000),
  photo_path text check (photo_path is null or char_length(photo_path) <= 200),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  hidden_at timestamptz,
  hidden_by uuid references auth.users(id) on delete set null,
  check (deleted_at is not null or char_length(btrim(body)) > 0 or photo_path is not null)
);
create index if not exists chat_messages_thread_idx on public.chat_messages(thread_id, created_at desc);
create index if not exists chat_messages_sender_idx on public.chat_messages(sender_id, created_at desc);
create index if not exists chat_messages_photo_idx on public.chat_messages(photo_path) where photo_path is not null;

create table if not exists public.chat_reads (
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;

-- True when the caller teaches in this class: its class teacher, or the teacher of one of its subjects.
create or replace function public.teaches_class(cid uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.classes c
    where c.id = cid and public.my_person_id(c.business_id) is not null
      and (c.class_teacher_id = public.my_person_id(c.business_id)
           or exists (select 1 from public.subjects s where s.class_id = c.id and s.teacher_id = public.my_person_id(c.business_id)))
  );
$$;

-- 'post', 'read' or 'none': what the caller may do in this conversation.
create or replace function public.chat_access(tid uuid)
returns text language plpgsql security definer set search_path = public stable as $$
declare
  t public.chat_threads;
  cid uuid;
begin
  select * into t from public.chat_threads x where x.id = tid;
  if t.id is null or auth.uid() is null then
    return 'none';
  end if;
  if t.kind = 'staff' then
    return case when public.is_member(t.business_id) then 'post' else 'none' end;
  end if;
  if t.kind = 'class' then
    return case when public.is_admin(t.business_id) or public.teaches_class(t.class_id) then 'post' else 'none' end;
  end if;
  -- A family conversation.
  if t.guardian_id = auth.uid() then
    return case when public.is_guardian_of(t.person_id) then 'post' else 'none' end;
  end if;
  cid := public.child_class_id(t.person_id);
  if public.is_admin(t.business_id) or (cid is not null and public.leads_class(cid)) then
    -- The school keeps the record. It can write only while the guardian is still connected to a current student.
    return case when exists (
      select 1 from public.guardian_links l join public.people p on p.id = l.person_id
      where l.person_id = t.person_id and l.user_id = t.guardian_id and p.active and p.kind = 'student'
    ) then 'post' else 'read' end;
  end if;
  return 'none';
end; $$;

-- Unread messages for the caller in one conversation (for the lists below; not callable directly).
create or replace function public.chat_unread(tid uuid)
returns int language sql security definer set search_path = public stable as $$
  select count(*)::int from public.chat_messages m
  where m.thread_id = tid and m.sender_id is distinct from auth.uid() and m.deleted_at is null and m.hidden_at is null
    and m.created_at > coalesce((select r.last_read_at from public.chat_reads r where r.thread_id = tid and r.user_id = auth.uid()),
                                '-infinity'::timestamptz);
$$;

drop policy if exists chat_threads_select on public.chat_threads;
drop policy if exists chat_messages_select on public.chat_messages;
drop policy if exists chat_messages_insert on public.chat_messages;
create policy chat_threads_select on public.chat_threads for select to authenticated
  using (public.chat_access(id) <> 'none');
create policy chat_messages_select on public.chat_messages for select to authenticated
  using (public.chat_access(thread_id) <> 'none' and (hidden_at is null or public.is_admin(business_id)));
create policy chat_messages_insert on public.chat_messages for insert to authenticated
  with check (sender_id = auth.uid() and public.chat_access(thread_id) = 'post');

revoke all on public.chat_threads, public.chat_messages, public.chat_reads from public, anon, authenticated;
grant select on public.chat_threads to authenticated;
grant select on public.chat_messages to authenticated;
-- Only these three can be sent; the trigger below fills in the rest (sender, time, school, names).
grant insert (thread_id, body, photo_path) on public.chat_messages to authenticated;
-- chat_reads: only through mark_chat_read().

-- Before a message is saved: who sent it, when, from which school, and checks on photos and flooding.
create or replace function public.chat_message_checks()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  t public.chat_threads;
  cid uuid;
begin
  select * into t from public.chat_threads x where x.id = new.thread_id;
  if t.id is null or public.chat_access(t.id) <> 'post' then
    raise exception 'You cannot write in this conversation.' using errcode = '42501';
  end if;
  new.business_id := t.business_id;
  new.sender_id := auth.uid();
  new.created_at := now();
  new.deleted_at := null;
  new.hidden_at := null;
  new.hidden_by := null;
  new.body := btrim(coalesce(new.body, ''));

  if t.kind = 'family' and t.guardian_id = auth.uid() then
    new.sender_kind := 'guardian';
    new.sender_name := coalesce(nullif(btrim((select u.raw_user_meta_data ->> 'full_name' from auth.users u where u.id = auth.uid())), ''), 'Guardian');
    new.sender_role := coalesce(nullif((select l.relation from public.guardian_links l where l.person_id = t.person_id and l.user_id = auth.uid()), ''), 'Guardian');
  else
    new.sender_kind := 'school';
    new.sender_name := coalesce(
      (select p.full_name from public.people p where p.business_id = t.business_id and p.user_id = auth.uid() and p.kind = 'staff' limit 1),
      nullif(btrim((select u.raw_user_meta_data ->> 'full_name' from auth.users u where u.id = auth.uid())), ''),
      'School team');
    new.sender_role := '';
    if t.kind = 'family' then
      cid := public.child_class_id(t.person_id);
      new.sender_role := case when cid is not null and public.leads_class(cid) then 'Class teacher' else 'School office' end;
    end if;
  end if;

  -- A photo must be the sender's own upload, stored in this conversation's folder, used once.
  if new.photo_path is not null then
    if new.photo_path !~ ('^' || t.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|webp)$')
       or not exists (select 1 from storage.objects o
                      where o.bucket_id = 'chat-photos' and o.name = new.photo_path and o.owner_id = auth.uid()::text)
       or exists (select 1 from public.chat_messages m where m.photo_path = new.photo_path) then
      raise exception 'That photo cannot be used here. Please attach it again.' using errcode = '42501';
    end if;
  end if;
  if char_length(new.body) = 0 and new.photo_path is null then
    raise exception 'Write a message or add a photo.' using errcode = '22023';
  end if;

  if (select count(*) from public.chat_messages m where m.sender_id = auth.uid() and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'You are sending messages too fast. Please wait a minute.' using errcode = '54000';
  end if;
  if (select count(*) from public.chat_messages m where m.sender_id = auth.uid() and m.created_at > now() - interval '1 day') >= 500 then
    raise exception 'You have sent 500 messages today. Please continue tomorrow.' using errcode = '54000';
  end if;
  return new;
end; $$;
drop trigger if exists chat_message_checks on public.chat_messages;
create trigger chat_message_checks before insert on public.chat_messages
  for each row execute function public.chat_message_checks();

-- Keeps "last message" on the conversation for sorting the lists.
create or replace function public.chat_touch_thread()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.chat_threads set last_message_at = new.created_at where id = new.thread_id;
  return null;
end; $$;
drop trigger if exists chat_touch_thread on public.chat_messages;
create trigger chat_touch_thread after insert on public.chat_messages
  for each row execute function public.chat_touch_thread();

-- The school's staff room, made on first use. Team members only.
create or replace function public.open_staff_room(p_business_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  tid uuid;
begin
  if not public.is_member(p_business_id) then
    raise exception 'Only the school team can use the staff room.' using errcode = '42501';
  end if;
  select x.id into tid from public.chat_threads x where x.business_id = p_business_id and x.kind = 'staff';
  if tid is null then
    insert into public.chat_threads (business_id, kind) values (p_business_id, 'staff') on conflict do nothing returning id into tid;
    if tid is null then
      select x.id into tid from public.chat_threads x where x.business_id = p_business_id and x.kind = 'staff';
    end if;
  end if;
  return tid;
end; $$;

-- A class's staff chat, made on first use. Owner/admins and the teachers of that class.
create or replace function public.open_class_chat(p_class_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  bid uuid;
  tid uuid;
begin
  select c.business_id into bid from public.classes c where c.id = p_class_id;
  if bid is null or not (public.is_admin(bid) or public.teaches_class(p_class_id)) then
    raise exception 'Only the teachers of this class and the office can use its chat.' using errcode = '42501';
  end if;
  select x.id into tid from public.chat_threads x where x.class_id = p_class_id and x.kind = 'class';
  if tid is null then
    insert into public.chat_threads (business_id, kind, class_id) values (bid, 'class', p_class_id) on conflict do nothing returning id into tid;
    if tid is null then
      select x.id into tid from public.chat_threads x where x.class_id = p_class_id and x.kind = 'class';
    end if;
  end if;
  return tid;
end; $$;

-- A guardian's conversation with the school about one child, made on first use.
-- A guardian opens their own (no p_guardian_id). The class teacher or the office opens one with a connected guardian.
create or replace function public.open_family_chat(p_person_id uuid, p_guardian_id uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  g uuid := coalesce(p_guardian_id, auth.uid());
  bid uuid;
  cid uuid;
  tid uuid;
begin
  select p.business_id into bid from public.people p where p.id = p_person_id and p.kind = 'student';
  if bid is null or auth.uid() is null then
    raise exception 'You cannot open this conversation.' using errcode = '42501';
  end if;
  if g = auth.uid() then
    if not public.is_guardian_of(p_person_id) then
      raise exception 'You are not connected to this student.' using errcode = '42501';
    end if;
  else
    cid := public.child_class_id(p_person_id);
    if not (public.is_admin(bid) or (cid is not null and public.leads_class(cid))) then
      raise exception 'Only the class teacher and the office can message this student''s guardians.' using errcode = '42501';
    end if;
    if not exists (select 1 from public.guardian_links l join public.people p on p.id = l.person_id
                   where l.person_id = p_person_id and l.user_id = g and p.active) then
      raise exception 'This guardian is not connected to the student.' using errcode = '42501';
    end if;
  end if;
  select x.id into tid from public.chat_threads x where x.kind = 'family' and x.person_id = p_person_id and x.guardian_id = g;
  if tid is null then
    insert into public.chat_threads (business_id, kind, person_id, guardian_id) values (bid, 'family', p_person_id, g)
      on conflict do nothing returning id into tid;
    if tid is null then
      select x.id into tid from public.chat_threads x where x.kind = 'family' and x.person_id = p_person_id and x.guardian_id = g;
    end if;
  end if;
  return tid;
end; $$;

-- School team: their conversations, staff room first, then newest. Makes the staff room and the class chats
-- they may use on first call. Family conversations show once they have a message.
create or replace function public.chat_inbox(p_business_id uuid)
returns table (thread_id uuid, kind text, title text, subtitle text, class_id uuid, person_id uuid, guardian_id uuid,
               last_message_at timestamptz, unread int, can_post boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_member(p_business_id) then
    raise exception 'Only the school team can see these conversations.' using errcode = '42501';
  end if;
  perform public.open_staff_room(p_business_id);
  insert into public.chat_threads (business_id, kind, class_id)
    select c.business_id, 'class', c.id from public.classes c
    where c.business_id = p_business_id and (public.is_admin(p_business_id) or public.teaches_class(c.id))
    on conflict do nothing;
  return query
    select t.id, t.kind,
      case t.kind when 'staff' then 'Staff room'
                  when 'class' then c.name || case when c.section <> '' then ' ' || c.section else '' end
                  else coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 'Guardian') end,
      case t.kind when 'staff' then 'Everyone in the school team'
                  when 'class' then 'Teachers of this class and the office'
                  else coalesce(nullif(l.relation, ''), 'Guardian') || ' of ' || p.full_name
                       || coalesce(' · ' || nullif(btrim(p.class_name || ' ' || p.section), ''), '') end,
      t.class_id, t.person_id, t.guardian_id, t.last_message_at,
      public.chat_unread(t.id),
      public.chat_access(t.id) = 'post'
    from public.chat_threads t
    left join public.classes c on c.id = t.class_id
    left join public.people p on p.id = t.person_id
    left join auth.users u on u.id = t.guardian_id
    left join public.guardian_links l on l.person_id = t.person_id and l.user_id = t.guardian_id
    where t.business_id = p_business_id
      and (t.kind <> 'family' or t.last_message_at is not null)
      and public.chat_access(t.id) <> 'none'
    order by (t.kind = 'staff') desc, t.last_message_at desc nulls last, 3
    limit 500;
end; $$;

-- School team: the total of unread messages, for the red number on "Messages".
create or replace function public.chat_unread_total(p_business_id uuid)
returns int language sql security definer set search_path = public stable as $$
  select coalesce(sum(public.chat_unread(t.id)), 0)::int
  from public.chat_threads t
  where t.business_id = p_business_id and public.is_member(p_business_id)
    and t.last_message_at is not null and public.chat_access(t.id) <> 'none';
$$;

-- Class teacher / office: guardians they can start a conversation with (names only, never emails).
create or replace function public.chat_family_contacts(p_business_id uuid)
returns table (person_id uuid, student_name text, class_label text, guardian_id uuid, guardian_name text, relation text, thread_id uuid)
language plpgsql security definer set search_path = public stable as $$
#variable_conflict use_column
begin
  if not public.is_member(p_business_id) then
    raise exception 'Only the school team can see this.' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, btrim(p.class_name || ' ' || p.section), l.user_id,
      coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 'Guardian'), l.relation, t.id
    from public.guardian_links l
    join public.people p on p.id = l.person_id and p.active and p.kind = 'student'
    join auth.users u on u.id = l.user_id
    left join public.chat_threads t on t.kind = 'family' and t.person_id = l.person_id and t.guardian_id = l.user_id
    where l.business_id = p_business_id
      and (public.is_admin(p_business_id) or coalesce(public.leads_class(public.child_class_id(p.id)), false))
    order by p.class_name, p.section, p.full_name
    limit 2000;
end; $$;

-- Guardian: their conversations (one per child they have opened), with unread counts.
create or replace function public.my_family_chats()
returns table (person_id uuid, thread_id uuid, unread int)
language sql security definer set search_path = public stable as $$
  select t.person_id, t.id, public.chat_unread(t.id)
  from public.chat_threads t
  where t.kind = 'family' and t.guardian_id = auth.uid() and public.is_guardian_of(t.person_id);
$$;

create or replace function public.mark_chat_read(p_thread_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.chat_access(p_thread_id) = 'none' then
    raise exception 'You cannot open this conversation.' using errcode = '42501';
  end if;
  insert into public.chat_reads (thread_id, user_id, last_read_at) values (p_thread_id, auth.uid(), now())
    on conflict (thread_id, user_id) do update set last_read_at = excluded.last_read_at;
end; $$;

-- The sender removes their own message within 10 minutes. Text and photo are wiped; "deleted" stays visible.
-- Returns the photo's path so the app can remove the file too.
create or replace function public.delete_chat_message(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  m public.chat_messages;
begin
  select * into m from public.chat_messages x where x.id = p_id for update;
  if m.id is null or m.sender_id is distinct from auth.uid() or public.chat_access(m.thread_id) = 'none' then
    raise exception 'You can only delete your own messages.' using errcode = '42501';
  end if;
  if m.deleted_at is not null then
    return null;
  end if;
  if m.hidden_at is not null then
    raise exception 'The school has hidden this message; it is kept as a record.' using errcode = '22023';
  end if;
  if m.created_at < now() - interval '10 minutes' then
    raise exception 'A message can be deleted only in the first 10 minutes.' using errcode = '22023';
  end if;
  update public.chat_messages set body = '', photo_path = null, deleted_at = now() where id = p_id;
  return m.photo_path;
end; $$;

-- Owner/admin: hide or show again any message. Hidden messages are kept and shown only to owner/admins.
create or replace function public.hide_chat_message(p_id uuid, p_hide boolean default true)
returns void language plpgsql security definer set search_path = public as $$
declare
  m public.chat_messages;
begin
  select * into m from public.chat_messages x where x.id = p_id;
  if m.id is null or not public.is_admin(m.business_id) then
    raise exception 'Only the owner or an admin can hide messages.' using errcode = '42501';
  end if;
  update public.chat_messages
    set hidden_at = case when p_hide then now() end, hidden_by = case when p_hide then auth.uid() end
    where id = p_id;
end; $$;

-- Photos: private bucket. Files are stored as <conversation id>/<random id>.<jpg|webp>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-photos', 'chat-photos', false, 3145728, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.chat_photo_thread(p_name text)
returns uuid language sql immutable set search_path = public as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|webp)$'
    then split_part(p_name, '/', 1)::uuid end;
$$;

-- Upload: only into a conversation the caller can write in, at most 60 photos a day.
create or replace function public.chat_can_upload(p_name text)
returns boolean language sql security definer set search_path = public stable as $$
  select public.chat_photo_thread(p_name) is not null
    and public.chat_access(public.chat_photo_thread(p_name)) = 'post'
    and (select count(*) from storage.objects o
         where o.bucket_id = 'chat-photos' and o.owner_id = auth.uid()::text and o.created_at > now() - interval '1 day') < 60;
$$;

-- View: only the photo of a message the caller can read (owner/admins also see hidden ones).
create or replace function public.chat_can_view_photo(p_name text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.chat_messages m
    where m.photo_path = p_name and m.deleted_at is null
      and public.chat_access(m.thread_id) <> 'none'
      and (m.hidden_at is null or public.is_admin(m.business_id))
  );
$$;

create or replace function public.chat_photo_in_use(p_name text)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.chat_messages m where m.photo_path = p_name);
$$;

drop policy if exists chat_photos_insert on storage.objects;
drop policy if exists chat_photos_select on storage.objects;
drop policy if exists chat_photos_delete on storage.objects;
create policy chat_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-photos' and public.chat_can_upload(name));
-- The uploader can also see their own file for 15 minutes (needed while the message is being sent).
create policy chat_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'chat-photos' and (
    public.chat_can_view_photo(name)
    or (owner_id = auth.uid()::text and created_at > now() - interval '15 minutes')));
-- The uploader can remove their own file once no message uses it (after a deletion or a failed send).
-- A photo in a message (hidden ones included) stays as part of the record.
create policy chat_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-photos' and owner_id = auth.uid()::text and not public.chat_photo_in_use(name));

-- Live updates: new and changed messages reach only people allowed to read them (the select rule above).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;

do $$
declare f text;
begin
  -- Callable from the app.
  foreach f in array array[
    'open_staff_room(uuid)', 'open_class_chat(uuid)', 'open_family_chat(uuid, uuid)', 'chat_inbox(uuid)',
    'chat_unread_total(uuid)', 'chat_family_contacts(uuid)', 'my_family_chats()', 'mark_chat_read(uuid)',
    'delete_chat_message(uuid)', 'hide_chat_message(uuid, boolean)',
    -- used inside the table and photo rules, which run as the signed-in user
    'chat_access(uuid)', 'teaches_class(uuid)', 'chat_photo_thread(text)', 'chat_can_upload(text)',
    'chat_can_view_photo(text)', 'chat_photo_in_use(text)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Internal only.
  foreach f in array array['chat_unread(uuid)', 'chat_message_checks()', 'chat_touch_thread()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
