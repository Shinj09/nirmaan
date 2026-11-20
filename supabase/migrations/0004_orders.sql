-- NIRMAAN step 4: orders, order items, and a safe public "place order" function.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no bigint generated always as identity,
  business_id uuid not null references public.businesses(id) on delete cascade,
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  customer_phone text not null check (char_length(customer_phone) between 7 and 20),
  delivery_address text not null check (char_length(delivery_address) between 1 and 300),
  note text not null default '' check (char_length(note) <= 300),
  payment_method text not null default 'cod' check (payment_method in ('cod')),
  status text not null default 'new'
    check (status in ('new','confirmed','preparing','ready','delivered','cancelled')),
  total numeric(12,2) not null default 0 check (total >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists orders_business_created_idx on public.orders(business_id, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  name text not null,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 50),
  line_total numeric(12,2) not null check (line_total >= 0)
);

create index if not exists order_items_order_idx on public.order_items(order_id);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "orders_select" on public.orders;
drop policy if exists "orders_update" on public.orders;
drop policy if exists "order_items_select" on public.order_items;

-- Only members of the business can see its orders.
create policy "orders_select" on public.orders for select
  using (public.is_member(business_id));
create policy "orders_update" on public.orders for update
  using (public.is_member(business_id)) with check (public.is_member(business_id));
create policy "order_items_select" on public.order_items for select
  using (public.is_member(business_id));

-- Members can read orders and change ONLY the status column.
grant select on public.orders to authenticated;
grant select on public.order_items to authenticated;
grant update (status, updated_at) on public.orders to authenticated;

-- Customers (not logged in) can only place orders through this function.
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

    select id, name, price into v_prod
    from products
    where id = (v_item ->> 'product_id')::uuid
      and business_id = v_business and is_available = true;
    if not found then
      raise exception 'One of the items is no longer available.';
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