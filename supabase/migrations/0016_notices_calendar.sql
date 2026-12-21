-- Notices and the school calendar.
--
-- Notices
--   * audience 'school' (everyone), 'staff' (staff room) or 'class' (one class).
--   * Owners and admins post any notice. A linked class teacher (see 0015) posts to their own class only.
--   * Every member of the team can read them. Guardians do not log in yet; when the guardian portal
--     comes, they will get their own read rules. Nothing here is sent by SMS or email.
-- School calendar
--   * Holidays, exams and events, for the whole school or one class. Owners and admins add them.
--   * Dates are stored as ordinary (AD) dates; the app shows them in Bikram Sambat as well.

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  audience text not null default 'school' check (audience in ('school', 'staff', 'class')),
  class_id uuid,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  body text not null default '' check (char_length(body) <= 4000),
  pinned boolean not null default false,
  expires_on date,
  posted_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A class notice names its class; other notices do not.
  check ((audience = 'class') = (class_id is not null)),
  foreign key (class_id, business_id) references public.classes(id, business_id) on delete cascade
);
create index if not exists notices_business_idx on public.notices(business_id, created_at desc);

create table if not exists public.school_events (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null default 'event' check (kind in ('holiday', 'exam', 'event')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  starts_on date not null,
  ends_on date not null,
  class_id uuid,
  notes text not null default '' check (char_length(notes) <= 500),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on and ends_on - starts_on <= 366),
  foreign key (class_id, business_id) references public.classes(id, business_id) on delete cascade
);
create index if not exists school_events_business_idx on public.school_events(business_id, starts_on);

-- True when the caller is the (linked, active) class teacher of this class.
create or replace function public.leads_class(cid uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.classes c
    where c.id = cid and c.class_teacher_id is not null
      and c.class_teacher_id = public.my_person_id(c.business_id)
  );
$$;
revoke execute on function public.leads_class(uuid) from public, anon;
grant execute on function public.leads_class(uuid) to authenticated;

-- Rows never move between businesses; the poster cannot be changed; size limits per business.
create or replace function public.notice_checks() returns trigger
language plpgsql set search_path = public as $$
declare
  how_many int;
  limit_n int;
begin
  if tg_op = 'UPDATE' then
    if new.business_id <> old.business_id then
      raise exception 'This cannot move to another business.' using errcode = 'P0001';
    end if;
    if tg_table_name = 'notices' then
      if new.posted_by is distinct from old.posted_by then
        raise exception 'The person who posted a notice cannot be changed.' using errcode = 'P0001';
      end if;
      new.updated_at := now();
    end if;
  end if;
  if tg_op = 'INSERT' then
    limit_n := case tg_table_name when 'notices' then 20000 else 5000 end;
    perform pg_advisory_xact_lock(hashtext(new.business_id::text || tg_table_name));
    execute format('select count(*) from public.%I where business_id = $1', tg_table_name) into how_many using new.business_id;
    if how_many >= limit_n then
      raise exception 'This school already has the most % allowed (%).', replace(tg_table_name, '_', ' '), limit_n using errcode = 'P0001';
    end if;
  end if;
  return new;
end; $$;
revoke all on function public.notice_checks() from public, anon, authenticated;
drop trigger if exists notice_checks on public.notices;
create trigger notice_checks before insert or update on public.notices
  for each row execute function public.notice_checks();
drop trigger if exists notice_checks on public.school_events;
create trigger notice_checks before insert or update on public.school_events
  for each row execute function public.notice_checks();

alter table public.notices enable row level security;
alter table public.school_events enable row level security;

drop policy if exists notices_select on public.notices;
drop policy if exists notices_insert on public.notices;
drop policy if exists notices_update on public.notices;
drop policy if exists notices_delete on public.notices;
create policy notices_select on public.notices for select using (public.is_member(business_id));
create policy notices_insert on public.notices for insert
  with check (posted_by = auth.uid() and (public.is_admin(business_id) or (audience = 'class' and public.leads_class(class_id))));
-- A class teacher may edit or remove notices for their class that they posted themselves.
create policy notices_update on public.notices for update
  using (public.is_admin(business_id) or (posted_by = auth.uid() and audience = 'class' and public.leads_class(class_id)))
  with check (public.is_admin(business_id) or (posted_by = auth.uid() and audience = 'class' and public.leads_class(class_id)));
create policy notices_delete on public.notices for delete
  using (public.is_admin(business_id) or (posted_by = auth.uid() and audience = 'class' and public.leads_class(class_id)));

drop policy if exists school_events_select on public.school_events;
drop policy if exists school_events_insert on public.school_events;
drop policy if exists school_events_update on public.school_events;
drop policy if exists school_events_delete on public.school_events;
create policy school_events_select on public.school_events for select using (public.is_member(business_id));
create policy school_events_insert on public.school_events for insert
  with check (created_by = auth.uid() and public.is_admin(business_id));
create policy school_events_update on public.school_events for update
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy school_events_delete on public.school_events for delete using (public.is_admin(business_id));

revoke all on public.notices, public.school_events from public, anon, authenticated;
grant select, insert, update, delete on public.notices, public.school_events to authenticated;
