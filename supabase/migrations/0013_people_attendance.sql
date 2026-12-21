-- People (employees, teachers, students) and daily attendance.
-- Owners and admins add, edit and remove people. Every team member can see the list and mark
-- attendance (teachers and shift leads do this), but only for people of their own business.
-- Students do not log in. We keep only what a school needs: name, class, roll number and a
-- guardian's contact. No date of birth, no student photos.

create table if not exists public.people (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('staff', 'student')),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 100),
  position text not null default '' check (char_length(position) <= 60),
  class_name text not null default '' check (char_length(class_name) <= 40),
  section text not null default '' check (char_length(section) <= 10),
  roll_no text not null default '' check (char_length(roll_no) <= 10),
  phone text not null default '' check (phone = '' or phone ~ '^[0-9+ -]{7,20}$'),
  guardian_name text not null default '' check (char_length(guardian_name) <= 100),
  guardian_phone text not null default '' check (guardian_phone = '' or guardian_phone ~ '^[0-9+ -]{7,20}$'),
  photo_url text check (photo_url is null or (kind = 'staff' and char_length(photo_url) <= 500)),
  joined_on date,
  active boolean not null default true,
  notes text not null default '' check (char_length(notes) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, business_id)
);
create index if not exists people_business_idx on public.people(business_id, kind, active);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  person_id uuid not null,
  day date not null check (day <= current_date + 1),
  status text not null check (status in ('present', 'absent', 'late', 'leave')),
  note text not null default '' check (char_length(note) <= 100),
  marked_by uuid default auth.uid() references auth.users(id) on delete set null,
  marked_at timestamptz not null default now(),
  -- The person must belong to the same business as the attendance row.
  foreign key (person_id, business_id) references public.people(id, business_id) on delete cascade,
  unique (person_id, day)
);
create index if not exists attendance_business_day_idx on public.attendance(business_id, day);

alter table public.people enable row level security;
alter table public.attendance enable row level security;

drop policy if exists people_select on public.people;
drop policy if exists people_insert on public.people;
drop policy if exists people_update on public.people;
drop policy if exists people_delete on public.people;
create policy people_select on public.people for select using (public.is_member(business_id));
create policy people_insert on public.people for insert with check (public.is_admin(business_id));
create policy people_update on public.people for update using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy people_delete on public.people for delete using (public.is_admin(business_id));

drop policy if exists attendance_select on public.attendance;
drop policy if exists attendance_insert on public.attendance;
drop policy if exists attendance_update on public.attendance;
drop policy if exists attendance_delete on public.attendance;
create policy attendance_select on public.attendance for select using (public.is_member(business_id));
create policy attendance_insert on public.attendance for insert
  with check (public.is_member(business_id) and marked_by = auth.uid());
create policy attendance_update on public.attendance for update
  using (public.is_member(business_id)) with check (public.is_member(business_id) and marked_by = auth.uid());
create policy attendance_delete on public.attendance for delete using (public.is_admin(business_id));

-- A business can hold at most 3000 people (a big school), so one account cannot fill the database.
create or replace function public.people_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.business_id::text || 'people'));
  if (select count(*) from public.people where business_id = new.business_id) >= 3000 then
    raise exception 'This business already has 3000 people.' using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke all on function public.people_limit() from public, anon, authenticated;
drop trigger if exists people_limit on public.people;
create trigger people_limit before insert on public.people for each row execute function public.people_limit();

-- Moving a person to another business would break the attendance link; forbid it outright.
create or replace function public.people_keep_business() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.business_id <> old.business_id then
    raise exception 'A person cannot move to another business.' using errcode = 'P0001';
  end if;
  new.updated_at := now();
  return new;
end; $$;
revoke all on function public.people_keep_business() from public, anon, authenticated;
drop trigger if exists people_keep_business on public.people;
create trigger people_keep_business before update on public.people for each row execute function public.people_keep_business();

revoke all on public.people, public.attendance from anon, authenticated;
grant select, insert, update, delete on public.people, public.attendance to authenticated;
