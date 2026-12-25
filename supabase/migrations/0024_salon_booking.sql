-- Salon booking: customers ask for a free time on the salon's website; the salon confirms or declines.
-- Additive only: new tables and functions. Nothing that exists is changed.
--
-- Who can do what:
--   visitors     : while booking is open, see the services, the people who take bookings and the FREE times, and send
--                  a request. They can never read bookings, so a taken time shows only as missing.
--   team members : see bookings, confirm, move, decline or finish them, and add phone and walk-in bookings.
--   owner/admins : also set services, opening hours, closed days and who takes bookings, and delete bookings.
--
-- A new request holds its time for 24 hours, so two customers are not offered the same time while the salon decides.
-- All times are Nepal time (Asia/Kathmandu).

create extension if not exists btree_gist with schema extensions;

-- The same rule as isSalon() in src/lib/booking.js.
create or replace function public.is_salon_type(p_type text)
returns boolean language sql immutable set search_path = public as $$
  select lower(coalesce(p_type, '')) ~ '(beauty|salon|parlou?r|barber|makeup|\mspa\M|\mnails?\M)';
$$;

-- Opening hours: seven entries, Sunday first. Each is null (closed) or {"open":"10:00","close":"19:00"}.
create or replace function public.booking_hours_ok(p_hours jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare
  d jsonb;
begin
  if p_hours is null or jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) <> 7 then
    return false;
  end if;
  for d in select value from jsonb_array_elements(p_hours) loop
    if jsonb_typeof(d) = 'null' then
      continue;
    end if;
    if jsonb_typeof(d) <> 'object'
       or coalesce(d ->> 'open', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or coalesce(d ->> 'close', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
       or (d ->> 'open')::time >= (d ->> 'close')::time then
      return false;
    end if;
  end loop;
  return true;
end; $$;

create table if not exists public.booking_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  is_open boolean not null default false,
  hours jsonb not null check (public.booking_hours_ok(hours)),
  slot_minutes int not null default 30 check (slot_minutes in (15, 30, 60)),
  notice_hours int not null default 2 check (notice_hours between 0 and 72),
  days_ahead int not null default 30 check (days_ahead between 1 and 90),
  intro text not null default '' check (char_length(intro) <= 400),
  next_no int not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.booking_services (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  minutes int not null check (minutes between 10 and 480 and minutes % 5 = 0),
  price numeric(12,2) check (price is null or price between 0 and 10000000), -- null: ask the salon
  description text not null default '' check (char_length(description) <= 200),
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists booking_services_business_idx on public.booking_services(business_id, sort_order);

-- The staff who take bookings. public_name is what customers see, so the rest of the staff list stays private.
create table if not exists public.booking_staff (
  person_id uuid primary key,
  business_id uuid not null,
  public_name text not null check (char_length(btrim(public_name)) between 1 and 40),
  foreign key (person_id, business_id) references public.people(id, business_id) on delete cascade
);
create index if not exists booking_staff_business_idx on public.booking_staff(business_id);

create table if not exists public.booking_closed_days (
  business_id uuid not null references public.businesses(id) on delete cascade,
  day date not null,
  primary key (business_id, day)
);

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  booking_no int not null,
  status text not null default 'new' check (status in ('new', 'confirmed', 'declined', 'cancelled', 'done', 'no_show')),
  source text not null default 'website' check (source in ('website', 'team')),
  service_id uuid references public.booking_services(id) on delete set null,
  -- Copied, so later changes to the service never rewrite an old booking.
  service_name text not null check (char_length(service_name) between 1 and 80),
  price numeric(12,2),
  person_id uuid,
  -- Whose time is used: the person's id, or the business's own id when the salon has listed nobody.
  -- It stays when a person is deleted, so old bookings never collide with each other.
  lane uuid not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  customer_name text not null check (char_length(btrim(customer_name)) between 1 and 100),
  phone text not null check (phone = '' or phone ~ '^[0-9+ -]{7,20}$'),
  note text not null default '' check (char_length(note) <= 300),
  notified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  check (ends_at > starts_at),
  check (source = 'team' or phone <> ''),
  unique (business_id, booking_no),
  foreign key (person_id, business_id) references public.people(id, business_id) on delete set null (person_id),
  -- The last line of defence: one person can never have two confirmed bookings at the same time.
  constraint bookings_no_double exclude using gist (
    lane extensions.gist_uuid_ops with =, tstzrange(starts_at, ends_at) with &&
  ) where (status in ('confirmed', 'done'))
);
create index if not exists bookings_business_time_idx on public.bookings(business_id, starts_at);
create index if not exists bookings_business_status_idx on public.bookings(business_id, status);

alter table public.booking_settings enable row level security;
alter table public.booking_services enable row level security;
alter table public.booking_staff enable row level security;
alter table public.booking_closed_days enable row level security;
alter table public.bookings enable row level security;

create policy booking_settings_select on public.booking_settings for select to authenticated using (public.is_member(business_id));
create policy booking_settings_insert on public.booking_settings for insert to authenticated
  with check (public.is_admin(business_id) and exists (select 1 from public.businesses b where b.id = business_id and public.is_salon_type(b.business_type)));
create policy booking_settings_update on public.booking_settings for update to authenticated
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));

create policy booking_services_select on public.booking_services for select to authenticated using (public.is_member(business_id));
create policy booking_services_insert on public.booking_services for insert to authenticated with check (public.is_admin(business_id));
create policy booking_services_update on public.booking_services for update to authenticated
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy booking_services_delete on public.booking_services for delete to authenticated using (public.is_admin(business_id));

create policy booking_staff_select on public.booking_staff for select to authenticated using (public.is_member(business_id));
create policy booking_staff_insert on public.booking_staff for insert to authenticated
  with check (public.is_admin(business_id) and exists (
    select 1 from public.people p where p.id = person_id and p.business_id = booking_staff.business_id and p.kind = 'staff'));
create policy booking_staff_update on public.booking_staff for update to authenticated
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy booking_staff_delete on public.booking_staff for delete to authenticated using (public.is_admin(business_id));

create policy booking_closed_days_select on public.booking_closed_days for select to authenticated using (public.is_member(business_id));
create policy booking_closed_days_insert on public.booking_closed_days for insert to authenticated with check (public.is_admin(business_id));
create policy booking_closed_days_delete on public.booking_closed_days for delete to authenticated using (public.is_admin(business_id));

create policy bookings_select on public.bookings for select to authenticated using (public.is_member(business_id));
create policy bookings_delete on public.bookings for delete to authenticated using (public.is_admin(business_id));

revoke all on public.booking_settings, public.booking_services, public.booking_staff, public.booking_closed_days, public.bookings
  from public, anon, authenticated;
grant select on public.booking_settings to authenticated;
-- next_no is left out, so booking numbers can only count up.
grant insert (business_id, is_open, hours, slot_minutes, notice_hours, days_ahead, intro),
      update (is_open, hours, slot_minutes, notice_hours, days_ahead, intro, updated_at) on public.booking_settings to authenticated;
grant select, delete on public.booking_services to authenticated;
grant insert (business_id, name, minutes, price, description, is_active, sort_order),
      update (name, minutes, price, description, is_active, sort_order) on public.booking_services to authenticated;
grant select, delete on public.booking_staff to authenticated;
grant insert (person_id, business_id, public_name), update (public_name) on public.booking_staff to authenticated;
grant select, insert, delete on public.booking_closed_days to authenticated;
-- Bookings are written only by the functions below.
grant select, delete on public.bookings to authenticated;

-- Internal: is this person (lane) free? The business's own lane clashes with everybody.
-- p_firm: look only at confirmed bookings (the salon decides between two requests for one time).
create or replace function public.booking_lane_free(
  p_business uuid, p_lane uuid, p_start timestamptz, p_end timestamptz, p_except uuid default null, p_firm boolean default false
) returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.bookings b
    where b.business_id = p_business
      and (b.lane = p_lane or b.lane = p_business or p_lane = p_business)
      and b.starts_at < p_end and b.ends_at > p_start
      and (p_except is null or b.id <> p_except)
      and (b.status in ('confirmed', 'done')
           or (not p_firm and b.status = 'new' and b.created_at > now() - interval '24 hours')));
$$;

-- Internal: the people customers can book now.
create or replace function public.booking_people(p_business uuid)
returns table (person_id uuid, public_name text) language sql stable security definer set search_path = public as $$
  select s.person_id, s.public_name
  from public.booking_staff s join public.people p on p.id = s.person_id
  where s.business_id = p_business and p.active and p.kind = 'staff'
  order by s.public_name, s.person_id;
$$;

-- Internal: who takes a booking at this time. p_person null means anybody: the free person with the fewest bookings that day.
-- Returns null when nobody is free.
create or replace function public.booking_pick_lane(
  p_business uuid, p_person uuid, p_start timestamptz, p_end timestamptz, p_firm boolean default false
) returns uuid language plpgsql stable security definer set search_path = public as $$
declare
  v_lane uuid;
begin
  if not exists (select 1 from public.booking_people(p_business)) then
    if p_person is null and public.booking_lane_free(p_business, p_business, p_start, p_end, null, p_firm) then
      return p_business;
    end if;
    return null;
  end if;
  select bp.person_id into v_lane
  from public.booking_people(p_business) bp
  where (p_person is null or bp.person_id = p_person)
    and public.booking_lane_free(p_business, bp.person_id, p_start, p_end, null, p_firm)
  order by (select count(*) from public.bookings b
            where b.lane = bp.person_id and b.status in ('new', 'confirmed')
              and (b.starts_at at time zone 'Asia/Kathmandu')::date = (p_start at time zone 'Asia/Kathmandu')::date),
           bp.public_name, bp.person_id
  limit 1;
  return v_lane;
end; $$;

-- Internal: the free start times on one day.
create or replace function public.booking_free_times(p_business uuid, p_minutes int, p_day date, p_person uuid)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  s public.booking_settings;
  h jsonb;
  v_start timestamptz;
  v_close timestamptz;
  v_out text[] := '{}';
begin
  select * into s from public.booking_settings x where x.business_id = p_business;
  if s.business_id is null or p_day is null or p_day < public.nepal_today() or p_day > public.nepal_today() + s.days_ahead
     or exists (select 1 from public.booking_closed_days c where c.business_id = p_business and c.day = p_day) then
    return v_out;
  end if;
  h := s.hours -> extract(dow from p_day)::int;
  if h is null or jsonb_typeof(h) <> 'object' then
    return v_out;
  end if;
  v_start := (p_day + (h ->> 'open')::time) at time zone 'Asia/Kathmandu';
  v_close := (p_day + (h ->> 'close')::time) at time zone 'Asia/Kathmandu';
  while v_start + make_interval(mins => p_minutes) <= v_close loop
    if v_start >= now() + make_interval(hours => s.notice_hours)
       and public.booking_pick_lane(p_business, p_person, v_start, v_start + make_interval(mins => p_minutes)) is not null then
      v_out := v_out || to_char(v_start at time zone 'Asia/Kathmandu', 'HH24:MI');
    end if;
    v_start := v_start + make_interval(mins => s.slot_minutes);
  end loop;
  return v_out;
end; $$;

-- What the public booking page shows. Null when there is no such salon.
create or replace function public.booking_page(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when coalesce(s.is_open, false) then jsonb_build_object(
           'salon', b.name, 'open', true, 'intro', s.intro, 'location', coalesce(b.location, ''), 'phone', coalesce(b.phone, ''),
           'today', public.nepal_today(), 'days_ahead', s.days_ahead,
           'open_weekdays', (select coalesce(jsonb_agg(e.ord - 1 order by e.ord), '[]'::jsonb)
                             from jsonb_array_elements(s.hours) with ordinality e(v, ord) where jsonb_typeof(e.v) = 'object'),
           'closed_days', (select coalesce(jsonb_agg(c.day order by c.day), '[]'::jsonb) from public.booking_closed_days c
                           where c.business_id = b.id and c.day >= public.nepal_today()),
           'services', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'minutes', v.minutes, 'price', v.price,
                                                                     'description', v.description) order by v.sort_order, v.created_at), '[]'::jsonb)
                        from public.booking_services v where v.business_id = b.id and v.is_active),
           'people', (select coalesce(jsonb_agg(jsonb_build_object('id', p.person_id, 'name', p.public_name)), '[]'::jsonb)
                      from public.booking_people(b.id) p))
         else jsonb_build_object('salon', b.name, 'open', false) end
  from public.businesses b left join public.booking_settings s on s.business_id = b.id
  where b.slug = p_slug and public.is_salon_type(b.business_type)
  limit 1;
$$;

create or replace function public.booking_slots(p_slug text, p_service uuid, p_day date, p_person uuid default null)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  v_business uuid;
  v_minutes int;
begin
  select b.id, v.minutes into v_business, v_minutes
  from public.businesses b
  join public.booking_settings s on s.business_id = b.id and s.is_open
  join public.booking_services v on v.business_id = b.id and v.id = p_service and v.is_active
  where b.slug = p_slug and public.is_salon_type(b.business_type);
  if v_business is null then
    return '{}';
  end if;
  return public.booking_free_times(v_business, v_minutes, p_day, p_person);
end; $$;

create or replace function public.request_booking(p_slug text, p_form jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  f jsonb := coalesce(p_form, '{}'::jsonb);
  v_business uuid;
  v_service public.booking_services;
  v_person uuid;
  v_day date;
  v_time text;
  v_start timestamptz;
  v_end timestamptz;
  v_lane uuid;
  v_no int;
  v_id uuid;
  v_name text;
  v_phone text;
  v_note text;
begin
  if jsonb_typeof(f) <> 'object' then
    raise exception 'Please try again.' using errcode = '22023';
  end if;
  -- The lock makes requests for one salon wait for each other, so two people cannot take the same time.
  select b.id into v_business
  from public.businesses b join public.booking_settings s on s.business_id = b.id
  where b.slug = p_slug and s.is_open and public.is_salon_type(b.business_type)
  for update of s;
  if v_business is null then
    raise exception 'This salon is not taking online bookings right now.' using errcode = '22023';
  end if;
  -- A box people never see. Automatic spam fills it in: answer as if all went well and keep nothing.
  if btrim(coalesce(f ->> 'website', '')) <> '' then
    return jsonb_build_object('ok', true);
  end if;

  v_name := btrim(coalesce(f ->> 'name', ''));
  v_phone := btrim(coalesce(f ->> 'phone', ''));
  v_note := btrim(coalesce(f ->> 'note', ''));
  v_time := coalesce(f ->> 'time', '');
  if char_length(v_name) not between 1 and 100 then
    raise exception 'Please enter your name.' using errcode = '22023';
  end if;
  if v_phone !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'Your note is too long (up to 300 letters).' using errcode = '22023';
  end if;
  begin
    select * into v_service from public.booking_services v
    where v.id = (f ->> 'service_id')::uuid and v.business_id = v_business and v.is_active;
    v_person := nullif(f ->> 'person_id', '')::uuid;
    v_day := (f ->> 'day')::date;
  exception when others then
    raise exception 'Please choose a service, a day and a time.' using errcode = '22023';
  end;
  if v_service.id is null then
    raise exception 'Please choose a service.' using errcode = '22023';
  end if;

  if (select count(*) from public.bookings b
      where b.business_id = v_business and b.source = 'website'
        and regexp_replace(b.phone, '\D', '', 'g') = regexp_replace(v_phone, '\D', '', 'g')
        and b.created_at > now() - interval '1 day') >= 3 then
    raise exception 'This phone number has already sent 3 requests today. Please call the salon.' using errcode = '54000';
  end if;
  if (select count(*) from public.bookings b
      where b.business_id = v_business and b.source = 'website' and b.created_at > now() - interval '1 hour') >= 40 then
    raise exception 'The salon is receiving many requests right now. Please call instead.' using errcode = '54000';
  end if;

  if v_day is null or not (v_time = any (public.booking_free_times(v_business, v_service.minutes, v_day, v_person))) then
    raise exception 'Sorry, that time is no longer free. Please choose another.' using errcode = '22023';
  end if;
  v_start := (v_day + v_time::time) at time zone 'Asia/Kathmandu';
  v_end := v_start + make_interval(mins => v_service.minutes);
  v_lane := public.booking_pick_lane(v_business, v_person, v_start, v_end);

  update public.booking_settings s set next_no = s.next_no + 1 where s.business_id = v_business returning s.next_no - 1 into v_no;
  insert into public.bookings (business_id, booking_no, service_id, service_name, price, person_id, lane, starts_at, ends_at,
                               customer_name, phone, note)
    values (v_business, v_no, v_service.id, btrim(v_service.name), v_service.price, nullif(v_lane, v_business), v_lane, v_start, v_end,
            v_name, v_phone, v_note)
    returning id into v_id;
  -- The id only lets the website ask for the salon's phone alert (claim_booking_alert). Visitors cannot read bookings.
  return jsonb_build_object('ok', true, 'reference', v_no, 'id', v_id);
end; $$;

-- A phone or walk-in booking, confirmed at once. The team may book outside opening hours, but never over another booking.
create or replace function public.add_booking(p_business_id uuid, p_form jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  f jsonb := coalesce(p_form, '{}'::jsonb);
  v_service public.booking_services;
  v_person uuid;
  v_start timestamptz;
  v_end timestamptz;
  v_lane uuid;
  v_no int;
  v_id uuid;
  v_name text := btrim(coalesce(f ->> 'name', ''));
  v_phone text := btrim(coalesce(f ->> 'phone', ''));
  v_note text := btrim(coalesce(f ->> 'note', ''));
begin
  if not public.is_member(p_business_id) then
    raise exception 'Only the salon''s team can add bookings.' using errcode = '42501';
  end if;
  perform 1 from public.booking_settings s where s.business_id = p_business_id for update;
  if not found then
    raise exception 'Set your opening hours first.' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 100 then
    raise exception 'Enter the customer''s name.' using errcode = '22023';
  end if;
  if v_phone <> '' and v_phone !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Check the phone number.' using errcode = '22023';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'The note can have up to 300 letters.' using errcode = '22023';
  end if;
  begin
    select * into v_service from public.booking_services v where v.id = (f ->> 'service_id')::uuid and v.business_id = p_business_id;
    v_person := nullif(f ->> 'person_id', '')::uuid;
    v_start := ((f ->> 'day')::date + (f ->> 'time')::time) at time zone 'Asia/Kathmandu';
  exception when others then
    raise exception 'Choose a service, a day and a time.' using errcode = '22023';
  end;
  if v_service.id is null or v_start is null then
    raise exception 'Choose a service, a day and a time.' using errcode = '22023';
  end if;
  if v_start < now() - interval '1 day' or v_start > now() + interval '1 year' then
    raise exception 'Choose a day from today up to one year ahead.' using errcode = '22023';
  end if;
  v_end := v_start + make_interval(mins => v_service.minutes);
  -- Requests still waiting also count here, so a phone booking does not quietly take a website customer's time.
  v_lane := public.booking_pick_lane(p_business_id, v_person, v_start, v_end);
  if v_lane is null then
    raise exception 'That time is already taken. Choose another time or person.' using errcode = '22023';
  end if;
  update public.booking_settings s set next_no = s.next_no + 1 where s.business_id = p_business_id returning s.next_no - 1 into v_no;
  insert into public.bookings (business_id, booking_no, status, source, service_id, service_name, price, person_id, lane, starts_at, ends_at,
                               customer_name, phone, note, decided_by)
    values (p_business_id, v_no, 'confirmed', 'team', v_service.id, btrim(v_service.name), v_service.price, nullif(v_lane, p_business_id), v_lane,
            v_start, v_end, v_name, v_phone, v_note, auth.uid())
    returning id into v_id;
  return v_id;
end; $$;

-- Confirm, decline, cancel or finish a booking. Optionally give it to another person or move it (day and time, Nepal time).
create or replace function public.answer_booking(
  p_id uuid, p_status text, p_person uuid default null, p_day date default null, p_time text default null
) returns void language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
  v_start timestamptz;
  v_end timestamptz;
  v_lane uuid;
begin
  select * into b from public.bookings x where x.id = p_id;
  if b.id is null or not public.is_member(b.business_id) then
    raise exception 'Only the salon''s team can answer bookings.' using errcode = '42501';
  end if;
  perform 1 from public.booking_settings s where s.business_id = b.business_id for update;
  select * into b from public.bookings x where x.id = p_id for update;
  if b.id is null then
    raise exception 'This booking was deleted.' using errcode = '22023';
  end if;
  if p_status is null or p_status not in ('confirmed', 'declined', 'cancelled', 'done', 'no_show') then
    raise exception 'Choose a status.' using errcode = '22023';
  end if;
  if p_status in ('done', 'no_show') and b.starts_at > now() then
    raise exception 'This booking has not started yet.' using errcode = '22023';
  end if;
  v_start := b.starts_at;
  v_lane := b.lane;
  if p_day is not null or p_time is not null then
    if p_day is null or coalesce(p_time, '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
      raise exception 'Choose a day and a time.' using errcode = '22023';
    end if;
    v_start := (p_day + p_time::time) at time zone 'Asia/Kathmandu';
    if v_start <> b.starts_at and (v_start < now() or v_start > now() + interval '1 year') then
      raise exception 'Choose a time in the future, up to one year ahead.' using errcode = '22023';
    end if;
  end if;
  v_end := v_start + (b.ends_at - b.starts_at);
  if p_person is not null and p_person <> b.lane then
    if not exists (select 1 from public.booking_people(b.business_id) bp where bp.person_id = p_person) then
      raise exception 'Choose someone who takes bookings.' using errcode = '22023';
    end if;
    v_lane := p_person;
  end if;
  if p_status in ('confirmed', 'done') and not public.booking_lane_free(b.business_id, v_lane, v_start, v_end, b.id, true) then
    raise exception 'That time is already taken. Choose another time or person.' using errcode = '22023';
  end if;
  update public.bookings
     set status = p_status, starts_at = v_start, ends_at = v_end, lane = v_lane,
         person_id = case when v_lane = b.lane then b.person_id else v_lane end,
         decided_by = auth.uid(), updated_at = now()
   where id = p_id;
end; $$;

-- Used only by the notify-enquiry edge function (service role), like claim_enquiry_alert in 0010:
-- each fresh request is announced once.
create or replace function public.claim_booking_alert(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.bookings;
begin
  update public.bookings b set notified_at = now()
  where b.id = p_id and b.source = 'website' and b.notified_at is null and b.created_at > now() - interval '10 minutes'
  returning * into v;
  if v.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'name', v.customer_name,
    'service', v.service_name,
    'at', to_char(v.starts_at at time zone 'Asia/Kathmandu', 'FMDD Mon, HH12:MI AM'),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s
      join public.memberships m on m.business_id = s.business_id and m.user_id = s.user_id
      where s.business_id = v.business_id), '[]'::jsonb));
end; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'booking_lane_free(uuid, uuid, timestamptz, timestamptz, uuid, boolean)', 'booking_people(uuid)',
    'booking_pick_lane(uuid, uuid, timestamptz, timestamptz, boolean)', 'booking_free_times(uuid, int, date, uuid)',
    'claim_booking_alert(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['add_booking(uuid, jsonb)', 'answer_booking(uuid, text, uuid, date, text)', 'booking_hours_ok(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['booking_page(text)', 'booking_slots(text, uuid, date, uuid)', 'request_booking(text, jsonb)', 'is_salon_type(text)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.claim_booking_alert(uuid) to service_role;
