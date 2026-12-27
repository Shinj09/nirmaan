-- 0028: the owner and admins can correct an order, or delete one that is fake or a mistake.
-- Adds two functions only. Tables, policies and existing orders are unchanged: nobody gets direct write or delete rights.

-- Saves a corrected order. p_items is the whole new list:
--   {"id": <order line>, "quantity": n}                             a line that stays, at the price it was sold for
--   {"product_id": ..., "variant_id": ... or null, "quantity": n}   an added item, at today's price
-- Lines left out are removed. p_items null changes only the customer's details.
create or replace function public.edit_order(p_order uuid, p_name text, p_phone text, p_address text, p_note text, p_items jsonb default null)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
  v_name text := btrim(coalesce(p_name, ''));
  v_phone text := btrim(coalesce(p_phone, ''));
  v_address text := btrim(coalesce(p_address, ''));
  v_note text := btrim(coalesce(p_note, ''));
  v_item jsonb;
  v_line public.order_items;
  v_prod public.products;
  v_var public.product_variants;
  v_label text;
  v_qty int;
  v_keep uuid[] := '{}';
  v_total numeric(12,2);
  i record;
begin
  select * into o from orders x where x.id = p_order for update;
  if o.id is null or not is_admin(o.business_id) then
    raise exception 'Only the owner and admins can change orders.' using errcode = '42501';
  end if;
  if o.status = 'cancelled' then
    raise exception 'This order is cancelled. Open it again before you change it.' using errcode = '22023';
  end if;
  if char_length(v_name) not between 1 and 100 then
    raise exception 'Please enter the customer''s name.' using errcode = '22023';
  end if;
  -- The same rule as place_order, unless the number stays as it was.
  if v_phone <> o.customer_phone and v_phone !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if char_length(v_address) not between 1 and 300 then
    raise exception 'Please enter the delivery address.' using errcode = '22023';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'The note is too long.' using errcode = '22023';
  end if;
  update orders set customer_name = v_name, customer_phone = v_phone, delivery_address = v_address, note = v_note, updated_at = now()
   where id = o.id;
  if p_items is null then
    return o.total;
  end if;

  if o.payment_method = 'qr' and o.status <> 'awaiting_payment' then
    raise exception 'The customer has already paid or sent a payment for this amount, so the items cannot change.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'An order needs 1 to 30 items. To remove everything, cancel or delete the order.' using errcode = '22023';
  end if;

  -- Lock every size this order had or will have in one fixed order (as place_order does), then put the old pieces back.
  perform 1 from product_variants v
   where v.business_id = o.business_id
     and (v.id in (select x.variant_id from order_items x where x.order_id = o.id)
          or v.id in (select nullif(e ->> 'variant_id', '')::uuid from jsonb_array_elements(p_items) e))
   order by v.id for update;
  update product_variants v set stock = least(99999, v.stock + x.n)
    from (select variant_id, sum(quantity)::int as n from order_items where order_id = o.id and variant_id is not null group by variant_id) x
   where v.id = x.variant_id;

  for v_item in select value from jsonb_array_elements(p_items) loop
    v_qty := (v_item ->> 'quantity')::int;
    if v_qty is null or v_qty not between 1 and 50 then
      raise exception 'Each item needs a quantity from 1 to 50.' using errcode = '22023';
    end if;
    if v_item ->> 'id' is not null then
      select * into v_line from order_items x where x.id = (v_item ->> 'id')::uuid and x.order_id = o.id;
      if v_line.id is null or v_line.id = any (v_keep) then
        raise exception 'This order was changed on another device. Please reload the page.' using errcode = '22023';
      end if;
      update order_items set quantity = v_qty, line_total = unit_price * v_qty where id = v_line.id;
    else
      select * into v_prod from products p where p.id = (v_item ->> 'product_id')::uuid and p.business_id = o.business_id;
      if v_prod.id is null then
        raise exception 'One of the items no longer exists.' using errcode = '22023';
      end if;
      v_var := null;
      v_label := v_prod.name;
      if exists (select 1 from product_variants v where v.product_id = v_prod.id) then
        select * into v_var from product_variants v where v.id = nullif(v_item ->> 'variant_id', '')::uuid and v.product_id = v_prod.id;
        if v_var.id is null then
          raise exception 'Please choose a size or colour for %.', v_prod.name using errcode = '22023';
        end if;
        v_label := v_prod.name || ' (' || concat_ws(', ', nullif(v_var.size, ''), nullif(v_var.colour, '')) || ')';
      end if;
      insert into order_items (order_id, business_id, product_id, variant_id, name, unit_price, quantity, line_total)
      values (o.id, o.business_id, v_prod.id, v_var.id, v_label, v_prod.price, v_qty, v_prod.price * v_qty)
      returning * into v_line;
    end if;
    v_keep := v_keep || v_line.id;
  end loop;
  delete from order_items x where x.order_id = o.id and x.id <> all (v_keep);

  -- Take the pieces of the new list. A shortage undoes everything above.
  for i in select v.id, v.stock, x.name, x.n
             from product_variants v
             join (select variant_id, min(name) as name, sum(quantity)::int as n from order_items
                    where order_id = o.id and variant_id is not null group by variant_id) x on x.variant_id = v.id
            order by v.id loop
    if i.stock < i.n then
      raise exception 'Only % left of %.', i.stock, i.name using errcode = '22023';
    end if;
    update product_variants set stock = stock - i.n where id = i.id;
  end loop;

  select sum(line_total) into v_total from order_items where order_id = o.id;
  if o.payment_method = 'qr' and v_total <= 0 then
    raise exception 'This order would have nothing to pay online.' using errcode = '22023';
  end if;
  update orders set total = v_total where id = o.id;
  return v_total;
end; $$;

-- Deletes a fake or mistaken order for good. A paid order stays as the record of that payment, and a delivered one
-- must be cancelled first, so a sale is never lost with one tap.
create or replace function public.delete_order(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
begin
  select * into o from orders x where x.id = p_order for update;
  if o.id is null or not is_admin(o.business_id) then
    raise exception 'Only the owner and admins can delete orders.' using errcode = '42501';
  end if;
  if o.paid_at is not null then
    raise exception 'This order was paid, so it stays as a record. You can cancel it.' using errcode = '22023';
  end if;
  if o.status = 'payment_check' then
    raise exception 'The customer says they paid. Check the payment first, or cancel the order.' using errcode = '22023';
  end if;
  if o.status = 'delivered' then
    raise exception 'This order was delivered. Cancel it first if that was a mistake.' using errcode = '22023';
  end if;
  -- Cancelling puts counted pieces back (return_stock, 0027). The order lines go with the order.
  update orders set status = 'cancelled' where id = o.id and status <> 'cancelled';
  delete from orders where id = o.id;
end; $$;

revoke execute on function public.edit_order(uuid, text, text, text, text, jsonb), public.delete_order(uuid) from public, anon;
grant execute on function public.edit_order(uuid, text, text, text, text, jsonb), public.delete_order(uuid) to authenticated;
