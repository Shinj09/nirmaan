-- Official business details: what payment companies ask for, and what an online seller shows on its website.
-- No identity papers, citizenship numbers or bank details are stored here on purpose.
create table if not exists public.business_details (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  legal_name text not null default '' check (char_length(legal_name) <= 150),
  entity_type text not null default '' check (entity_type in ('', 'sole', 'partnership', 'private_limited', 'public_limited', 'cooperative', 'ngo', 'public_school', 'other')),
  registration_no text not null default '' check (char_length(registration_no) <= 60),
  registered_with text not null default '' check (char_length(registered_with) <= 100),
  pan_no text not null default '' check (pan_no = '' or pan_no ~ '^[0-9]{9}$'),
  vat_registered boolean not null default false,
  licence_no text not null default '' check (char_length(licence_no) <= 60),
  listing_no text not null default '' check (char_length(listing_no) <= 60),
  province text not null default '' check (province in ('', 'Koshi', 'Madhesh', 'Bagmati', 'Gandaki', 'Lumbini', 'Karnali', 'Sudurpashchim')),
  district text not null default '' check (char_length(district) <= 60),
  local_address text not null default '' check (char_length(local_address) <= 200),
  contact_name text not null default '' check (char_length(contact_name) <= 100),
  contact_role text not null default '' check (char_length(contact_role) <= 60),
  contact_phone text not null default '' check (contact_phone = '' or contact_phone ~ '^[0-9+ -]{7,20}$'),
  contact_email text not null default '' check (contact_email = '' or (char_length(contact_email) <= 100 and contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  complaint_name text not null default '' check (char_length(complaint_name) <= 100),
  complaint_phone text not null default '' check (complaint_phone = '' or complaint_phone ~ '^[0-9+ -]{7,20}$'),
  complaint_email text not null default '' check (complaint_email = '' or (char_length(complaint_email) <= 100 and complaint_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  show_on_site boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.business_details enable row level security;
revoke all on public.business_details from anon, authenticated;
grant select, insert, update on public.business_details to authenticated;
drop policy if exists business_details_select on public.business_details;
drop policy if exists business_details_insert on public.business_details;
drop policy if exists business_details_update on public.business_details;
create policy business_details_select on public.business_details for select using (public.is_admin(business_id));
create policy business_details_insert on public.business_details for insert with check (public.is_admin(business_id));
create policy business_details_update on public.business_details for update using (public.is_admin(business_id)) with check (public.is_admin(business_id));

-- What visitors see: only for a published website, only when the owner switched it on, and never the private contact person.
create or replace function public.public_business_details(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'legal_name', coalesce(nullif(d.legal_name, ''), b.name), 'registration_no', d.registration_no, 'registered_with', d.registered_with,
    'pan_no', d.pan_no, 'vat_registered', d.vat_registered, 'licence_no', d.licence_no, 'listing_no', d.listing_no,
    'address', concat_ws(', ', nullif(d.local_address, ''), nullif(d.district, ''), nullif(d.province, '')),
    'complaint_name', d.complaint_name, 'complaint_phone', d.complaint_phone, 'complaint_email', d.complaint_email)
  from public.business_details d
  join public.businesses b on b.id = d.business_id
  join public.websites w on w.business_id = b.id
  where b.slug = p_slug and w.is_published and d.show_on_site;
$$;
revoke execute on function public.public_business_details(text) from public;
grant execute on function public.public_business_details(text) to anon, authenticated;

-- A person's own phone number. Only they can read it (the rules of profiles stay as they are).
alter table public.profiles add column if not exists phone text not null default '' check (phone = '' or phone ~ '^[0-9+ -]{7,20}$');
grant update (phone) on public.profiles to authenticated;
