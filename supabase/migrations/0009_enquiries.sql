-- NIRMAAN step 9: enquiries (admission enquiries for schools, consultation requests,
-- general questions) sent from a published website's form.
--
-- Security model, the same as orders:
--   * Visitors have NO table access. They can only call submit_enquiry(), which checks
--     every field, only works for PUBLISHED websites, and limits how many messages arrive.
--   * Members of the business can read its enquiries and change ONLY the status.
-- Safe to run more than once.

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null default 'enquiry' check (kind in ('enquiry', 'admission', 'consultation')),
  name text not null check (char_length(name) between 1 and 100),
  phone text not null check (phone ~ '^[0-9+ -]{7,20}$'),
  email text not null default '' check (char_length(email) <= 100),
  subject text not null default '' check (char_length(subject) <= 100),
  message text not null default '' check (char_length(message) <= 1000),
  preferred_time text not null default '' check (char_length(preferred_time) <= 60),
  status text not null default 'new' check (status in ('new', 'contacted', 'closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists enquiries_business_created_idx on public.enquiries(business_id, created_at desc);

alter table public.enquiries enable row level security;

drop policy if exists "enquiries_select" on public.enquiries;
drop policy if exists "enquiries_update" on public.enquiries;

create policy "enquiries_select" on public.enquiries for select
  using (public.is_member(business_id));
create policy "enquiries_update" on public.enquiries for update
  using (public.is_member(business_id)) with check (public.is_member(business_id));

-- 0008 removed default browser permissions, so grant exactly what the app uses.
revoke all on public.enquiries from anon, authenticated;
grant select on public.enquiries to authenticated;
grant update (status, updated_at) on public.enquiries to authenticated;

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
  values (v_business, v_kind, v_name, v_phone, v_email, v_subject, v_message, v_time);

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.submit_enquiry(text, text, text, text, text, text, text, text) from public;
grant execute on function public.submit_enquiry(text, text, text, text, text, text, text, text) to anon, authenticated;
