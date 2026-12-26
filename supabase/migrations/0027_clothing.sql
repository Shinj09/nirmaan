-- NIRMAAN step 27: clothing stores and boutiques.
-- An item can have sizes and colours, each with its own number of pieces, and a size chart.
--
-- Pieces are counted in the database only: placing an order takes them, cancelling the order puts them back, and the
-- last piece cannot be sold twice. Items without sizes work exactly as before.

-- Lets the tables below insist that an item and its sizes belong to the same business.
create unique index if not exists products_id_business_idx on public.products(id, business_id);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid not null,
  size text not null default '' check (char_length(size) <= 20 and size = btrim(size)),
  colour text not null default '' check (char_length(colour) <= 30 and colour = btrim(colour)),
  stock integer not null default 0 check (stock between 0 and 99999),
  sort_order integer not null default 0,
  constraint product_variants_named check (size <> '' or colour <> ''),
  foreign key (product_id, business_id) references public.products(id, business_id) on delete cascade
);
create unique index if not exists product_variants_once_idx on public.product_variants(product_id, lower(size), lower(colour));
create index if not exists product_variants_business_idx on public.product_variants(business_id);
alter table public.product_variants enable row level security;
drop policy if exists "product_variants_select" on public.product_variants;
create policy "product_variants_select" on public.product_variants for select using (public.is_member(business_id));
-- No direct writes: a plain "set stock to 5" would overwrite an order placed a second earlier.
revoke all on public.product_variants from public, anon, authenticated;
grant select on public.product_variants to authenticated;

-- A size chart row: the size, and the largest body (in inches) it fits. {"size": "M", "chest": 38, "waist": 32}
create or replace function public.size_rows_ok(p_rows jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare
  r jsonb;
  k text;
begin
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 15 then return false; end if;
  for r in select value from jsonb_array_elements(p_rows) loop
    if jsonb_typeof(r) <> 'object' or jsonb_typeof(r -> 'size') is distinct from 'string'
       or char_length(btrim(r ->> 'size')) not between 1 and 20
       or not (r ? 'chest' or r ? 'waist' or r ? 'hips') then return false; end if;
    for k in select jsonb_object_keys(r) loop
      if k = 'size' then continue; end if;
      if k not in ('chest', 'waist', 'hips') or jsonb_typeof(r -> k) <> 'number' then return false; end if;
      if (r ->> k)::numeric not between 5 and 100 then return false; end if;
    end loop;
  end loop;
  return true;
end; $$;
revoke execute on function public.size_rows_ok(jsonb) from public, anon;
grant execute on function public.size_rows_ok(jsonb) to authenticated;

create table if not exists public.size_charts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  rows jsonb not null check (public.size_rows_ok(rows)),
  created_at timestamptz not null default now(),
  unique (id, business_id)
);
create index if not exists size_charts_business_idx on public.size_charts(business_id);
alter table public.size_charts enable row level security;
drop policy if exists "size_charts_select" on public.size_charts;
drop policy if exists "size_charts_insert" on public.size_charts;
drop policy if exists "size_charts_update" on public.size_charts;
drop policy if exists "size_charts_delete" on public.size_charts;
create policy "size_charts_select" on public.size_charts for select using (public.is_member(business_id));
create policy "size_charts_insert" on public.size_charts for insert with check (public.is_admin(business_id));
create policy "size_charts_update" on public.size_charts for update using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy "size_charts_delete" on public.size_charts for delete using (public.is_admin(business_id));
revoke all on public.size_charts from public, anon, authenticated;
grant select, delete on public.size_charts to authenticated;
grant insert (business_id, name, rows), update (name, rows) on public.size_charts to authenticated;

alter table public.products add column if not exists size_chart_id uuid;
alter table public.products drop constraint if exists products_size_chart_fkey;
alter table public.products add constraint products_size_chart_fkey
  foreign key (size_chart_id, business_id) references public.size_charts(id, business_id) on delete set null (size_chart_id);

alter table public.order_items add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
create index if not exists order_items_variant_idx on public.order_items(variant_id) where variant_id is not null;

-- Saves an item's whole list of sizes and colours (owner and admins).
-- "was" is the count the owner saw while typing. Only the difference is applied, so an order placed meanwhile still counts.
create or replace function public.save_variants(p_product uuid, p_items jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_business uuid;
  v_item jsonb;
  v_n int;
  v_stock int;
begin
  select business_id into v_business from products where id = p_product for no key update;
  if v_business is null or not is_admin(v_business) then
    raise exception 'Only the owner and admins can change sizes.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 60 then
    raise exception 'An item can have at most 60 sizes and colours.' using errcode = '22023';
  end if;
  perform 1 from product_variants where product_id = p_product order by id for update;
  delete from product_variants v where v.product_id = p_product
    and not exists (select 1 from jsonb_array_elements(p_items) i where (i ->> 'id')::uuid = v.id);
  for v_item, v_n in select value, ordinality from jsonb_array_elements(p_items) with ordinality loop
    v_stock := (v_item ->> 'stock')::int;
    if v_stock is null or v_stock not between 0 and 99999 then
      raise exception 'Pieces must be a number from 0 to 99999.' using errcode = '22023';
    end if;
    if v_item ->> 'id' is null then
      insert into product_variants (business_id, product_id, size, colour, stock, sort_order)
      values (v_business, p_product, btrim(coalesce(v_item ->> 'size', '')), btrim(coalesce(v_item ->> 'colour', '')), v_stock, v_n);
    else
      update product_variants
         set size = btrim(coalesce(v_item ->> 'size', '')), colour = btrim(coalesce(v_item ->> 'colour', '')), sort_order = v_n,
             stock = least(99999, greatest(0, stock + v_stock - coalesce((v_item ->> 'was')::int, v_stock)))
       where id = (v_item ->> 'id')::uuid and product_id = p_product;
      if not found then
        raise exception 'The sizes were changed on another device. Please reload the page.' using errcode = '22023';
      end if;
    end if;
  end loop;
end; $$;

-- "Sold 1 in the shop" and "one more came in": any team member, one tap, and safe next to website orders.
create or replace function public.change_stock(p_variant uuid, p_by int)
returns int language plpgsql security definer set search_path = public as $$
declare
  v public.product_variants;
begin
  select * into v from product_variants where id = p_variant for update;
  if v.id is null or not is_member(v.business_id) then
    raise exception 'Only the store''s team can change the count.' using errcode = '42501';
  end if;
  if p_by is null or p_by not between -1000 and 1000 or v.stock + p_by not between 0 and 99999 then
    raise exception 'There are only % pieces left.', v.stock using errcode = '22023';
  end if;
  update product_variants set stock = v.stock + p_by where id = v.id;
  return v.stock + p_by;
end; $$;

-- Cancelling an order puts its pieces back. Opening a cancelled order again takes them, if they are still there.
create or replace function public.return_stock() returns trigger language plpgsql security definer set search_path = public as $$
declare
  i record;
begin
  if (new.status = 'cancelled') = (old.status = 'cancelled') then return new; end if;
  for i in select v.id, v.stock, x.name, x.n
           from product_variants v
           join (select variant_id, min(name) as name, sum(quantity)::int as n from order_items
                 where order_id = new.id and variant_id is not null group by variant_id) x on x.variant_id = v.id
           order by v.id for update of v loop
    if new.status = 'cancelled' then
      update product_variants set stock = least(99999, stock + i.n) where id = i.id;
    elsif i.stock < i.n then
      raise exception 'Not enough pieces left of %.', i.name using errcode = '22023';
    else
      update product_variants set stock = stock - i.n where id = i.id;
    end if;
  end loop;
  return new;
end; $$;
drop trigger if exists return_stock on public.orders;
create trigger return_stock after update of status on public.orders for each row execute function public.return_stock();

-- An unpaid QR order keeps counted pieces for 2 hours, then it is cancelled and the pieces can be sold again.
-- Orders whose customer sent a transaction number wait for the shop and are never cancelled here.
create or replace function public.release_unpaid_orders()
returns int language plpgsql security definer set search_path = public as $$
declare
  n int;
begin
  update orders o set status = 'cancelled', updated_at = now()
   where o.status = 'awaiting_payment' and o.updated_at < now() - interval '2 hours'
     and exists (select 1 from order_items i where i.order_id = o.id and i.variant_id is not null);
  get diagnostics n = row_count;
  return n;
end; $$;

-- What a visitor sees of one item: as in 0023, plus its sizes and colours and its size chart.
-- "left" stops at 5, so a rival shop cannot read the real stock. An item with no pieces left counts as sold out.
create or replace function public.public_product(p public.products)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'id', p.id,
    'name', p.name,
    'description', p.description,
    'price', p.price,
    'category', p.category,
    'image_url', p.image_url,
    'in_stock', p.in_stock and coalesce((select bool_or(v.stock > 0) from public.product_variants v where v.product_id = p.id), true),
    'compare_at_price', p.compare_at_price,
    'brand', p.brand,
    'badge', p.badge,
    'gallery', to_jsonb(p.gallery),
    'options', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'size', v.size, 'colour', v.colour, 'left', least(v.stock, 5)) order by v.sort_order, v.id)
                         from public.product_variants v where v.product_id = p.id), '[]'::jsonb),
    'size_chart', (select c.rows from public.size_charts c where c.id = p.size_chart_id)
  );
$$;

-- Orders: as in 0025, plus the chosen size and colour, and the count of pieces.
create or replace function public.place_order(
  p_slug text, p_name text, p_phone text, p_address text, p_note text, p_items jsonb, p_payment text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_business uuid;
  v_cod boolean;
  v_qr boolean;
  v_method text;
  v_order uuid;
  v_no bigint;
  v_token uuid;
  v_total numeric(12,2) := 0;
  v_item jsonb;
  v_qty integer;
  v_prod record;
  v_var product_variants;
  v_label text;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  select b.id, coalesce(s.cod_on, true), coalesce(s.qr_on, false) into v_business, v_cod, v_qr
  from businesses b join websites w on w.business_id = b.id left join payment_settings s on s.business_id = b.id
  where b.slug = p_slug and w.is_published = true
  limit 1;
  if v_business is null then
    raise exception 'This store is not accepting orders right now.';
  end if;

  -- An older page sends no method: it can only mean cash on delivery.
  v_method := coalesce(nullif(p_payment, ''), 'cod');
  if v_method not in ('cod', 'qr') or (v_method = 'cod' and not v_cod) or (v_method = 'qr' and not v_qr) then
    raise exception 'The payment options have changed. Please reload the page and try again.';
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
  if v_method = 'qr' and (select count(*) from orders
      where business_id = v_business and status = 'awaiting_payment' and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'The store is receiving many orders right now. Please try again later.';
  end if;

  -- Lock the chosen sizes in one fixed order, so two customers with the same items never wait for each other.
  perform 1 from product_variants
  where business_id = v_business and id in (select (i ->> 'variant_id')::uuid from jsonb_array_elements(p_items) i)
  order by id for update;

  insert into orders (business_id, customer_name, customer_phone, delivery_address, note, payment_method, status)
  values (v_business, v_name, v_phone, v_address, v_note, v_method, case when v_method = 'qr' then 'awaiting_payment' else 'new' end)
  returning id, order_no, track_token into v_order, v_no, v_token;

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

    v_var := null;
    v_label := v_prod.name;
    if exists (select 1 from product_variants where product_id = v_prod.id) then
      if nullif(v_item ->> 'variant_id', '') is null then
        raise exception 'Please choose a size or colour for %.', v_prod.name;
      end if;
      select * into v_var from product_variants where id = (v_item ->> 'variant_id')::uuid and product_id = v_prod.id;
      if not found then
        raise exception 'The sizes of % have changed. Please choose again.', v_prod.name;
      end if;
      v_label := v_prod.name || ' (' || concat_ws(', ', nullif(v_var.size, ''), nullif(v_var.colour, '')) || ')';
      if v_var.stock < v_qty then
        raise exception '%', case when v_var.stock = 0 then v_label || ' is sold out. Please remove it from your cart.'
          else 'Only ' || v_var.stock || ' left of ' || v_label || '.' end;
      end if;
      update product_variants set stock = stock - v_qty where id = v_var.id;
    elsif nullif(v_item ->> 'variant_id', '') is not null then
      raise exception 'The sizes of % have changed. Please choose again.', v_prod.name;
    end if;

    -- The size and colour are written into the name, so the order stays readable after the shop changes its list.
    insert into order_items (order_id, business_id, product_id, variant_id, name, unit_price, quantity, line_total)
    values (v_order, v_business, v_prod.id, v_var.id, v_label, v_prod.price, v_qty, v_prod.price * v_qty);

    v_total := v_total + v_prod.price * v_qty;
  end loop;

  if v_method = 'qr' and v_total <= 0 then
    raise exception 'This order has nothing to pay online. Please contact the store.';
  end if;
  update orders set total = v_total where id = v_order;

  return jsonb_build_object('order_no', v_no, 'total', v_total, 'payment', v_method, 'token', v_token);
end;
$$;

-- The customer's order page: as in 0025, plus until when the pieces are kept.
create or replace function public.order_page(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'store', b.name, 'slug', b.slug, 'phone', coalesce(b.phone, ''),
    'order_no', o.order_no, 'status', o.status, 'payment', o.payment_method, 'paid', o.paid_at is not null,
    'total', o.total, 'placed_at', o.created_at, 'problem', o.payment_problem, 'ref', o.payment_ref,
    'tries_left', greatest(0, 5 - o.payment_tries),
    'expired', o.status = 'awaiting_payment' and o.created_at < now() - interval '48 hours',
    -- Counted pieces are kept for an unpaid order for 2 hours (release_unpaid_orders below).
    'hold_until', case when o.status = 'awaiting_payment' and exists (select 1 from public.order_items h where h.order_id = o.id and h.variant_id is not null)
                       then o.updated_at + interval '2 hours' end,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'total', i.line_total) order by i.name), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'pay', case when o.status = 'awaiting_payment' and o.created_at > now() - interval '48 hours' and s.qr_on
                then jsonb_build_object('qr', s.qr_text, 'payee', s.payee_name, 'instructions', s.instructions) end)
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join public.payment_settings s on s.business_id = o.business_id
  where o.track_token = p_token;
$$;

do $$
declare f text;
begin
  foreach f in array array['save_variants(uuid, jsonb)', 'change_stock(uuid, integer)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['return_stock()', 'release_unpaid_orders()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- pg_cron was switched on in 0026.
select cron.schedule('release-unpaid-orders', '*/10 * * * *', 'select public.release_unpaid_orders()');
