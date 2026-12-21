-- 0010: alerts for new enquiries (Web Push to the owner's phone or computer).
-- Additive only: a new table, a new column and two new functions; submit_enquiry now also returns the id.

-- 1. Devices that asked for alerts. One row per browser per business.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh text not null check (char_length(p256dh) between 20 and 200),
  auth text not null check (char_length(auth) between 8 and 100),
  created_at timestamptz not null default now(),
  unique (business_id, endpoint)
);
create index if not exists push_subscriptions_business_idx on public.push_subscriptions (business_id);

alter table public.push_subscriptions enable row level security;

-- A member manages only their own devices, and only for a business they belong to.
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using (user_id = auth.uid() and public.is_member(business_id));
create policy push_subscriptions_insert on public.push_subscriptions
  for insert to authenticated with check (user_id = auth.uid() and public.is_member(business_id));
create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated using (user_id = auth.uid());

revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, delete on public.push_subscriptions to authenticated;

-- 2. Each enquiry is announced at most once.
alter table public.enquiries add column if not exists notified_at timestamptz;

-- 3. Used only by the notify-enquiry edge function (service role). It marks a FRESH enquiry as
-- announced and returns what the alert needs, plus the devices of people who are still members.
-- An old or already-announced enquiry returns null, so repeating the call sends nothing.
create or replace function public.claim_enquiry_alert(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
begin
  update enquiries e set notified_at = now()
  where e.id = p_id and e.notified_at is null and e.created_at > now() - interval '10 minutes'
  returning e.business_id, e.kind, e.name, e.subject into v_row;
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'kind', v_row.kind,
    'name', v_row.name,
    'subject', v_row.subject,
    'business', (select b.name from businesses b where b.id = v_row.business_id),
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from push_subscriptions s
      join memberships m on m.business_id = s.business_id and m.user_id = s.user_id
      where s.business_id = v_row.business_id
    ), '[]'::jsonb)
  );
end;
$$;

-- 4. Devices the push service says are gone (uninstalled browser, alerts turned off) are removed.
create or replace function public.forget_push_endpoints(p_endpoints text[])
returns void
language sql
security definer
set search_path = public
as $$
  delete from push_subscriptions where endpoint = any (p_endpoints);
$$;

revoke all on function public.claim_enquiry_alert(uuid) from public, anon, authenticated;
revoke all on function public.forget_push_endpoints(text[]) from public, anon, authenticated;
grant execute on function public.claim_enquiry_alert(uuid) to service_role;
grant execute on function public.forget_push_endpoints(text[]) to service_role;

-- 5. submit_enquiry, unchanged except that it returns the new enquiry's id.
create or replace function public.submit_enquiry(
  p_slug text, p_kind text, p_name text, p_phone text, p_email text,
  p_subject text, p_message text, p_preferred_time text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business uuid;
  v_kind text := coalesce(nullif(btrim(p_kind), ''), 'enquiry');
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_email text := btrim(coalesce(p_email, ''));
  v_subject text := btrim(coalesce(p_subject, ''));
  v_message text := btrim(coalesce(p_message, ''));
  v_time text := btrim(coalesce(p_preferred_time, ''));
  v_id uuid;
begin
  select b.id into v_business
  from businesses b join websites w on w.business_id = b.id
  where b.slug = p_slug and w.is_published = true
  limit 1;
  if v_business is null then
    raise exception 'This website is not taking messages right now.';
  end if;

  if v_kind not in ('enquiry', 'admission', 'consultation') then
    raise exception 'Please try again.';
  end if;
  if char_length(v_name) < 1 or char_length(v_name) > 100 then
    raise exception 'Please enter your name.';
  end if;
  if v_phone !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Please enter a valid phone number.';
  end if;
  if v_email <> '' and (char_length(v_email) > 100 or v_email !~ '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[^[:space:]@<>"]+$') then
    raise exception 'Please check your email address.';
  end if;
  if char_length(v_subject) > 100 or char_length(v_time) > 60 then
    raise exception 'Some answers are too long.';
  end if;
  if char_length(v_message) > 1000 then
    raise exception 'Your message is too long.';
  end if;

  -- One person cannot flood a business: 3 messages an hour per phone number.
  if (select count(*) from enquiries
      where business_id = v_business and phone = v_phone
        and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'You have already sent us a message. We will contact you soon.';
  end if;
  -- And a business cannot be flooded by many numbers: 60 messages an hour in total.
  if (select count(*) from enquiries
      where business_id = v_business and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'We are receiving many messages right now. Please call us instead.';
  end if;

  insert into enquiries (business_id, kind, name, phone, email, subject, message, preferred_time)
  values (v_business, v_kind, v_name, v_phone, v_email, v_subject, v_message, v_time)
  returning id into v_id;

  -- The id lets the website ask for the owner's alert (see claim_enquiry_alert). It reveals nothing:
  -- visitors still cannot read enquiries.
  return jsonb_build_object('ok', true, 'id', v_id);
end;
$$;

revoke all on function public.submit_enquiry(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_enquiry(text, text, text, text, text, text, text, text) to anon, authenticated;
