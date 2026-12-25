-- Pay first, stage 1: a business shows its own payment QR (eSewa, Khalti, Fonepay or its bank), the customer pays the
-- business directly and types the transaction number, and the team checks that the money arrived.
-- NIRMAAN never holds or moves money, and nothing here proves a payment by itself: a person decides.
--
-- An order paid by QR goes: awaiting_payment -> payment_check -> confirmed. It is not a new order until the customer
-- says it is paid. Cash on delivery works as before.
--
-- Who can do what:
--   visitors     : see which payment options a shop has; open one order with its secret link; send a transaction number.
--   team members : see orders and say whether the money arrived. They can always cancel.
--   owner only   : change the payment QR and options, because whoever changes the QR decides where the money goes.

create table if not exists public.payment_settings (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  cod_on boolean not null default true,
  qr_on boolean not null default false,
  -- The text inside the QR, not a picture: a picture in storage could be swapped by any admin.
  qr_text text not null default '' check (char_length(qr_text) <= 800 and qr_text !~ '[[:cntrl:]]'),
  payee_name text not null default '' check (char_length(payee_name) <= 80),
  instructions text not null default '' check (char_length(instructions) <= 200),
  updated_at timestamptz not null default now(),
  constraint payment_settings_some_option check (cod_on or qr_on),
  constraint payment_settings_qr_ready check (not qr_on or (char_length(qr_text) >= 8 and char_length(btrim(payee_name)) >= 2))
);
alter table public.payment_settings enable row level security;
create policy payment_settings_select on public.payment_settings for select to authenticated using (public.is_member(business_id));
create policy payment_settings_insert on public.payment_settings for insert to authenticated with check (public.my_role(business_id) = 'owner');
create policy payment_settings_update on public.payment_settings for update to authenticated
  using (public.my_role(business_id) = 'owner') with check (public.my_role(business_id) = 'owner');
revoke all on public.payment_settings from public, anon, authenticated;
grant select on public.payment_settings to authenticated;
grant insert (business_id, cod_on, qr_on, qr_text, payee_name, instructions),
      update (cod_on, qr_on, qr_text, payee_name, instructions, updated_at) on public.payment_settings to authenticated;

-- Orders: a second payment method, two more statuses, and a secret link for the customer's own order page.
alter table public.orders
  add column if not exists track_token uuid not null default gen_random_uuid(),
  add column if not exists payment_ref text,
  add column if not exists payment_sent_at timestamptz,
  add column if not exists payment_tries int not null default 0,
  add column if not exists payment_problem boolean not null default false,
  add column if not exists paid_at timestamptz,
  add column if not exists paid_by uuid references auth.users(id) on delete set null,
  add column if not exists notified_at timestamptz;
create unique index if not exists orders_track_token_idx on public.orders(track_token);
-- One transaction pays for one order of a business.
create unique index if not exists orders_payment_ref_idx on public.orders(business_id, payment_ref) where payment_ref is not null;

-- Wider lists only: every value that was allowed still is.
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('cod', 'qr'));
alter table public.orders drop constraint if exists orders_status_check;
alter table public.orders add constraint orders_status_check
  check (status in ('awaiting_payment', 'payment_check', 'new', 'confirmed', 'preparing', 'ready', 'delivered', 'cancelled'));
alter table public.orders drop constraint if exists orders_payment_ref_check;
alter table public.orders add constraint orders_payment_ref_check check (payment_ref is null or payment_ref ~ '^[A-Z0-9-]{4,40}$');

-- Team members may write the status column directly (0004). This keeps them from skipping the payment step by accident:
-- before the money is confirmed, the only direct change is to cancel. The functions below run as the table's owner.
create or replace function public.guard_unpaid_orders() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') and new.status is distinct from old.status
     and ((old.status in ('awaiting_payment', 'payment_check') and new.status <> 'cancelled')
          or new.status in ('awaiting_payment', 'payment_check')
          or (old.status = 'cancelled' and old.payment_method = 'qr' and old.paid_at is null)) then
    raise exception 'Check the payment first.' using errcode = '22023';
  end if;
  return new;
end; $$;
drop trigger if exists guard_unpaid_orders on public.orders;
create trigger guard_unpaid_orders before update of status on public.orders for each row execute function public.guard_unpaid_orders();
revoke execute on function public.guard_unpaid_orders() from public, anon, authenticated;

-- What the checkout may offer. Never the QR itself: that is shown only on an order's own page.
create or replace function public.payment_options(p_slug text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('cod', coalesce(s.cod_on, true), 'qr', coalesce(s.qr_on, false))
  from public.businesses b
  join public.websites w on w.business_id = b.id and w.is_published
  left join public.payment_settings s on s.business_id = b.id
  where b.slug = p_slug
  limit 1;
$$;

-- place_order with a payment method. As in 0023; the database still sets every price.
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

    insert into order_items (order_id, business_id, product_id, name, unit_price, quantity, line_total)
    values (v_order, v_business, v_prod.id, v_prod.name, v_prod.price, v_qty, v_prod.price * v_qty);

    v_total := v_total + v_prod.price * v_qty;
  end loop;

  if v_method = 'qr' and v_total <= 0 then
    raise exception 'This order has nothing to pay online. Please contact the store.';
  end if;
  update orders set total = v_total where id = v_order;

  return jsonb_build_object('order_no', v_no, 'total', v_total, 'payment', v_method, 'token', v_token);
end;
$$;

-- The old six-argument form stays for pages that are still open in a browser.
create or replace function public.place_order(
  p_slug text, p_name text, p_phone text, p_address text, p_note text, p_items jsonb
) returns jsonb language sql security definer set search_path = public as $$
  select public.place_order(p_slug, p_name, p_phone, p_address, p_note, p_items, null::text);
$$;

-- The customer's own order page. The link is the key, so it leaves out the name, phone number and address.
-- The QR is shown only while this order waits for its payment, for 48 hours.
create or replace function public.order_page(p_token uuid)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'store', b.name, 'slug', b.slug, 'phone', coalesce(b.phone, ''),
    'order_no', o.order_no, 'status', o.status, 'payment', o.payment_method, 'paid', o.paid_at is not null,
    'total', o.total, 'placed_at', o.created_at, 'problem', o.payment_problem, 'ref', o.payment_ref,
    'tries_left', greatest(0, 5 - o.payment_tries),
    'expired', o.status = 'awaiting_payment' and o.created_at < now() - interval '48 hours',
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'total', i.line_total) order by i.name), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'pay', case when o.status = 'awaiting_payment' and o.created_at > now() - interval '48 hours' and s.qr_on
                then jsonb_build_object('qr', s.qr_text, 'payee', s.payee_name, 'instructions', s.instructions) end)
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join public.payment_settings s on s.business_id = o.business_id
  where o.track_token = p_token;
$$;

-- The customer says "I have paid". This does not mark anything as paid: it asks the store to look.
create or replace function public.send_payment(p_token uuid, p_ref text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_ref text := upper(regexp_replace(coalesce(p_ref, ''), '\s', '', 'g'));
begin
  select * into o from public.orders x where x.track_token = p_token for update;
  if o.id is null then
    raise exception 'This order was not found.' using errcode = '22023';
  end if;
  if o.status not in ('awaiting_payment', 'payment_check') then
    raise exception 'This order no longer needs a payment.' using errcode = '22023';
  end if;
  if o.status = 'awaiting_payment' and o.created_at < now() - interval '48 hours' then
    raise exception 'This order is too old. Please contact the store.' using errcode = '22023';
  end if;
  if v_ref !~ '^[A-Z0-9-]{4,40}$' then
    raise exception 'Please enter the transaction number from your payment app.' using errcode = '22023';
  end if;
  if v_ref = o.payment_ref then
    return jsonb_build_object('ok', true);
  end if;
  if o.payment_tries >= 5 then
    raise exception 'Too many tries. Please contact the store.' using errcode = '54000';
  end if;
  begin
    update public.orders
       set payment_ref = v_ref, payment_tries = o.payment_tries + 1, payment_sent_at = now(), payment_problem = false,
           status = 'payment_check', updated_at = now()
     where id = o.id;
  exception when unique_violation then
    raise exception 'This transaction number was already used for another order. Please check it, or contact the store.' using errcode = '22023';
  end;
  return jsonb_build_object('ok', true);
end; $$;

-- The team's answer after looking in their own payment app.
create or replace function public.check_payment(p_order uuid, p_received boolean)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
begin
  select * into o from public.orders x where x.id = p_order for update;
  if o.id is null or not public.is_member(o.business_id) then
    raise exception 'Only the store''s team can check payments.' using errcode = '42501';
  end if;
  if p_received is null or o.status not in ('awaiting_payment', 'payment_check') then
    raise exception 'This order is not waiting for a payment.' using errcode = '22023';
  end if;
  if p_received then
    update public.orders set status = 'confirmed', paid_at = now(), paid_by = auth.uid(), payment_problem = false, updated_at = now()
     where id = o.id;
  elsif o.status = 'payment_check' then
    -- The number is freed, so the right order can still use it.
    update public.orders set status = 'awaiting_payment', payment_ref = null, payment_problem = true, updated_at = now() where id = o.id;
  end if;
end; $$;

-- Used only by the notify-enquiry edge function (service role): each order is announced once, when it is new or
-- when its customer first says it is paid.
create or replace function public.claim_order_alert(p_token uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
begin
  update public.orders x set notified_at = now()
  where x.track_token = p_token and x.notified_at is null
    and ((x.status = 'new' and x.created_at > now() - interval '10 minutes')
         or (x.status = 'payment_check' and x.payment_sent_at > now() - interval '10 minutes'))
  returning * into o;
  if o.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'order_no', o.order_no, 'name', o.customer_name, 'total', o.total, 'check_payment', o.status = 'payment_check',
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s
      join public.memberships m on m.business_id = s.business_id and m.user_id = s.user_id
      where s.business_id = o.business_id), '[]'::jsonb));
end; $$;

do $$
declare f text;
begin
  foreach f in array array['payment_options(text)', 'order_page(uuid)', 'send_payment(uuid, text)',
                           'place_order(text, text, text, text, text, jsonb, text)', 'place_order(text, text, text, text, text, jsonb)'] loop
    execute format('revoke execute on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
  revoke execute on function public.check_payment(uuid, boolean) from public, anon;
  grant execute on function public.check_payment(uuid, boolean) to authenticated;
  revoke execute on function public.claim_order_alert(uuid) from public, anon, authenticated;
  grant execute on function public.claim_order_alert(uuid) to service_role;
end $$;
