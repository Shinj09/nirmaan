-- Guardian portal: a parent or guardian sees their own child's attendance, marks, notices and calendar.
--
-- Safety model:
--   * Guardians are NOT team members. Every existing rule that says "any member can read" (people, marks,
--     attendance of all students...) therefore stays closed to them.
--   * A guardian is linked to one student by a one-time code that an owner/admin creates for that student.
--     Only a hash of the code is stored; the code itself is shown once, to the admin, when it is made.
--   * Guardians read only through the child_* functions below, which check the link first and return
--     only that child's rows. They have no direct read access to any school table.
--   * A student who is marked as left (or deleted) is no longer visible to their guardians.
--   * Wrong codes are counted: after 10 wrong tries in an hour, the account must wait.

create table if not exists public.guardian_links (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  person_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  relation text not null default '' check (char_length(relation) <= 30),
  created_at timestamptz not null default now(),
  unique (person_id, user_id),
  foreign key (person_id, business_id) references public.people(id, business_id) on delete cascade
);
create index if not exists guardian_links_user_idx on public.guardian_links(user_id);
create index if not exists guardian_links_business_idx on public.guardian_links(business_id, person_id);

create table if not exists public.guardian_codes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  person_id uuid not null,
  code_hash text not null unique,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '30 days',
  used_at timestamptz,
  used_by uuid references auth.users(id) on delete set null,
  revoked_at timestamptz,
  foreign key (person_id, business_id) references public.people(id, business_id) on delete cascade
);
create index if not exists guardian_codes_person_idx on public.guardian_codes(person_id);

create table if not exists public.guardian_code_failures (
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists guardian_code_failures_idx on public.guardian_code_failures(user_id, at);

alter table public.guardian_links enable row level security;
alter table public.guardian_codes enable row level security;
alter table public.guardian_code_failures enable row level security;

-- Links: the school's owner/admin and the guardian themselves can see and remove a link.
-- Nobody inserts directly: links are only made by redeem_guardian_code.
drop policy if exists guardian_links_select on public.guardian_links;
drop policy if exists guardian_links_delete on public.guardian_links;
create policy guardian_links_select on public.guardian_links for select
  using (user_id = auth.uid() or public.is_admin(business_id));
create policy guardian_links_delete on public.guardian_links for delete
  using (user_id = auth.uid() or public.is_admin(business_id));
revoke all on public.guardian_links, public.guardian_codes, public.guardian_code_failures from public, anon, authenticated;
grant select, delete on public.guardian_links to authenticated;
-- guardian_codes and guardian_code_failures: no direct access at all; only the functions below.

-- Hash used for stored codes.
create or replace function public.guardian_code_hash(p_code text)
returns text language sql immutable set search_path = public as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '[\s-]', '', 'g')), 'sha256'), 'hex');
$$;
revoke execute on function public.guardian_code_hash(text) from public, anon, authenticated;

-- Owner/admin: make a new code for a student (any older open code for that student stops working).
create or replace function public.create_guardian_code(p_person_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  p public.people;
  c text;
  exp timestamptz := now() + interval '30 days';
begin
  select * into p from public.people where id = p_person_id;
  if p.id is null or not public.is_admin(p.business_id) then
    raise exception 'Only the owner or an admin can create guardian codes.' using errcode = '42501';
  end if;
  if p.kind <> 'student' or not p.active then
    raise exception 'Guardian codes are for current students.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.guardian_links l where l.person_id = p.id) >= 4 then
    raise exception 'This student already has 4 guardians connected. Remove one first.' using errcode = 'P0001';
  end if;
  update public.guardian_codes g set revoked_at = now()
    where g.person_id = p.id and g.used_at is null and g.revoked_at is null;
  loop
    c := public.new_invite_code();
    exit when not exists (select 1 from public.guardian_codes g where g.code_hash = public.guardian_code_hash(c));
  end loop;
  insert into public.guardian_codes (business_id, person_id, code_hash, expires_at)
    values (p.business_id, p.id, public.guardian_code_hash(c), exp);
  return query select c, exp;
end; $$;

-- A guardian enters the code. Returns a status instead of raising, so wrong tries are counted.
--   'ok', 'already', 'not_found', 'used', 'expired', 'full', 'too_many'
create or replace function public.redeem_guardian_code(p_code text, p_relation text default '')
returns table (status text, person_id uuid, student_name text, school_name text)
language plpgsql security definer set search_path = public as $$
declare
  g public.guardian_codes;
  p public.people;
  school text;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.' using errcode = '42501';
  end if;
  delete from public.guardian_code_failures f where f.at < now() - interval '1 day';
  if (select count(*) from public.guardian_code_failures f where f.user_id = auth.uid() and f.at > now() - interval '1 hour') >= 10 then
    return query select 'too_many'::text, null::uuid, null::text, null::text;
    return;
  end if;
  select * into g from public.guardian_codes c where c.code_hash = public.guardian_code_hash(p_code) for update;
  if g.id is null then
    insert into public.guardian_code_failures (user_id) values (auth.uid());
    return query select 'not_found'::text, null::uuid, null::text, null::text;
    return;
  end if;
  select * into p from public.people x where x.id = g.person_id;
  select b.name into school from public.businesses b where b.id = g.business_id;
  if exists (select 1 from public.guardian_links l where l.person_id = p.id and l.user_id = auth.uid()) then
    return query select 'already'::text, p.id, p.full_name, school;
    return;
  end if;
  if g.used_at is not null or g.revoked_at is not null or not p.active then
    insert into public.guardian_code_failures (user_id) values (auth.uid());
    return query select 'used'::text, null::uuid, null::text, null::text;
    return;
  end if;
  if g.expires_at < now() then
    return query select 'expired'::text, null::uuid, null::text, null::text;
    return;
  end if;
  if (select count(*) from public.guardian_links l where l.person_id = p.id) >= 4 then
    return query select 'full'::text, null::uuid, null::text, null::text;
    return;
  end if;
  insert into public.guardian_links (business_id, person_id, user_id, relation)
    values (g.business_id, p.id, auth.uid(), left(btrim(coalesce(p_relation, '')), 30));
  update public.guardian_codes set used_at = now(), used_by = auth.uid() where id = g.id;
  return query select 'ok'::text, p.id, p.full_name, school;
end; $$;

-- True when the caller is a guardian of this current student.
create or replace function public.is_guardian_of(p_person_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.guardian_links l join public.people p on p.id = l.person_id
    where l.person_id = p_person_id and l.user_id = auth.uid() and p.active and p.kind = 'student'
  );
$$;

-- The caller's children (as a guardian).
create or replace function public.my_children()
returns table (person_id uuid, full_name text, class_name text, section text, roll_no text,
               business_id uuid, school_name text, relation text)
language sql security definer set search_path = public stable as $$
  select p.id, p.full_name, p.class_name, p.section, p.roll_no, b.id, b.name, l.relation
  from public.guardian_links l
  join public.people p on p.id = l.person_id and p.active and p.kind = 'student'
  join public.businesses b on b.id = l.business_id
  where l.user_id = auth.uid()
  order by b.name, p.full_name;
$$;

create or replace function public.child_attendance(p_person_id uuid, p_from date, p_to date)
returns table (day date, status text)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_guardian_of(p_person_id) then
    raise exception 'You are not connected to this student.' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 400 then
    raise exception 'Ask for at most about a year at a time.' using errcode = '22023';
  end if;
  return query select a.day, a.status from public.attendance a
    where a.person_id = p_person_id and a.day between p_from and p_to order by a.day;
end; $$;

create or replace function public.child_marks(p_person_id uuid)
returns table (subject_id uuid, subject_name text, assessment_id uuid, kind text, title text, term text,
               held_on date, full_marks numeric, score numeric, absent boolean)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_guardian_of(p_person_id) then
    raise exception 'You are not connected to this student.' using errcode = '42501';
  end if;
  return query
    select s.id, s.name, a.id, a.kind, a.title, a.term, a.held_on, a.full_marks, m.score, m.absent
    from public.marks m
    join public.assessments a on a.id = m.assessment_id
    join public.subjects s on s.id = a.subject_id
    where m.person_id = p_person_id
    order by a.held_on desc, s.name
    limit 5000;
end; $$;

-- The child's class, found the same way the app does: class name and section on the student.
create or replace function public.child_class_id(p_person_id uuid)
returns uuid language sql security definer set search_path = public stable as $$
  select c.id from public.people p
  join public.classes c on c.business_id = p.business_id and c.name = p.class_name and c.section = p.section
  where p.id = p_person_id limit 1;
$$;
revoke execute on function public.child_class_id(uuid) from public, anon, authenticated;

-- Whole-school notices and notices for the child's class. Never staff-room notices.
create or replace function public.child_notices(p_person_id uuid)
returns table (id uuid, audience text, title text, body text, pinned boolean, created_at timestamptz, expires_on date)
language plpgsql security definer set search_path = public stable as $$
declare
  bid uuid;
  cid uuid;
begin
  if not public.is_guardian_of(p_person_id) then
    raise exception 'You are not connected to this student.' using errcode = '42501';
  end if;
  select p.business_id into bid from public.people p where p.id = p_person_id;
  cid := public.child_class_id(p_person_id);
  return query
    select n.id, n.audience, n.title, n.body, n.pinned, n.created_at, n.expires_on
    from public.notices n
    where n.business_id = bid
      and (n.audience = 'school' or (n.audience = 'class' and n.class_id = cid))
      and (n.expires_on is null or n.expires_on >= (now() at time zone 'Asia/Kathmandu')::date)
    order by n.pinned desc, n.created_at desc
    limit 200;
end; $$;

create or replace function public.child_events(p_person_id uuid, p_from date, p_to date)
returns table (id uuid, kind text, title text, starts_on date, ends_on date, for_class boolean, notes text)
language plpgsql security definer set search_path = public stable as $$
declare
  bid uuid;
  cid uuid;
begin
  if not public.is_guardian_of(p_person_id) then
    raise exception 'You are not connected to this student.' using errcode = '42501';
  end if;
  if p_to < p_from or p_to - p_from > 400 then
    raise exception 'Ask for at most about a year at a time.' using errcode = '22023';
  end if;
  select p.business_id into bid from public.people p where p.id = p_person_id;
  cid := public.child_class_id(p_person_id);
  return query
    select e.id, e.kind, e.title, e.starts_on, e.ends_on, e.class_id is not null, e.notes
    from public.school_events e
    where e.business_id = bid and (e.class_id is null or e.class_id = cid)
      and e.starts_on <= p_to and e.ends_on >= p_from
    order by e.starts_on
    limit 500;
end; $$;

-- Owner/admin: who is connected to a student, and whether an unused code is waiting.
create or replace function public.list_guardians(p_person_id uuid)
returns table (link_id uuid, full_name text, email text, relation text, created_at timestamptz)
language plpgsql security definer set search_path = public stable as $$
declare
  bid uuid;
begin
  select p.business_id into bid from public.people p where p.id = p_person_id;
  if bid is null or not public.is_admin(bid) then
    raise exception 'Only the owner or an admin can see guardians.' using errcode = '42501';
  end if;
  return query
    select l.id, coalesce(u.raw_user_meta_data ->> 'full_name', ''), u.email::text, l.relation, l.created_at
    from public.guardian_links l join auth.users u on u.id = l.user_id
    where l.person_id = p_person_id
    order by l.created_at;
end; $$;

create or replace function public.open_guardian_code(p_person_id uuid)
returns timestamptz language plpgsql security definer set search_path = public stable as $$
declare
  bid uuid;
begin
  select p.business_id into bid from public.people p where p.id = p_person_id;
  if bid is null or not public.is_admin(bid) then
    raise exception 'Only the owner or an admin can see guardian codes.' using errcode = '42501';
  end if;
  return (select max(g.expires_at) from public.guardian_codes g
          where g.person_id = p_person_id and g.used_at is null and g.revoked_at is null and g.expires_at > now());
end; $$;

create or replace function public.revoke_guardian_codes(p_person_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  bid uuid;
begin
  select p.business_id into bid from public.people p where p.id = p_person_id;
  if bid is null or not public.is_admin(bid) then
    raise exception 'Only the owner or an admin can cancel guardian codes.' using errcode = '42501';
  end if;
  update public.guardian_codes set revoked_at = now()
    where person_id = p_person_id and used_at is null and revoked_at is null;
end; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_guardian_code(uuid)', 'redeem_guardian_code(text, text)', 'is_guardian_of(uuid)', 'my_children()',
    'child_attendance(uuid, date, date)', 'child_marks(uuid)', 'child_notices(uuid)', 'child_events(uuid, date, date)',
    'list_guardians(uuid)', 'open_guardian_code(uuid)', 'revoke_guardian_codes(uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
