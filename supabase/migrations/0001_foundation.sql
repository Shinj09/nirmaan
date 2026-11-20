-- NIRMAAN foundation: profiles, businesses, memberships + Row Level Security.
-- Run once in Supabase: SQL Editor > New query > paste > Run.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete restrict,
  name text not null,
  slug text not null unique,
  business_type text,
  description text,
  location text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'staff' check (role in ('owner','admin','staff')),
  created_at timestamptz not null default now(),
  unique (business_id, user_id)
);

create index if not exists memberships_user_idx on public.memberships(user_id);
create index if not exists memberships_business_idx on public.memberships(business_id);

create or replace function public.is_member(bid uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.memberships m where m.business_id = bid and m.user_id = auth.uid());
$$;

create or replace function public.is_admin(bid uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.memberships m
                 where m.business_id = bid and m.user_id = auth.uid() and m.role in ('owner','admin'));
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.handle_new_business()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.memberships (business_id, user_id, role)
  values (new.id, new.owner_id, 'owner')
  on conflict do nothing;
  return new;
end; $$;

drop trigger if exists on_business_created on public.businesses;
create trigger on_business_created after insert on public.businesses
  for each row execute function public.handle_new_business();

alter table public.profiles    enable row level security;
alter table public.businesses  enable row level security;
alter table public.memberships enable row level security;

drop policy if exists "profiles_select_own" on public.profiles;
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_select_own" on public.profiles for select using (id = auth.uid());
create policy "profiles_update_own" on public.profiles for update using (id = auth.uid());

drop policy if exists "businesses_select" on public.businesses;
drop policy if exists "businesses_insert" on public.businesses;
drop policy if exists "businesses_update" on public.businesses;
create policy "businesses_select" on public.businesses for select
  using (owner_id = auth.uid() or public.is_member(id));
create policy "businesses_insert" on public.businesses for insert
  with check (owner_id = auth.uid());
create policy "businesses_update" on public.businesses for update
  using (public.is_admin(id));

drop policy if exists "memberships_select_own" on public.memberships;
create policy "memberships_select_own" on public.memberships for select
  using (user_id = auth.uid() or public.is_admin(business_id));
  grant usage on schema public to authenticated;

grant select on public.memberships to authenticated;
grant select, insert, update on public.businesses to authenticated;
grant select, update on public.profiles to authenticated;