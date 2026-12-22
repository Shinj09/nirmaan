-- Admissions: an online application form for each school, and the office's list of applications.
--
-- Who can do what:
--   visitors     : while a school has admissions open, see its form (name, session, classes) and send an application,
--                  through admission_form() and submit_admission(). They can never read applications back.
--   owner/admins : read applications, move them along (reviewing, accepted, waitlisted, declined), enrol an accepted
--                  child as a student, open or close the form, and delete applications they no longer need.
--   teachers     : nothing here.
-- Applications hold children's personal details, so the form asks only what a school needs to call the family back.
-- There are no file uploads: documents are checked in person.

-- The same rule as industryFromType() in src/templates/industries.js.
create or replace function public.is_school_type(p_type text)
returns boolean language sql immutable set search_path = public as $$
  select lower(coalesce(p_type, '')) ~ '(school|college|academy|campus|coaching|tuition|institute|montessori|kindergarten)'
      or (lower(coalesce(p_type, '')) ~ 'education' and lower(coalesce(p_type, '')) !~ 'education.*consult');
$$;

create table if not exists public.admission_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  is_open boolean not null default false,
  session text not null default '' check (char_length(session) <= 40),
  classes text[] not null default '{}' check (cardinality(classes) <= 40),
  intro text not null default '' check (char_length(intro) <= 600),
  next_no int not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.admission_applications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  app_no int not null,
  status text not null default 'new' check (status in ('new', 'reviewing', 'accepted', 'waitlisted', 'declined', 'enrolled')),
  session text not null default '' check (char_length(session) <= 40),
  student_name text not null check (char_length(btrim(student_name)) between 1 and 100),
  date_of_birth date,
  gender text not null default '' check (gender in ('', 'girl', 'boy', 'other')),
  class_applied text not null check (char_length(btrim(class_applied)) between 1 and 40),
  previous_school text not null default '' check (char_length(previous_school) <= 120),
  guardian_name text not null check (char_length(btrim(guardian_name)) between 1 and 100),
  relation text not null default '' check (char_length(relation) <= 30),
  phone text not null check (phone ~ '^[0-9+ -]{7,20}$'),
  email text not null default '' check (char_length(email) <= 100),
  address text not null default '' check (char_length(address) <= 200),
  message text not null default '' check (char_length(message) <= 1000),
  office_note text not null default '' check (char_length(office_note) <= 500),
  person_id uuid references public.people(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  unique (business_id, app_no)
);
create index if not exists admission_applications_business_idx on public.admission_applications(business_id, created_at desc);

alter table public.admission_settings enable row level security;
alter table public.admission_applications enable row level security;

drop policy if exists admission_settings_select on public.admission_settings;
drop policy if exists admission_settings_insert on public.admission_settings;
drop policy if exists admission_settings_update on public.admission_settings;
drop policy if exists admission_applications_select on public.admission_applications;
drop policy if exists admission_applications_delete on public.admission_applications;
create policy admission_settings_select on public.admission_settings for select to authenticated using (public.is_admin(business_id));
create policy admission_settings_insert on public.admission_settings for insert to authenticated
  with check (public.is_admin(business_id) and exists (select 1 from public.businesses b where b.id = business_id and public.is_school_type(b.business_type)));
create policy admission_settings_update on public.admission_settings for update to authenticated
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy admission_applications_select on public.admission_applications for select to authenticated using (public.is_admin(business_id));
-- Deleting is allowed so a school can clear out old applications; an enrolled child's student record stays on People.
create policy admission_applications_delete on public.admission_applications for delete to authenticated using (public.is_admin(business_id));

revoke all on public.admission_settings, public.admission_applications from public, anon, authenticated;
grant select on public.admission_settings to authenticated;
-- next_no is left out, so the application numbers can only count up.
grant insert (business_id, is_open, session, classes, intro), update (is_open, session, classes, intro, updated_at)
  on public.admission_settings to authenticated;
grant select, delete on public.admission_applications to authenticated;

-- What the public form shows. Null when there is no such school. Contact details only while admissions are open.
create or replace function public.admission_form(p_slug text)
returns jsonb language sql security definer set search_path = public stable as $$
  select case when coalesce(s.is_open, false) then
           jsonb_build_object('school', b.name, 'open', true, 'session', s.session, 'classes', to_jsonb(s.classes), 'intro', s.intro,
                              'location', coalesce(b.location, ''), 'phone', coalesce(b.phone, ''))
         else jsonb_build_object('school', b.name, 'open', false) end
  from public.businesses b left join public.admission_settings s on s.business_id = b.id
  where b.slug = p_slug and public.is_school_type(b.business_type)
  limit 1;
$$;

create or replace function public.submit_admission(p_slug text, p_form jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  f jsonb := coalesce(p_form, '{}'::jsonb);
  v_business uuid;
  v_session text;
  v_classes text[];
  v_no int;
  v_student text;
  v_dob date;
  v_gender text;
  v_class text;
  v_prev text;
  v_guardian text;
  v_relation text;
  v_phone text;
  v_email text;
  v_address text;
  v_message text;
begin
  if jsonb_typeof(f) <> 'object' then
    raise exception 'Please try again.' using errcode = '22023';
  end if;
  select b.id, s.session, s.classes into v_business, v_session, v_classes
  from public.businesses b join public.admission_settings s on s.business_id = b.id
  where b.slug = p_slug and s.is_open and public.is_school_type(b.business_type)
  limit 1;
  if v_business is null then
    raise exception 'This school is not taking applications right now.' using errcode = '22023';
  end if;
  -- A box people never see. Automatic spam fills it in: answer as if all went well and keep nothing.
  if btrim(coalesce(f ->> 'website', '')) <> '' then
    return jsonb_build_object('ok', true);
  end if;

  v_student := btrim(coalesce(f ->> 'student_name', ''));
  v_gender := coalesce(f ->> 'gender', '');
  v_class := btrim(coalesce(f ->> 'class_applied', ''));
  v_prev := btrim(coalesce(f ->> 'previous_school', ''));
  v_guardian := btrim(coalesce(f ->> 'guardian_name', ''));
  v_relation := btrim(coalesce(f ->> 'relation', ''));
  v_phone := btrim(coalesce(f ->> 'phone', ''));
  v_email := btrim(coalesce(f ->> 'email', ''));
  v_address := btrim(coalesce(f ->> 'address', ''));
  v_message := btrim(coalesce(f ->> 'message', ''));

  if char_length(v_student) not between 1 and 100 then
    raise exception 'Please enter the child''s full name.' using errcode = '22023';
  end if;
  if coalesce(f ->> 'date_of_birth', '') <> '' then
    begin
      v_dob := (f ->> 'date_of_birth')::date;
    exception when others then
      raise exception 'Please check the date of birth.' using errcode = '22023';
    end;
    if v_dob > public.nepal_today() or v_dob < public.nepal_today() - 11000 then
      raise exception 'Please check the date of birth.' using errcode = '22023';
    end if;
  end if;
  if v_gender not in ('', 'girl', 'boy', 'other') then
    raise exception 'Please try again.' using errcode = '22023';
  end if;
  if char_length(v_class) not between 1 and 40 or (cardinality(v_classes) > 0 and not (v_class = any(v_classes))) then
    raise exception 'Please choose the class the child is applying for.' using errcode = '22023';
  end if;
  if char_length(v_guardian) not between 1 and 100 then
    raise exception 'Please enter the parent''s or guardian''s name.' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if v_email <> '' and (char_length(v_email) > 100 or v_email !~ '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[^[:space:]@<>"]+$') then
    raise exception 'Please check the email address.' using errcode = '22023';
  end if;
  if char_length(v_prev) > 120 or char_length(v_relation) > 30 or char_length(v_address) > 200 then
    raise exception 'Some answers are too long.' using errcode = '22023';
  end if;
  if char_length(v_message) > 1000 then
    raise exception 'The message is too long (up to 1000 letters).' using errcode = '22023';
  end if;

  -- One family cannot flood a school: 3 applications a day per phone number. And 100 an hour per school in total.
  if (select count(*) from public.admission_applications a
      where a.business_id = v_business and a.phone = v_phone and a.created_at > now() - interval '1 day') >= 3 then
    raise exception 'This phone number has already sent applications today. The school will call you.' using errcode = '54000';
  end if;
  if (select count(*) from public.admission_applications a
      where a.business_id = v_business and a.created_at > now() - interval '1 hour') >= 100 then
    raise exception 'The school is receiving many applications right now. Please try again later or call the school.' using errcode = '54000';
  end if;

  update public.admission_settings s set next_no = s.next_no + 1 where s.business_id = v_business returning s.next_no - 1 into v_no;
  insert into public.admission_applications (business_id, app_no, session, student_name, date_of_birth, gender, class_applied,
                                             previous_school, guardian_name, relation, phone, email, address, message)
    values (v_business, v_no, v_session, v_student, v_dob, v_gender, v_class, v_prev, v_guardian, v_relation, v_phone, v_email,
            v_address, v_message);
  return jsonb_build_object('ok', true, 'reference', v_no);
end; $$;

create or replace function public.set_admission_status(p_id uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare
  a public.admission_applications;
begin
  select * into a from public.admission_applications x where x.id = p_id for update;
  if a.id is null or not public.is_admin(a.business_id) then
    raise exception 'Only the owner or an admin can handle applications.' using errcode = '42501';
  end if;
  if a.status = 'enrolled' then
    raise exception 'This child is already enrolled.' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('new', 'reviewing', 'accepted', 'waitlisted', 'declined') then
    raise exception 'Choose a status.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_note, '')) > 500 then
    raise exception 'The note can have up to 500 letters.' using errcode = '22023';
  end if;
  update public.admission_applications
     set status = p_status, office_note = coalesce(btrim(p_note), office_note), decided_by = auth.uid(), updated_at = now()
   where id = p_id;
end; $$;

-- Adds the child to People as a current student and marks the application enrolled. Returns the new student's id.
create or replace function public.enrol_applicant(p_id uuid, p_class_name text, p_section text default '', p_roll_no text default '')
returns uuid language plpgsql security definer set search_path = public as $$
declare
  a public.admission_applications;
  v_class text := btrim(coalesce(p_class_name, ''));
  v_section text := btrim(coalesce(p_section, ''));
  v_roll text := btrim(coalesce(p_roll_no, ''));
  v_person uuid;
begin
  select * into a from public.admission_applications x where x.id = p_id for update;
  if a.id is null or not public.is_admin(a.business_id) then
    raise exception 'Only the owner or an admin can enrol students.' using errcode = '42501';
  end if;
  if a.status = 'enrolled' then
    raise exception 'This child is already enrolled.' using errcode = '22023';
  end if;
  if a.status = 'declined' then
    raise exception 'This application was declined. Change its status first.' using errcode = '22023';
  end if;
  if char_length(v_class) not between 1 and 40 or char_length(v_section) > 10 or char_length(v_roll) > 10 then
    raise exception 'Choose a class; the section and roll number can have up to 10 letters.' using errcode = '22023';
  end if;
  insert into public.people (business_id, kind, full_name, class_name, section, roll_no, guardian_name, guardian_phone, joined_on, notes)
    values (a.business_id, 'student', a.student_name, v_class, v_section, v_roll, a.guardian_name, a.phone, public.nepal_today(),
            'Admission application no. ' || a.app_no)
    returning id into v_person;
  update public.admission_applications
     set status = 'enrolled', person_id = v_person, decided_by = auth.uid(), updated_at = now()
   where id = p_id;
  return v_person;
end; $$;

do $$
declare f text;
begin
  foreach f in array array['set_admission_status(uuid, text, text)', 'enrol_applicant(uuid, text, text, text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['admission_form(text)', 'submit_admission(text, jsonb)', 'is_school_type(text)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
