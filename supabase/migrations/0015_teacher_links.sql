-- Teacher portal, step 1: connect a teacher's login to their People entry, and let only the right
-- teachers add tests and enter marks.
--
--   * An owner or admin links a staff member in People to one login of the same business
--     (People editing is already admin-only). Students never have logins.
--   * Adding, changing or removing homework/tests/exams, and entering marks, is allowed for:
--       owners and admins (any subject), the subject's teacher, and the class teacher of that class.
--     A teacher whose login is not linked yet can still see everything, but cannot enter marks.
--   * Viewing is unchanged: every member of the school can see classes, subjects and marks.
--   * Attendance rules are unchanged (other business types use them too).

alter table public.people add column if not exists user_id uuid references auth.users(id) on delete set null;
create unique index if not exists people_business_user_uniq on public.people(business_id, user_id) where user_id is not null;

-- A linked login must be a staff member of this same business. (Security definer only so it can
-- read the team list; it changes nothing.)
create or replace function public.people_login_check() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is not null and (tg_op = 'INSERT' or new.user_id is distinct from old.user_id or new.kind is distinct from old.kind) then
    if new.kind <> 'staff' then
      raise exception 'Only staff can be linked to a login.' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.memberships m where m.business_id = new.business_id and m.user_id = new.user_id) then
      raise exception 'That login is not part of this team.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.people_login_check() from public, anon, authenticated;
drop trigger if exists people_login_check on public.people;
create trigger people_login_check before insert or update on public.people
  for each row execute function public.people_login_check();

-- Someone removed from the team stops being linked (and so stops being a teacher here).
create or replace function public.unlink_removed_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.people set user_id = null where business_id = old.business_id and user_id = old.user_id;
  return old;
end; $$;
revoke all on function public.unlink_removed_member() from public, anon, authenticated;
drop trigger if exists unlink_removed_member on public.memberships;
create trigger unlink_removed_member after delete on public.memberships
  for each row execute function public.unlink_removed_member();

-- The caller's own People entry in a business (a linked, active staff member), or null.
create or replace function public.my_person_id(bid uuid)
returns uuid language sql security definer set search_path = public stable as $$
  select p.id from public.people p
  where p.business_id = bid and p.user_id = auth.uid() and p.kind = 'staff' and p.active
    and public.is_member(bid)
  limit 1;
$$;
revoke execute on function public.my_person_id(uuid) from public, anon;
grant execute on function public.my_person_id(uuid) to authenticated;

-- True when the caller teaches this subject: its subject teacher or its class's class teacher.
create or replace function public.can_teach_subject(sid uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1
    from public.subjects s
    join public.classes c on c.id = s.class_id
    where s.id = sid
      and public.my_person_id(s.business_id) is not null
      and public.my_person_id(s.business_id) in (s.teacher_id, c.class_teacher_id)
  );
$$;
revoke execute on function public.can_teach_subject(uuid) from public, anon;
grant execute on function public.can_teach_subject(uuid) to authenticated;

create or replace function public.can_teach_assessment(aid uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select public.can_teach_subject((select a.subject_id from public.assessments a where a.id = aid));
$$;
revoke execute on function public.can_teach_assessment(uuid) from public, anon;
grant execute on function public.can_teach_assessment(uuid) to authenticated;

-- Homework, tests and exams: admins, or the teachers of that subject.
drop policy if exists assessments_insert on public.assessments;
drop policy if exists assessments_update on public.assessments;
drop policy if exists assessments_delete on public.assessments;
create policy assessments_insert on public.assessments for insert
  with check (created_by = auth.uid() and (public.is_admin(business_id) or public.can_teach_subject(subject_id)));
create policy assessments_update on public.assessments for update
  using (public.is_admin(business_id) or public.can_teach_subject(subject_id))
  with check (public.is_admin(business_id) or public.can_teach_subject(subject_id));
create policy assessments_delete on public.assessments for delete
  using (public.is_admin(business_id) or public.can_teach_subject(subject_id));

-- Marks: entered in your own name, by an admin or a teacher of that subject. Deleting stays admin-only.
drop policy if exists marks_insert on public.marks;
drop policy if exists marks_update on public.marks;
create policy marks_insert on public.marks for insert
  with check (entered_by = auth.uid() and (public.is_admin(business_id) or public.can_teach_assessment(assessment_id)));
create policy marks_update on public.marks for update
  using (public.is_admin(business_id) or public.can_teach_assessment(assessment_id))
  with check (entered_by = auth.uid() and (public.is_admin(business_id) or public.can_teach_assessment(assessment_id)));
