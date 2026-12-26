-- Reminders. Additive only.
--   Salons : each evening the team's devices get one alert about tomorrow's confirmed bookings. The team then sends each
--            customer a ready-written WhatsApp message with one tap; nothing is sent to customers by itself.
--   Schools: parents who turned alerts on get one alert up to 3 days before a bill's due date, and one when it is 3 days
--            late and still unpaid. Off until the owner or an admin switches it on.
--
-- How it runs: pg_cron calls run_reminders() every 10 minutes in the evening; that asks the send-reminders edge function
-- to call claim_due_reminders(), which marks what is due as sent and returns it. Every reminder is claimed once, and only
-- between 6 and 9 pm in Nepal, so an extra call from anybody can never send anything twice or at another time.

create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- 1. Parents may turn on alerts for their own device. Team alerts never reach them: those join memberships.
create or replace function public.is_guardian_at(p_business uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.guardian_links l join public.people p on p.id = l.person_id
                 where l.business_id = p_business and l.user_id = auth.uid() and p.active and p.kind = 'student');
$$;
revoke execute on function public.is_guardian_at(uuid) from public, anon;
grant execute on function public.is_guardian_at(uuid) to authenticated;

drop policy if exists push_subscriptions_select on public.push_subscriptions;
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid() and (public.is_member(business_id) or public.is_guardian_at(business_id)));
drop policy if exists push_subscriptions_insert on public.push_subscriptions;
create policy push_subscriptions_insert on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid() and (public.is_member(business_id) or public.is_guardian_at(business_id)));

-- 2. Salon bookings.
alter table public.booking_settings
  add column if not exists evening_alert boolean not null default true,
  add column if not exists evening_alert_for date; -- the day the last alert was about
grant update (evening_alert) on public.booking_settings to authenticated;

alter table public.bookings add column if not exists reminded_at timestamptz;

-- A booking moved to another time needs a new reminder.
create or replace function public.forget_booking_reminder() returns trigger language plpgsql set search_path = public as $$
begin
  if new.starts_at is distinct from old.starts_at then
    new.reminded_at := null;
  end if;
  return new;
end; $$;
drop trigger if exists forget_booking_reminder on public.bookings;
create trigger forget_booking_reminder before update of starts_at on public.bookings for each row execute function public.forget_booking_reminder();
revoke execute on function public.forget_booking_reminder() from public, anon, authenticated;

-- "Somebody in the team opened the WhatsApp reminder", so two people do not both write to the customer.
create or replace function public.mark_booking_reminded(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b public.bookings;
begin
  select * into b from public.bookings x where x.id = p_id;
  if b.id is null or not public.is_member(b.business_id) then
    raise exception 'Only the salon''s team can do this.' using errcode = '42501';
  end if;
  if b.status <> 'confirmed' or b.starts_at <= now() then
    raise exception 'Only a confirmed booking that has not started can be reminded.' using errcode = '22023';
  end if;
  update public.bookings set reminded_at = now() where id = p_id;
end; $$;
revoke execute on function public.mark_booking_reminded(uuid) from public, anon;
grant execute on function public.mark_booking_reminded(uuid) to authenticated;

-- 3. School fees.
create table if not exists public.fee_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  reminders_on boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.fee_settings enable row level security;
create policy fee_settings_select on public.fee_settings for select to authenticated using (public.is_admin(business_id));
create policy fee_settings_insert on public.fee_settings for insert to authenticated with check (public.is_admin(business_id));
create policy fee_settings_update on public.fee_settings for update to authenticated
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));
revoke all on public.fee_settings from public, anon, authenticated;
grant select, insert (business_id, reminders_on), update (reminders_on, updated_at) on public.fee_settings to authenticated;

-- What was already sent. Only the functions below use it.
create table if not exists public.fee_reminders (
  bill_id uuid not null references public.fee_bills(id) on delete cascade,
  stage text not null check (stage in ('before', 'late')),
  sent_at timestamptz not null default now(),
  primary key (bill_id, stage)
);
alter table public.fee_reminders enable row level security;
revoke all on public.fee_reminders from public, anon, authenticated;
create index if not exists fee_bills_due_idx on public.fee_bills(due_on) where cancelled_at is null and due_on is not null;

-- 4. What is due now. p_now is there for the tests.
create or replace function public.claim_due_reminders(p_now timestamptz default now())
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_today date := (p_now at time zone 'Asia/Kathmandu')::date;
  v_hour int := extract(hour from p_now at time zone 'Asia/Kathmandu');
  v_from timestamptz := (v_today + 1)::timestamp at time zone 'Asia/Kathmandu';
  v_to timestamptz := (v_today + 2)::timestamp at time zone 'Asia/Kathmandu';
  v_salons jsonb;
  v_fees jsonb;
begin
  if v_hour not between 18 and 20 then
    return '[]'::jsonb;
  end if;

  with due as (
    select s.business_id from public.booking_settings s
    where s.evening_alert and s.evening_alert_for is distinct from v_today + 1
      and exists (select 1 from public.bookings b where b.business_id = s.business_id and b.status = 'confirmed'
                  and b.starts_at >= v_from and b.starts_at < v_to)
      and exists (select 1 from public.push_subscriptions d join public.memberships m on m.business_id = d.business_id and m.user_id = d.user_id
                  where d.business_id = s.business_id)
    limit 200
    for update of s skip locked
  ), claimed as (
    update public.booking_settings s set evening_alert_for = v_today + 1 from due where s.business_id = due.business_id
    returning s.business_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'kind', 'bookings', 'business', c.business_id, 'day', v_today + 1,
      'count', (select count(*) from public.bookings b where b.business_id = c.business_id and b.status = 'confirmed'
                and b.starts_at >= v_from and b.starts_at < v_to),
      'devices', (select jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth))
                  from public.push_subscriptions d join public.memberships m on m.business_id = d.business_id and m.user_id = d.user_id
                  where d.business_id = c.business_id))), '[]'::jsonb) into v_salons
  from claimed c;

  -- Payments are not tied to one bill, so they count towards the oldest bills first: a bill is unpaid when everything
  -- billed up to its due date is more than everything paid.
  with due as (
    select b.id, case when b.due_on > v_today then 'before' else 'late' end as stage
    from public.fee_bills b
    join public.fee_settings f on f.business_id = b.business_id and f.reminders_on
    join public.people p on p.id = b.person_id and p.active and p.kind = 'student'
    where b.cancelled_at is null
      and (b.due_on between v_today + 1 and v_today + 3 or b.due_on between v_today - 6 and v_today - 3)
      and not exists (select 1 from public.fee_reminders r where r.bill_id = b.id
                      and r.stage = case when b.due_on > v_today then 'before' else 'late' end)
      and exists (select 1 from public.guardian_links g join public.push_subscriptions d on d.business_id = g.business_id and d.user_id = g.user_id
                  where g.person_id = b.person_id)
      and (select coalesce(sum(l.amount), 0) from public.fee_bills o join public.fee_bill_lines l on l.bill_id = o.id
           where o.person_id = b.person_id and o.cancelled_at is null and coalesce(o.due_on, o.issued_on) <= b.due_on)
        > (select coalesce(sum(y.amount), 0) from public.fee_payments y where y.person_id = b.person_id and y.voided_at is null)
    order by b.due_on, b.id
    limit 200
  ), claimed as (
    insert into public.fee_reminders (bill_id, stage) select id, stage from due on conflict do nothing returning bill_id, stage
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'kind', 'fee', 'stage', c.stage, 'business', b.business_id, 'school', s.name, 'period', b.period, 'due_on', b.due_on,
      'devices', (select jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth))
                  from public.guardian_links g join public.push_subscriptions d on d.business_id = g.business_id and d.user_id = g.user_id
                  where g.person_id = b.person_id))), '[]'::jsonb) into v_fees
  from claimed c join public.fee_bills b on b.id = c.bill_id join public.businesses s on s.id = b.business_id;

  return v_salons || v_fees;
end; $$;
revoke execute on function public.claim_due_reminders(timestamptz) from public, anon, authenticated;
grant execute on function public.claim_due_reminders(timestamptz) to service_role;

-- 5. The clock. The address of the edge function is set once on each server by hand, so a copy of this database on a
-- developer's computer never calls the real one. With no address, nothing is sent.
create table if not exists public.reminder_config (
  id boolean primary key default true check (id),
  function_url text not null check (function_url ~ '^https://[a-z0-9]+\.supabase\.co/functions/v1/send-reminders$')
);
alter table public.reminder_config enable row level security;
revoke all on public.reminder_config from public, anon, authenticated;

create or replace function public.run_reminders()
returns void language plpgsql security definer set search_path = public as $$
declare
  v_url text;
begin
  if extract(hour from now() at time zone 'Asia/Kathmandu') not between 18 and 20 then
    return;
  end if;
  select function_url into v_url from public.reminder_config;
  if v_url is not null then
    perform net.http_post(url := v_url, headers := '{"Content-Type": "application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 30000);
  end if;
end; $$;
revoke execute on function public.run_reminders() from public, anon, authenticated;

-- 12:00 to 15:50 UTC covers 6 to 9 pm in Nepal.
select cron.schedule('send-reminders', '*/10 12-15 * * *', 'select public.run_reminders()');
