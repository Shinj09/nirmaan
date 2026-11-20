-- NIRMAAN step 3: products (menu items) + public read for published sites.

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '' check (char_length(description) <= 300),
  price numeric(12,2) not null check (price >= 0),
  category text not null default '' check (char_length(category) <= 60),
  image_url text,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists products_business_idx on public.products(business_id);

alter table public.products enable row level security;

drop policy if exists "products_select" on public.products;
drop policy if exists "products_insert" on public.products;
drop policy if exists "products_update" on public.products;
drop policy if exists "products_delete" on public.products;

create policy "products_select" on public.products for select
  using (public.is_member(business_id));
create policy "products_insert" on public.products for insert
  with check (public.is_admin(business_id));
create policy "products_update" on public.products for update
  using (public.is_admin(business_id));
create policy "products_delete" on public.products for delete
  using (public.is_admin(business_id));

grant select, insert, update, delete on public.products to authenticated;

-- Public visitors call this. It returns only AVAILABLE items of a PUBLISHED site.
create or replace function public.get_public_products(p_slug text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'description', p.description,
        'price', p.price,
        'category', p.category,
        'image_url', p.image_url
      ) order by p.sort_order, p.created_at
    ),
    '[]'::jsonb
  )
  from public.products p
  join public.businesses b on b.id = p.business_id
  join public.websites w on w.business_id = b.id
  where b.slug = p_slug and w.is_published = true and p.is_available = true;
$$;

revoke all on function public.get_public_products(text) from public;
grant execute on function public.get_public_products(text) to anon, authenticated;