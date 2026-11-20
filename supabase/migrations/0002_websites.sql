-- NIRMAAN step 2: websites table + public read access for published sites.

create table if not exists public.websites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  config jsonb not null,
  is_published boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists websites_business_idx on public.websites(business_id);

alter table public.websites enable row level security;

drop policy if exists "websites_select" on public.websites;
drop policy if exists "websites_insert" on public.websites;
drop policy if exists "websites_update" on public.websites;

-- Only members of the business can read its website row (including drafts).
create policy "websites_select" on public.websites for select
  using (public.is_member(business_id));
-- Only owners/admins can create or change it.
create policy "websites_insert" on public.websites for insert
  with check (public.is_admin(business_id));
create policy "websites_update" on public.websites for update
  using (public.is_admin(business_id));

grant select, insert, update on public.websites to authenticated;

-- Public visitors never touch the table directly.
-- They call this function, which returns ONLY the config of a PUBLISHED website.
create or replace function public.get_public_site(p_slug text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select w.config
  from public.websites w
  join public.businesses b on b.id = w.business_id
  where b.slug = p_slug and w.is_published = true
  limit 1;
$$;

revoke all on function public.get_public_site(text) from public;
grant execute on function public.get_public_site(text) to anon, authenticated;