-- Part payments at the counter and at the tables (0039, 0044): some money now, the rest on credit under a name. It stays one sale,
-- so nothing is counted twice, and the sales, the payments, the analytics and the books all show both pieces.
alter table public.sales add column if not exists paid_now numeric(14,2) not null default 0;
alter table public.sales add column if not exists paid_method text not null default '';
alter table public.sales drop constraint if exists sales_part_paid;
alter table public.sales add constraint sales_part_paid check (
  (paid_now = 0 and paid_method = '') or (method = 'credit' and paid_now > 0 and paid_now < total and paid_method in ('cash', 'bank')));

alter table public.book_entries drop constraint if exists book_entries_source_check;
alter table public.book_entries add constraint book_entries_source_check check (source in ('order', 'payment', 'booking', 'fee', 'sale', 'sale_part', 'manual', 'reversal'));

CREATE OR REPLACE FUNCTION public.money_in(p_business uuid)
 RETURNS TABLE(source text, source_id uuid, at timestamp with time zone, day date, method text, amount numeric, services numeric, label text, phone_key text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select 'order', o.id, coalesce(o.paid_at, o.created_at), (coalesce(o.paid_at, o.created_at) at time zone 'Asia/Kathmandu')::date,
         case when o.payment_method = 'qr' then 'bank' else 'cash' end, o.total::numeric, 0::numeric, 'Order #' || o.order_no, public.phone_key(o.customer_phone)
  from orders o where o.business_id = p_business and o.total > 0 and o.status not in ('awaiting_payment', 'payment_check', 'cancelled')
    and (o.paid_at is not null or (o.status = 'delivered' and o.payment_method = 'cod'))
    and not exists (select 1 from order_payments p where p.order_id = o.id)
  union all
  -- Each payment counts by itself, on the day it was seen. A refund is a negative amount. A cancelled order keeps its payments:
  -- the money is still there until a refund is written down.
  select 'payment', p.id, p.received_at, (p.received_at at time zone 'Asia/Kathmandu')::date, p.method, p.amount, 0,
         case when p.amount < 0 then 'Refund, order #' else 'Order #' end || o.order_no, public.phone_key(o.customer_phone)
  from order_payments p join orders o on o.id = p.order_id where p.business_id = p_business
  union all
  select 'booking', b.id, least(b.starts_at, now()), (least(b.starts_at, now()) at time zone 'Asia/Kathmandu')::date,
         'cash', b.price, b.price, 'Booking #' || b.booking_no || ', ' || b.service_name, public.phone_key(b.phone)
  from bookings b where b.business_id = p_business and b.status = 'done' and b.price > 0
  union all
  select 'fee', f.id, null, f.paid_on, case when f.method = 'cash' then 'cash' else 'bank' end, f.amount, 0, 'Fee receipt no. ' || f.receipt_no, null
  from fee_payments f where f.business_id = p_business and f.voided_at is null
  union all
  -- A sale that was partly paid at once is two rows: the money that came in, and the rest on credit. Together they are the whole sale.
  select 'sale', s.id, s.at, s.sold_on, s.method, s.total - s.paid_now, s.services - s.part, 'Walk-in sale no. ' || s.sale_no || case when s.paid_now > 0 then ', the rest on credit' else '' end, null
  from (select x.*, case when (x.created_at at time zone 'Asia/Kathmandu')::date = x.sold_on then x.created_at end at, round(v.services * x.paid_now / x.total, 2) part, v.services
        from sales x cross join lateral (select coalesce(sum(i.line_total), 0) services from sale_items i where i.sale_id = x.id and i.kind = 'service') v
        where x.business_id = p_business and x.voided_at is null) s
  union all
  select 'sale_part', s.id, case when (s.created_at at time zone 'Asia/Kathmandu')::date = s.sold_on then s.created_at end, s.sold_on, s.paid_method, s.paid_now,
         round(coalesce((select sum(i.line_total) from sale_items i where i.sale_id = s.id and i.kind = 'service'), 0) * s.paid_now / s.total, 2), 'Walk-in sale no. ' || s.sale_no || ', paid at once', null
  from sales s where s.business_id = p_business and s.voided_at is null and s.paid_now > 0;
$function$;

-- Small changes in functions that stay the same otherwise. Stops if a line is not found exactly once.
-- Search for text inside one line only: a function may be stored with other line endings on another database.
create or replace function pg_temp.patched(p_function regprocedure, p_changes text[]) returns text language plpgsql as $$
declare
  f text := pg_get_functiondef(p_function);
  c text[];
begin
  foreach c slice 1 in array p_changes loop
    if (length(f) - length(replace(f, c[1], ''))) / length(c[1]) <> 1 then raise exception '% changed: %', p_function, c[1]; end if;
    f := replace(f, c[1], c[2]);
  end loop;
  return f;
end; $$;

do $$
declare
  f text;
begin
  f := pg_temp.patched('public.record_sale(uuid, uuid, jsonb, text, date, text, text, text)', array[
    ['p_phone text DEFAULT ''''::text)', 'p_phone text DEFAULT ''''::text, p_paid numeric DEFAULT 0, p_paid_method text DEFAULT ''''::text)'],
    ['update sales set total = v_total where id = p_id;', 'if coalesce(p_paid, 0) <> 0 then
    if p_method <> ''credit'' or p_paid < 0 or p_paid <> round(p_paid, 2) or p_paid >= v_total then
      raise exception ''The part that is paid now must be less than the total.'' using errcode = ''22023'';
    end if;
    if p_paid_method is null or p_paid_method not in (''cash'', ''bank'') then raise exception ''Choose how the first part was paid.'' using errcode = ''22023''; end if;
    if char_length(btrim(coalesce(p_customer, ''''))) < 2 then raise exception ''Write the name of who pays the rest later.'' using errcode = ''22023''; end if;
    update sales set total = v_total, paid_now = p_paid, paid_method = p_paid_method where id = p_id;
  else
    update sales set total = v_total where id = p_id;
  end if;']]);
  drop function public.record_sale(uuid, uuid, jsonb, text, date, text, text, text);
  execute f;

  f := pg_temp.patched('public.settle_table(uuid, uuid, text, numeric, text, text)', array[
    ['p_phone text DEFAULT ''''::text)', 'p_phone text DEFAULT ''''::text, p_paid numeric DEFAULT 0, p_paid_method text DEFAULT ''''::text)'],
    ['p_customer, p_phone);', 'p_customer, p_phone, p_paid, p_paid_method);']]);
  drop function public.settle_table(uuid, uuid, text, numeric, text, text);
  execute f;

  execute pg_temp.patched('public.credit_left(uuid)', array[['select s.total - coalesce', 'select s.total - s.paid_now - coalesce']]);
  execute pg_temp.patched('public.void_sale(uuid, text)', array[['public.credit_left(s.id) < s.total then', 'public.credit_left(s.id) < s.total - s.paid_now then']]);
  execute pg_temp.patched('public.books_sync(uuid)', array[['''fee'', ''sale'')', '''fee'', ''sale'', ''sale_part'')']]);
  -- The dishes are counted with one of the two rows. "repaid" is old credit that came in during the period: money, but no new sale.
  execute pg_temp.patched('public.business_analytics(uuid, date, date)', array[
    ['case m.source when ''payment'' then ''order'' else', 'case m.source when ''payment'' then ''order'' when ''sale_part'' then ''sale'' else'],
    ['on n.source = ''sale'' and i.sale_id', 'on n.raw = ''sale'' and i.sale_id'],
    ['''total'', (select coalesce(sum(n.amount), 0)', '''repaid'', (select coalesce(sum(c.amount), 0) from credit_payments c join book_entries e on e.id = c.entry_id
        where c.business_id = p_business and e.entry_date between p_from and p_to and not exists (select 1 from book_entries r where r.reverses = e.id)),
      ''total'', (select coalesce(sum(n.amount), 0)']]);
end; $$;

-- Money that came in at the counter and at the tables, newest first: whole sales, first parts, and old credit that was paid back.
-- For the owner and admins, like everything about the whole income. Sales on credit alone brought no money, so they are not here.
create or replace function public.counter_payments(p_business uuid, p_offset int default 0)
returns table (id text, kind text, sale_nos int[], day date, at timestamptz, method text, amount numeric, customer text, note text, by_name text, still_owed numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_books(p_business);
  return query select * from (
    select s.id::text, case when s.paid_now > 0 then 'part' else 'full' end, array[s.sale_no], s.sold_on, s.created_at,
      case when s.paid_now > 0 then s.paid_method else s.method end, case when s.paid_now > 0 then s.paid_now else s.total end,
      s.customer_name, s.note, s.sold_by_name, case when s.paid_now > 0 then public.credit_left(s.id) else 0 end
    from sales s where s.business_id = p_business and s.voided_at is null and (s.method <> 'credit' or s.paid_now > 0)
    union all
    select e.id::text, 'back', array_agg(s.sale_no order by s.sale_no), e.entry_date, e.created_at,
      (select a.key from book_lines l join book_accounts a on a.id = l.account_id where l.entry_id = e.id and l.debit > 0 limit 1),
      sum(c.amount), max(s.customer_name), '', e.created_by_name, sum(public.credit_left(s.id))
    from credit_payments c join book_entries e on e.id = c.entry_id join sales s on s.id = c.sale_id
    where c.business_id = p_business and not exists (select 1 from book_entries r where r.reverses = e.id) group by e.id) x(a, b, c, d, t, f, g, h, i, j, k)
  order by x.t desc, x.a limit 21 offset greatest(coalesce(p_offset, 0), 0);
end; $$;

do $$
declare
  f text;
begin
  foreach f in array array['record_sale(uuid, uuid, jsonb, text, date, text, text, text, numeric, text)', 'settle_table(uuid, uuid, text, numeric, text, text, numeric, text)', 'counter_payments(uuid, int)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end; $$;
