-- Website orders are confirmed only by the store's team: after it saw the QR payment arrive, or after it agreed
-- with the customer on WhatsApp and marked the order paid. Cash on delivery without a check is gone.
-- Also: limits that count internet connections, because a bot can invent a new phone number for every order.

alter table public.orders drop constraint orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('cod', 'qr', 'whatsapp'));
comment on column public.payment_settings.cod_on is 'Customers may order without paying first and agree with the store on WhatsApp (before 0032: cash on delivery).';

-- Who ordered, as a scrambled internet address. No app user can read these tables; rows go after 2 days.
create table public.order_visits (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  visitor text not null,
  created_at timestamptz not null default now()
);
create index order_visits_visitor_idx on public.order_visits (visitor, created_at desc);
create index order_visits_business_idx on public.order_visits (business_id);
create table public.order_visit_salt (only_row boolean primary key default true check (only_row), salt uuid not null default gen_random_uuid());
insert into public.order_visit_salt default values;
alter table public.order_visits enable row level security;
alter table public.order_visit_salt enable row level security;
revoke all on public.order_visits, public.order_visit_salt from anon, authenticated;

create function public.limit_visitor_orders(p_business uuid) returns void
language plpgsql security definer set search_path to 'public' as $$
declare
  h jsonb := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
  v_text text := coalesce(nullif(h ->> 'cf-connecting-ip', ''), nullif(btrim(split_part(h ->> 'x-forwarded-for', ',', 1)), ''));
  v_ip inet;
  v_key text;
begin
  begin
    v_ip := v_text::inet;
  exception when others then
    v_ip := null;
  end;
  if v_ip is null then return; end if;
  -- One home or phone gets a whole block of new-style addresses, so the block is counted.
  if family(v_ip) = 6 then v_ip := network(set_masklen(v_ip, 64)); end if;
  select encode(sha256(convert_to(s.salt::text || v_ip::text, 'UTF8')), 'hex') into v_key from order_visit_salt s;
  -- Many orders sent at the same moment are counted one after the other.
  perform pg_advisory_xact_lock(hashtextextended(v_key, 32));
  -- Many phones can share one address on mobile data, so the limits leave room for real customers.
  if (select count(*) from order_visits where visitor = v_key and business_id = p_business and created_at > now() - interval '1 hour') >= 8
     or (select count(*) from order_visits where visitor = v_key and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'Too many orders from this internet connection. Please try again later, or contact the store.';
  end if;
  insert into order_visits (business_id, visitor) values (p_business, v_key);
end; $$;
revoke all on function public.limit_visitor_orders(uuid) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.place_order(p_slug text, p_name text, p_phone text, p_address text, p_note text, p_items jsonb, p_payment text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  -- No method, or 'cod' from an older page, means: agree with the store on WhatsApp.
  v_method := coalesce(nullif(p_payment, ''), 'whatsapp');
  if v_method = 'cod' then v_method := 'whatsapp'; end if;
  if v_method not in ('whatsapp', 'qr') or (v_method = 'whatsapp' and not v_cod) or (v_method = 'qr' and not v_qr) then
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
  perform public.limit_visitor_orders(v_business);
  if (select count(*) from orders
      where business_id = v_business and status = 'awaiting_payment' and created_at > now() - interval '1 hour') >= 100 then
    raise exception 'The store is receiving many orders right now. Please try again later.';
  end if;

  -- Lock the chosen sizes in one fixed order, so two customers with the same items never wait for each other.
  perform 1 from product_variants
  where business_id = v_business and id in (select (i ->> 'variant_id')::uuid from jsonb_array_elements(p_items) i)
  order by id for update;

  insert into orders (business_id, customer_name, customer_phone, delivery_address, note, payment_method, status)
  values (v_business, v_name, v_phone, v_address, v_note, v_method, 'awaiting_payment')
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
      -- An unpaid order keeps these pieces for 2 hours, so nobody may take a whole shelf without paying.
      if v_qty > 10 then
        raise exception 'For more than 10 pieces of %, please contact the store.', v_label;
      end if;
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
$function$;

CREATE OR REPLACE FUNCTION public.order_page(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select jsonb_build_object(
    'store', b.name, 'slug', b.slug, 'phone', coalesce(b.phone, ''),
    'order_no', o.order_no, 'status', o.status, 'payment', o.payment_method, 'paid', o.paid_at is not null,
    'total', o.total, 'placed_at', o.created_at, 'problem', o.payment_problem, 'ref', o.payment_ref,
    -- The number is already public on the store's website.
    'whatsapp', case when o.payment_method = 'whatsapp' then coalesce(
      (select nullif(w.config #>> '{contact,whatsapp}', '') from public.websites w where w.business_id = b.id and w.is_published), b.phone, '') end,
    'tries_left', greatest(0, 5 - o.payment_tries),
    'expired', o.status = 'awaiting_payment' and o.created_at < now() - interval '48 hours',
    -- Counted pieces are kept for an unpaid order for 2 hours (release_unpaid_orders below).
    'hold_until', case when o.status = 'awaiting_payment' and exists (select 1 from public.order_items h where h.order_id = o.id and h.variant_id is not null)
                       then o.updated_at + interval '2 hours' end,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'total', i.line_total) order by i.name), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'pay', case when o.status = 'awaiting_payment' and o.created_at > now() - interval '48 hours' and o.payment_method = 'qr' and s.qr_on
                then jsonb_build_object('qr', s.qr_text, 'payee', s.payee_name, 'instructions', s.instructions) end)
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join public.payment_settings s on s.business_id = o.business_id
  where o.track_token = p_token;
$function$;

CREATE OR REPLACE FUNCTION public.send_payment(p_token uuid, p_ref text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  o public.orders;
  v_ref text := upper(regexp_replace(coalesce(p_ref, ''), '\s', '', 'g'));
begin
  select * into o from public.orders x where x.track_token = p_token for update;
  if o.id is null then
    raise exception 'This order was not found.' using errcode = '22023';
  end if;
  if o.payment_method <> 'qr' or o.status not in ('awaiting_payment', 'payment_check') then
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
end; $function$;

-- As before (0025), and an unpaid WhatsApp order that was cancelled cannot come back as if it were agreed.
create or replace function public.guard_unpaid_orders() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if current_user in ('authenticated', 'anon') and new.status is distinct from old.status
     and ((old.status in ('awaiting_payment', 'payment_check') and new.status <> 'cancelled')
          or new.status in ('awaiting_payment', 'payment_check')
          or (old.status = 'cancelled' and old.payment_method in ('qr', 'whatsapp') and old.paid_at is null)) then
    raise exception 'Check the payment first.' using errcode = '22023';
  end if;
  return new;
end; $$;

-- Every 10 minutes: unpaid orders with counted pieces close after 2 hours, all others after 48 hours.
create or replace function public.release_unpaid_orders() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare
  n int;
begin
  update orders o set status = 'cancelled', updated_at = now()
   where o.status = 'awaiting_payment'
     and (o.created_at < now() - interval '48 hours'
          or (o.updated_at < now() - interval '2 hours'
              and exists (select 1 from order_items i where i.order_id = o.id and i.variant_id is not null)));
  get diagnostics n = row_count;
  delete from order_visits where created_at < now() - interval '2 days';
  return n;
end; $$;
