-- Classes, subjects, homework/tests/exams and marks for schools.
--
-- Who can do what:
--   * Owners and admins set up classes and subjects and choose their teachers.
--   * Every team member (teachers) can see them, add homework, tests and exams, and enter marks.
--     A teacher can change or remove only the homework/tests/exams they created; admins can change any.
--   * Only admins can delete marks.
-- Students stay records the school keeps (they do not log in). A student belongs to a class
-- through people.class_name + people.section, the same as on the People page.

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  section text not null default '' check (char_length(section) <= 10),
  class_teacher_id uuid,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, name, section),
  -- The class teacher must be a person of the same school. If they are removed, the class stays.
  foreign key (class_teacher_id, business_id) references public.people(id, business_id) on delete set null (class_teacher_id)
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  class_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  teacher_id uuid,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  unique (class_id, name),
  foreign key (class_id, business_id) references public.classes(id, business_id) on delete cascade,
  foreign key (teacher_id, business_id) references public.people(id, business_id) on delete set null (teacher_id)
);
create index if not exists subjects_business_idx on public.subjects(business_id, class_id);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  subject_id uuid not null,
  kind text not null check (kind in ('homework', 'test', 'exam')),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  term text not null default '' check (char_length(term) <= 40),
  held_on date not null default current_date,
  full_marks numeric(6, 2) not null check (full_marks > 0 and full_marks <= 1000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, business_id),
  foreign key (subject_id, business_id) references public.subjects(id, business_id) on delete cascade
);
create index if not exists assessments_subject_idx on public.assessments(business_id, subject_id, held_on desc);

create table if not exists public.marks (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  assessment_id uuid not null,
  person_id uuid not null,
  score numeric(6, 2) check (score is null or score >= 0),
  absent boolean not null default false,
  remark text not null default '' check (char_length(remark) <= 100),
  entered_by uuid default auth.uid() references auth.users(id) on delete set null,
  entered_at timestamptz not null default now(),
  -- Either a score, or marked absent: never both, never neither.
  check ((absent and score is null) or (not absent and score is not null)),
  foreign key (assessment_id, business_id) references public.assessments(id, business_id) on delete cascade,
  foreign key (person_id, business_id) references public.people(id, business_id) on delete cascade,
  unique (assessment_id, person_id)
);
create index if not exists marks_business_idx on public.marks(business_id, assessment_id);
create index if not exists marks_person_idx on public.marks(person_id);

alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.assessments enable row level security;
alter table public.marks enable row level security;

drop policy if exists classes_select on public.classes;
drop policy if exists classes_write on public.classes;
create policy classes_select on public.classes for select using (public.is_member(business_id));
create policy classes_write on public.classes for all
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));

drop policy if exists subjects_select on public.subjects;
drop policy if exists subjects_write on public.subjects;
create policy subjects_select on public.subjects for select using (public.is_member(business_id));
create policy subjects_write on public.subjects for all
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));

drop policy if exists assessments_select on public.assessments;
drop policy if exists assessments_insert on public.assessments;
drop policy if exists assessments_update on public.assessments;
drop policy if exists assessments_delete on public.assessments;
create policy assessments_select on public.assessments for select using (public.is_member(business_id));
create policy assessments_insert on public.assessments for insert
  with check (public.is_member(business_id) and created_by = auth.uid());
create policy assessments_update on public.assessments for update
  using (public.is_admin(business_id) or (public.is_member(business_id) and created_by = auth.uid()))
  with check (public.is_admin(business_id) or (public.is_member(business_id) and created_by = auth.uid()));
create policy assessments_delete on public.assessments for delete
  using (public.is_admin(business_id) or (public.is_member(business_id) and created_by = auth.uid()));

drop policy if exists marks_select on public.marks;
drop policy if exists marks_insert on public.marks;
drop policy if exists marks_update on public.marks;
drop policy if exists marks_delete on public.marks;
create policy marks_select on public.marks for select using (public.is_member(business_id));
create policy marks_insert on public.marks for insert
  with check (public.is_member(business_id) and entered_by = auth.uid());
create policy marks_update on public.marks for update
  using (public.is_member(business_id)) with check (public.is_member(business_id) and entered_by = auth.uid());
create policy marks_delete on public.marks for delete using (public.is_admin(business_id));

-- Checks that need another table: teachers must be staff, marks go to students and stay within full marks.
create or replace function public.school_checks() returns trigger
language plpgsql set search_path = public as $$
declare
  teacher uuid;
  limit_n int;
  how_many int;
begin
  if tg_table_name = 'classes' then
    teacher := new.class_teacher_id;
  elsif tg_table_name = 'subjects' then
    teacher := new.teacher_id;
  end if;
  if teacher is not null and not exists (select 1 from public.people where id = teacher and kind = 'staff') then
    raise exception 'A teacher must be a staff member.' using errcode = 'P0001';
  end if;

  if tg_op = 'UPDATE' and new.business_id <> old.business_id then
    raise exception 'This cannot move to another business.' using errcode = 'P0001';
  end if;

  if tg_table_name = 'marks' then
    if not exists (select 1 from public.people where id = new.person_id and kind = 'student') then
      raise exception 'Marks can only be given to students.' using errcode = 'P0001';
    end if;
    if new.score is not null and new.score > (select full_marks from public.assessments where id = new.assessment_id) then
      raise exception 'The score is more than the full marks.' using errcode = 'P0001';
    end if;
  end if;

  -- Size limits so one account cannot fill the database.
  if tg_op = 'INSERT' and tg_table_name in ('classes', 'subjects', 'assessments') then
    limit_n := case tg_table_name when 'classes' then 200 when 'subjects' then 2000 else 10000 end;
    perform pg_advisory_xact_lock(hashtext(new.business_id::text || tg_table_name));
    execute format('select count(*) from public.%I where business_id = $1', tg_table_name) into how_many using new.business_id;
    if how_many >= limit_n then
      raise exception 'This school already has the most % allowed (%).', tg_table_name, limit_n using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.school_checks() from public, anon, authenticated;

drop trigger if exists school_checks on public.classes;
drop trigger if exists school_checks on public.subjects;
drop trigger if exists school_checks on public.assessments;
drop trigger if exists school_checks on public.marks;
create trigger school_checks before insert or update on public.classes for each row execute function public.school_checks();
create trigger school_checks before insert or update on public.subjects for each row execute function public.school_checks();
create trigger school_checks before insert or update on public.assessments for each row execute function public.school_checks();
create trigger school_checks before insert or update on public.marks for each row execute function public.school_checks();

-- Lowering an exam's full marks below a score already entered would make the marks wrong.
create or replace function public.assessment_full_marks_check() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.full_marks < old.full_marks and exists (
    select 1 from public.marks where assessment_id = new.id and score > new.full_marks
  ) then
    raise exception 'Some scores are higher than the new full marks. Fix those first.' using errcode = 'P0001';
  end if;
  return new;
end; $$;
revoke all on function public.assessment_full_marks_check() from public, anon, authenticated;
drop trigger if exists assessment_full_marks_check on public.assessments;
create trigger assessment_full_marks_check before update of full_marks on public.assessments
  for each row execute function public.assessment_full_marks_check();

-- Renaming a class (or its section) moves its students with it.
create or replace function public.class_rename_moves_students() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.name <> old.name or new.section <> old.section then
    update public.people set class_name = new.name, section = new.section
      where business_id = new.business_id and kind = 'student'
        and class_name = old.name and section = old.section;
  end if;
  return new;
end; $$;
revoke all on function public.class_rename_moves_students() from public, anon, authenticated;
drop trigger if exists class_rename_moves_students on public.classes;
create trigger class_rename_moves_students after update of name, section on public.classes
  for each row execute function public.class_rename_moves_students();

revoke all on public.classes, public.subjects, public.assessments, public.marks from anon, authenticated;
grant select, insert, update, delete on public.classes, public.subjects, public.assessments, public.marks to authenticated;
