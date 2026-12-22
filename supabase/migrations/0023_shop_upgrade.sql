-- NIRMAAN step 23: shop upgrade.
-- Products get a sold-out switch, a was-price, a brand, a badge and up to 4 more photos (5 in all).
--
-- Two switches, two meanings:
--   is_available = false  "Hidden from website": never listed, never orderable (unchanged since 0003).
--   in_stock     = false  "Sold out": still listed, shown greyed out, and the database refuses to order it.
-- Customers always pay products.price. The was-price (compare_at_price) is only shown, crossed out.

alter table public.products
  add column if not exists in_stock boolean not null default true,
  add column if not exists compare_at_price numeric(12,2),
  add column if not exists brand text not null default '',
  add column if not exists badge text not null default '',
  add column if not exists gallery text[] not null default '{}';

-- A photo the app uploaded for this business:
-- https://<project>/storage/v1/object/public/business-media/<business id>/<random id>.<jpg|jpeg|png|webp>
-- (coalesce: a missing value gives false, because a check that is null would pass.)
create or replace function public.is_business_photo(p_url text, p_business uuid)
returns boolean language sql immutable set search_path = public as $$
  select coalesce(
    char_length(p_url) <= 500
    and p_url ~ ('^https://[^/?#]+/storage/v1/object/public/business-media/' || p_business::text
                 || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$'),
    false);
$$;

-- The extra photos: at most 4, each one of this business's own uploads, none twice.
create or replace function public.product_gallery_ok(p_gallery text[], p_business uuid)
returns boolean language sql immutable set search_path = public as $$
  select cardinality(coalesce(p_gallery, '{}')) <= 4
     and not exists (select 1 from unnest(coalesce(p_gallery, '{}')) u where not public.is_business_photo(u, p_business))
     and (select count(distinct u) from unnest(coalesce(p_gallery, '{}')) u) = cardinality(coalesce(p_gallery, '{}'));
$$;

-- Both run inside the checks below, which run as the signed-in owner or admin.
revoke execute on function public.is_business_photo(text, uuid) from public, anon;
grant execute on function public.is_business_photo(text, uuid) to authenticated;
revoke execute on function public.product_gallery_ok(text[], uuid) from public, anon;
grant execute on function public.product_gallery_ok(text[], uuid) to authenticated;

alter table public.products drop constraint if exists products_compare_at_price_check;
alter table public.products add constraint products_compare_at_price_check
  check (compare_at_price is null or compare_at_price >= 0);
alter table public.products drop constraint if exists products_brand_check;
alter table public.products add constraint products_brand_check check (char_length(brand) <= 60);
-- Badges come from a fixed list, so every shop's labels look the same and can be translated.
alter table public.products drop constraint if exists products_badge_check;
alter table public.products add constraint products_badge_check check (badge in ('', 'new', 'bestseller', 'limited'));
alter table public.products drop constraint if exists products_gallery_check;
alter table public.products add constraint products_gallery_check check (public.product_gallery_ok(gallery, business_id));
-- The main photo had no check since 0003. Every writer in the app uploads to the business's own folder.
alter table public.products drop constraint if exists products_image_url_check;
alter table public.products add constraint products_image_url_check
  check (image_url is null or public.is_business_photo(image_url, business_id));

-- What a website visitor sees of one item. One place, so the live website and preview links always match.
create or replace function public.public_product(p public.products)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'description', p.description,
    'price', p.price,
    'category', p.category,
    'image_url', p.image_url,
    'in_stock', p.in_stock,
    'compare_at_price', p.compare_at_price,
    'brand', p.brand,
    'badge', p.badge,
    'gallery', to_jsonb(p.gallery)
  );
$$;
-- Only the two functions below use it.
revoke execute on function public.public_product(public.products) from public, anon, authenticated;

-- Public visitors call this. It lists the items of a PUBLISHED site that are not hidden.
-- Sold-out items are listed too (in_stock false), so the website can show them greyed out.
create or replace function public.get_public_products(p_slug text)
returns jsonb
language sql
security definer
set search_path = public
stable
as $$
  select coalesce(jsonb_agg(public.public_product(p) order by p.sort_order, p.created_at), '[]'::jsonb)
  from public.products p
  join public.businesses b on b.id = p.business_id
  join public.websites w on w.business_id = b.id
  where b.slug = p_slug and w.is_published = true and p.is_available = true;
$$;

revoke all on function public.get_public_products(text) from public;
grant execute on function public.get_public_products(text) to anon, authenticated;

-- What a preview link shows: the draft (or the website when there is no draft) and the same items as the live website.
-- Null for an unknown or switched-off link.
create or replace function public.get_preview_site(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'site', coalesce(w.draft_config, w.config),
    'products', coalesce((
      select jsonb_agg(public.public_product(p) order by p.sort_order, p.created_at)
      from public.products p where p.business_id = w.business_id and p.is_available = true), '[]'::jsonb))
  from public.websites w
  where coalesce(p_token, '') ~ '^[0-9a-f]{64}$' and w.preview_token = p_token
  limit 1;
$$;

revoke execute on function public.get_preview_site(text) from public;
grant execute on function public.get_preview_site(text) to anon, authenticated;

-- Orders: as in 0004, plus sold-out items are refused. The database still sets every price.
create or replace function public.place_order(
  p_slug text, p_name text, p_phone text, p_address text, p_note text, p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business uuid;
  v_order uuid;
  v_no bigint;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_qty integer;
  v_prod record;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  select b.id into v_business
  from businesses b join websites w on w.business_id = b.id
  where b.slug = p_slug and w.is_published = true
  limit 1;
  if v_business is null then
    raise exception 'This store is not accepting orders right now.';
  end if;

  if char_length(v_name) < 1 or char_length(v_name) > 100 then
    raise exception 'Please enter your name.';
  end if;
  if v_phone !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Please enter a valid phone number.';
  end if;
  if char_length(v_address) < 1 or char_length(v_address) > 300 then
    raise exception 'Please enter your delivery address.';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'Your note is too long.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Your cart is empty.';
  end if;

  if (select count(*) from orders
      where business_id = v_business and customer_phone = v_phone
        and created_at > now() - interval '1 hour') >= 5 then
    raise exception 'Too many orders from this phone number. Please call the store.';
  end if;

  insert into orders (business_id, customer_name, customer_phone, delivery_address, note)
  values (v_business, v_name, v_phone, v_address, v_note)
  returning id, order_no into v_order, v_no;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::integer;
    if v_qty is null or v_qty < 1 or v_qty > 50 then
      raise exception 'Invalid quantity.';
    end if;

    select id, name, price, in_stock into v_prod
    from products
    where id = (v_item ->> 'product_id')::uuid
      and business_id = v_business and is_available = true;
    if not found then
      raise exception 'One of the items is no longer available.';
    end if;
    if not v_prod.in_stock then
      raise exception '% is sold out. Please remove it from your cart.', v_prod.name;
    end if;

    insert into order_items (order_id, business_id, product_id, name, unit_price, quantity, line_total)
    values (v_order, v_business, v_prod.id, v_prod.name, v_prod.price, v_qty, v_prod.price * v_qty);

    v_total := v_total + v_prod.price * v_qty;
  end loop;

  update orders set total = v_total where id = v_order;

  return jsonb_build_object('order_no', v_no, 'total', v_total);
end;
$$;

revoke all on function public.place_order(text, text, text, text, text, jsonb) from public;
grant execute on function public.place_order(text, text, text, text, text, jsonb) to anon, authenticated;

-- As in 0021, plus every product photo counts as used: the same file can be both an item's photo and a website photo.
create or replace function public.unused_site_images(p_website_id uuid, p_candidates text[])
returns text[] language sql stable security definer set search_path = public as $$
  with used as (
    select u from public.websites w, lateral public.site_image_urls(w.config) u where w.id = p_website_id
    union
    select u from public.websites w, lateral public.site_image_urls(w.draft_config) u where w.id = p_website_id
    union
    select u from public.website_versions v, lateral public.site_image_urls(v.config) u where v.website_id = p_website_id
    union
    select p.image_url from public.websites w join public.products p on p.business_id = w.business_id where w.id = p_website_id
    union
    select g from public.websites w join public.products p on p.business_id = w.business_id, lateral unnest(p.gallery) g
    where w.id = p_website_id
  )
  select coalesce(array_agg(distinct c), '{}')
  from unnest(coalesce(p_candidates, '{}'::text[])) c
  where c is not null and not exists (select 1 from used where used.u = c);
$$;
revoke execute on function public.unused_site_images(uuid, text[]) from public, anon, authenticated;

-- For the products page: of the given photos, the ones nothing uses any more. Not another item, not the live website,
-- the draft or a kept version. The app deletes only these files, so a photo two items share is never lost.
-- Owners and admins only, and only this business's own uploads are ever returned.
create or replace function public.unused_business_images(p_business_id uuid, p_candidates text[])
returns text[] language plpgsql stable security definer set search_path = public as $$
declare
  v_site uuid;
  v_free text[];
begin
  if p_business_id is null or not public.is_admin(p_business_id) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  select coalesce(array_agg(distinct c), '{}') into v_free
  from unnest(coalesce(p_candidates, '{}'::text[])) c
  where public.is_business_photo(c, p_business_id)
    and not exists (select 1 from public.products p
                    where p.business_id = p_business_id and (p.image_url = c or c = any (p.gallery)));
  select id into v_site from public.websites where business_id = p_business_id limit 1;
  if v_site is not null then
    v_free := public.unused_site_images(v_site, v_free);
  end if;
  return v_free;
end; $$;
revoke execute on function public.unused_business_images(uuid, text[]) from public, anon;
grant execute on function public.unused_business_images(uuid, text[]) to authenticated;
