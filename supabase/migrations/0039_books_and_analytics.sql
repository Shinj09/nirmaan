-- Walk-in sales, bookkeeping (accounts, journal, ledger) and business analytics, for every kind of business.
--
-- The books never touch orders, bookings or fees: books_sync() reads them and writes what is missing. So a problem here
-- cannot stop an order. Entries are never changed or erased. A mistake gets a second entry that takes it back.
-- Money counts when it was received: a paid or delivered order, a finished booking with a price, a fee payment, a walk-in sale.
-- These are records for the owner and their accountant. They are not tax invoices, and VAT is not split out.

-- One row per business: the next numbers, and the last day of the closed period. Locking it makes numbers follow without gaps.
create table if not exists public.book_state (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  next_sale int not null default 1,
  next_entry int not null default 1,
  closed_to date
);

create table if not exists public.sales (
  id uuid primary key, -- chosen by the app, so a second tap or a retry does not save the sale twice
  business_id uuid not null references public.businesses(id) on delete cascade,
  sale_no int not null,
  sold_on date not null,
  method text not null check (method in ('cash', 'bank', 'credit')),
  total numeric(14,2) not null check (total > 0),
  note text not null default '' check (char_length(note) <= 200),
  sold_by uuid references auth.users(id) on delete set null,
  sold_by_name text not null default '',
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id) on delete set null,
  void_reason text not null default '' check (char_length(void_reason) <= 200),
  unique (business_id, sale_no)
);
create index if not exists sales_by_day on public.sales (business_id, sold_on desc);
create index if not exists sales_sold_by on public.sales (sold_by);
create index if not exists sales_voided_by on public.sales (voided_by);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('product', 'service', 'other')),
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity int not null check (quantity between 1 and 999),
  line_total numeric(14,2) not null check (line_total >= 0)
);
create index if not exists sale_items_sale on public.sale_items (sale_id);
create index if not exists sale_items_business on public.sale_items (business_id);
create index if not exists sale_items_product on public.sale_items (product_id);
create index if not exists sale_items_variant on public.sale_items (variant_id);

create table if not exists public.book_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code int not null check (code between 1000 and 5999),
  name text not null check (char_length(btrim(name)) between 1 and 60),
  kind text not null check (kind in ('asset', 'liability', 'equity', 'income', 'expense')),
  key text, -- set for the accounts the app writes to by itself
  unique (business_id, code),
  unique (business_id, key)
);
create unique index if not exists book_accounts_name on public.book_accounts (business_id, lower(btrim(name)));

create table if not exists public.book_entries (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  entry_no int not null,
  entry_date date not null,
  memo text not null check (char_length(memo) between 1 and 300),
  source text not null check (source in ('order', 'booking', 'fee', 'sale', 'manual', 'reversal')),
  source_id uuid,
  basis text not null default '', -- what an automatic entry was made from; when this changes, the entry is taken back and written again
  reverses uuid unique references public.book_entries(id),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null default '',
  created_at timestamptz not null default now(),
  unique (business_id, entry_no)
);
create index if not exists book_entries_by_day on public.book_entries (business_id, entry_date);
create index if not exists book_entries_source on public.book_entries (business_id, source, source_id);
create index if not exists book_entries_created_by on public.book_entries (created_by);

create table if not exists public.book_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.book_entries(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  account_id uuid not null references public.book_accounts(id),
  position int not null,
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0),
  check ((debit = 0) <> (credit = 0))
);
create index if not exists book_lines_entry on public.book_lines (entry_id);
create index if not exists book_lines_account on public.book_lines (account_id);
create index if not exists book_lines_business on public.book_lines (business_id);

-- Reading only, and only through these rules. All writing goes through the functions below.
do $$
declare
  t text;
begin
  foreach t in array array['book_state', 'sales', 'sale_items', 'book_accounts', 'book_entries', 'book_lines'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    if t <> 'book_state' then execute format('grant select on public.%I to authenticated', t); end if;
  end loop;
  foreach t in array array['book_accounts', 'book_entries', 'book_lines'] loop
    execute format('create policy %I on public.%I for select to authenticated using (business_id in (
      select m.business_id from public.memberships m where m.user_id = (select auth.uid()) and m.role in (''owner'', ''admin'')))', t || '_read', t);
  end loop;
end; $$;
-- Staff see the sales they recorded themselves, never the whole income.
create policy sales_read on public.sales for select to authenticated using (
  business_id in (select m.business_id from public.memberships m where m.user_id = (select auth.uid()) and (m.role in ('owner', 'admin') or sold_by = (select auth.uid()))));
create policy sale_items_read on public.sale_items for select to authenticated using (sale_id in (select s.id from public.sales s));

create or replace function public.check_books(p_business uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin(p_business) then
    raise exception 'Only the owner and admins can see the numbers and the books.' using errcode = '42501';
  end if;
end; $$;

create or replace function public.member_name(p_business uuid) returns text
language sql stable security definer set search_path = public as $$
  select left(coalesce(
    (select p.full_name from public.people p where p.business_id = p_business and p.user_id = auth.uid() and p.kind = 'staff' limit 1),
    nullif(btrim((select u.raw_user_meta_data ->> 'full_name' from auth.users u where u.id = auth.uid())), ''), ''), 100);
$$;

-- The starting accounts. Called again it adds nothing.
create or replace function public.book_open(p_business uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into book_state (business_id) values (p_business) on conflict do nothing;
  if exists (select 1 from book_accounts a where a.business_id = p_business and a.key is not null) then return; end if;
  insert into book_accounts (business_id, code, name, kind, key) values
    (p_business, 1000, 'Cash in hand', 'asset', 'cash'), (p_business, 1010, 'Bank and wallets', 'asset', 'bank'),
    (p_business, 1100, 'Customers owe you', 'asset', 'receivable'), (p_business, 1500, 'Equipment and furniture', 'asset', 'equipment'),
    (p_business, 2000, 'You owe suppliers', 'liability', 'payable'), (p_business, 2100, 'Loans', 'liability', 'loan'),
    (p_business, 3000, 'Owner''s money put in', 'equity', 'capital'), (p_business, 3100, 'Owner''s money taken out', 'equity', 'drawings'),
    (p_business, 4000, 'Sales', 'income', 'sales'), (p_business, 4010, 'Services', 'income', 'services'),
    (p_business, 4020, 'Fees', 'income', 'fees'), (p_business, 4090, 'Other income', 'income', 'other_income'),
    (p_business, 5000, 'Goods and materials', 'expense', 'goods'), (p_business, 5100, 'Salaries', 'expense', 'salaries'),
    (p_business, 5110, 'Rent', 'expense', 'rent'), (p_business, 5120, 'Electricity, water, internet', 'expense', 'utilities'),
    (p_business, 5130, 'Transport and delivery', 'expense', 'transport'), (p_business, 5140, 'Advertising', 'expense', 'advertising'),
    (p_business, 5150, 'Repairs', 'expense', 'repairs'), (p_business, 5190, 'Other expenses', 'expense', 'other_expense')
  on conflict do nothing;
end; $$;

-- The one way an entry is written. Lines name an account by id or by key. The caller must hold the book_state row.
create or replace function public.book_post(p_business uuid, p_id uuid, p_date date, p_memo text, p_source text, p_source_id uuid, p_basis text, p_reverses uuid, p_lines jsonb)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_no int;
  v_id uuid := coalesce(p_id, gen_random_uuid());
  v_count int;
begin
  if (select sum((l ->> 'debit')::numeric) is distinct from sum((l ->> 'credit')::numeric) or count(*) < 2 from jsonb_array_elements(p_lines) l) then
    raise exception 'Both sides of the entry must be the same amount.' using errcode = '22023';
  end if;
  update book_state s set next_entry = s.next_entry + 1 where s.business_id = p_business returning s.next_entry - 1 into v_no;
  insert into book_entries (id, business_id, entry_no, entry_date, memo, source, source_id, basis, reverses, created_by, created_by_name)
    values (v_id, p_business, v_no, p_date, left(p_memo, 300), p_source, p_source_id, coalesce(p_basis, ''), p_reverses,
            case when p_basis is null then auth.uid() end, case when p_basis is null then public.member_name(p_business) else 'Automatic' end);
  insert into book_lines (entry_id, business_id, account_id, position, debit, credit)
    select v_id, p_business, a.id, l.ordinality, (l.value ->> 'debit')::numeric, (l.value ->> 'credit')::numeric
    from jsonb_array_elements(p_lines) with ordinality l
    join book_accounts a on a.business_id = p_business and (a.key = l.value ->> 'key' or a.id::text = l.value ->> 'account');
  get diagnostics v_count = row_count;
  if v_count <> jsonb_array_length(p_lines) then
    raise exception 'Choose accounts from the list.' using errcode = '22023';
  end if;
  return v_no;
end; $$;

-- Takes an entry back: the same lines the other way round, on the same day unless that day is closed.
create or replace function public.book_undo(p_entry uuid, p_why text, p_auto boolean) returns int
language plpgsql security definer set search_path = public as $$
declare
  e book_entries;
begin
  select * into e from book_entries x where x.id = p_entry;
  return public.book_post(e.business_id, null,
    case when e.entry_date > coalesce((select s.closed_to from book_state s where s.business_id = e.business_id), '-infinity') then e.entry_date else public.nepal_today() end,
    'Takes back no. ' || e.entry_no || ': ' || p_why, 'reversal', e.source_id, case when p_auto then '' end, e.id,
    (select jsonb_agg(jsonb_build_object('account', l.account_id, 'debit', l.credit, 'credit', l.debit) order by l.position) from book_lines l where l.entry_id = e.id));
end; $$;

-- Every piece of money received, from all four places. Analytics and the books both read this, so they cannot disagree.
create or replace function public.money_in(p_business uuid)
returns table (source text, source_id uuid, at timestamptz, day date, method text, amount numeric, services numeric, label text, phone_key text)
language sql stable security definer set search_path = public as $$
  select 'order', o.id, coalesce(o.paid_at, o.created_at), (coalesce(o.paid_at, o.created_at) at time zone 'Asia/Kathmandu')::date,
         case when o.payment_method = 'qr' then 'bank' else 'cash' end, o.total::numeric, 0::numeric, 'Order #' || o.order_no, public.phone_key(o.customer_phone)
  from orders o where o.business_id = p_business and o.total > 0 and o.status not in ('awaiting_payment', 'payment_check', 'cancelled')
    and (o.paid_at is not null or o.status = 'delivered')
  union all
  select 'booking', b.id, least(b.starts_at, now()), (least(b.starts_at, now()) at time zone 'Asia/Kathmandu')::date,
         'cash', b.price, b.price, 'Booking #' || b.booking_no || ', ' || b.service_name, public.phone_key(b.phone)
  from bookings b where b.business_id = p_business and b.status = 'done' and b.price > 0
  union all
  select 'fee', f.id, null, f.paid_on, case when f.method = 'cash' then 'cash' else 'bank' end, f.amount, 0, 'Fee receipt no. ' || f.receipt_no, null
  from fee_payments f where f.business_id = p_business and f.voided_at is null
  union all
  select 'sale', s.id, case when (s.created_at at time zone 'Asia/Kathmandu')::date = s.sold_on then s.created_at end, s.sold_on, s.method, s.total,
         coalesce((select sum(i.line_total) from sale_items i where i.sale_id = s.id and i.kind = 'service'), 0), 'Walk-in sale no. ' || s.sale_no, null
  from sales s where s.business_id = p_business and s.voided_at is null;
$$;

-- Brings the books up to date: takes back what is no longer true and writes what is missing. Returns how many entries it wrote.
-- At most about 3000 at a time, so a business with years of orders does not run into the time limit: the app asks again until less comes back.
create or replace function public.books_sync(p_business uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_closed date;
  v_n int := 0;
begin
  perform public.check_books(p_business);
  perform public.book_open(p_business);
  select s.closed_to into v_closed from book_state s where s.business_id = p_business for update;
  for r in
    select e.id, m.source_id is null gone from book_entries e
    left join public.money_in(p_business) m on m.source = e.source and m.source_id = e.source_id
    where e.business_id = p_business and e.source in ('order', 'booking', 'fee', 'sale')
      and not exists (select 1 from book_entries x where x.reverses = e.id)
      and (m.source_id is null or e.basis <> m.method || ':' || m.amount::numeric(14,2) || ':' || m.services::numeric(14,2))
    order by e.entry_no limit 3000
  loop
    perform public.book_undo(r.id, case when r.gone then 'cancelled' else 'changed' end, true);
    v_n := v_n + 1;
  end loop;
  for r in
    select m.* from public.money_in(p_business) m
    where not exists (select 1 from book_entries e where e.business_id = p_business and e.source = m.source and e.source_id = m.source_id
                      and not exists (select 1 from book_entries x where x.reverses = e.id))
    order by m.day, m.at nulls first, m.source_id limit 3000
  loop
    perform public.book_post(p_business, null, case when v_closed is null or r.day > v_closed then r.day else public.nepal_today() end,
      r.label, r.source, r.source_id, r.method || ':' || r.amount::numeric(14,2) || ':' || r.services::numeric(14,2), null,
      (select jsonb_agg(jsonb_build_object('key', l.k, 'debit', l.d, 'credit', l.c)) from (values
        (case r.method when 'credit' then 'receivable' else r.method end, r.amount, 0::numeric),
        (case when r.source = 'fee' then 'fees' else 'sales' end, 0, r.amount - r.services),
        ('services', 0, r.services)) l(k, d, c) where l.d + l.c > 0));
    v_n := v_n + 1;
  end loop;
  return v_n;
end; $$;

-- A sale at the counter. Names of items come from the shop's own list; the price may differ, because prices are agreed at the counter.
create or replace function public.record_sale(p_business uuid, p_id uuid, p_items jsonb, p_method text, p_day date, p_note text default '') returns int
language plpgsql security definer set search_path = public as $$
declare
  v_item jsonb;
  v_no int;
  v_total numeric := 0;
  v_price numeric;
  v_qty int;
  v_name text;
  v_kind text;
  v_product uuid;
  v_var product_variants;
  v_closed date;
begin
  if not public.is_member(p_business) or not public.business_has_module(p_business, 'core.customers') then
    raise exception 'Only the business''s team can record sales.' using errcode = '42501';
  end if;
  perform public.book_open(p_business);
  -- Everyone who sells for this business waits here for their turn, so numbers follow and a double tap is noticed.
  select s.closed_to into v_closed from book_state s where s.business_id = p_business for update;
  select s.sale_no into v_no from sales s where s.id = p_id and s.business_id = p_business;
  if v_no is not null then return v_no; end if;
  if p_id is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Add 1 to 30 lines.' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('cash', 'bank', 'credit') then
    raise exception 'Choose how it was paid.' using errcode = '22023';
  end if;
  if p_day is null or p_day > public.nepal_today() or p_day < public.nepal_today() - 30 or p_day <= v_closed then
    raise exception 'The day must be today or in the last 30 days, and not in a closed period.' using errcode = '22023';
  end if;
  update book_state s set next_sale = s.next_sale + 1 where s.business_id = p_business returning s.next_sale - 1 into v_no;
  -- The total is written at the end; until then it only has to be above 0.
  insert into sales (id, business_id, sale_no, sold_on, method, total, note, sold_by, sold_by_name)
    values (p_id, p_business, v_no, p_day, p_method, 1, left(btrim(coalesce(p_note, '')), 200), auth.uid(), public.member_name(p_business));
  for v_item in select value from jsonb_array_elements(p_items) loop
    if coalesce(v_item ->> 'price', '') !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' or coalesce(v_item ->> 'quantity', '') !~ '^[0-9]{1,3}$' or (v_item ->> 'quantity')::int < 1 then
      raise exception 'Every line needs a price and a quantity from 1 to 999.' using errcode = '22023';
    end if;
    v_price := (v_item ->> 'price')::numeric;
    v_qty := (v_item ->> 'quantity')::int;
    v_kind := v_item ->> 'kind';
    v_product := null;
    v_var := null;
    if v_kind = 'product' then
      select p.id, p.name into v_product, v_name from products p where p.id::text = v_item ->> 'id' and p.business_id = p_business;
      if v_product is not null and exists (select 1 from product_variants v where v.product_id = v_product) then
        select * into v_var from product_variants v where v.product_id = v_product and v.id::text = v_item ->> 'variant' for update;
        if v_var.id is null then raise exception 'Choose the size or colour of %.', v_name using errcode = '22023'; end if;
        if v_var.stock < v_qty then raise exception 'Only % left of %. Correct the count first.', v_var.stock, v_name using errcode = '22023'; end if;
        update product_variants set stock = stock - v_qty where id = v_var.id;
        v_name := v_name || coalesce(nullif(' (' || concat_ws(', ', nullif(v_var.size, ''), nullif(v_var.colour, '')) || ')', ' ()'), '');
      end if;
    elsif v_kind = 'service' then
      select b.name into v_name from booking_services b where b.id::text = v_item ->> 'id' and b.business_id = p_business;
    elsif v_kind = 'other' then
      v_name := nullif(left(btrim(coalesce(v_item ->> 'name', '')), 80), '');
    else
      v_name := null;
    end if;
    if v_name is null then raise exception 'Choose an item from the list, or write what was sold.' using errcode = '22023'; end if;
    insert into sale_items (sale_id, business_id, kind, product_id, variant_id, name, unit_price, quantity, line_total)
      values (p_id, p_business, v_kind, v_product, v_var.id, left(v_name, 200), v_price, v_qty, v_price * v_qty);
    v_total := v_total + v_price * v_qty;
    v_name := null;
  end loop;
  if v_total <= 0 then raise exception 'The total must be above 0.' using errcode = '22023'; end if;
  update sales set total = v_total where id = p_id;
  return v_no;
end; $$;

create or replace function public.void_sale(p_sale uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s sales;
begin
  select * into s from sales x where x.id = p_sale for update;
  if s.id is null or not public.is_admin(s.business_id) then
    raise exception 'Only the owner and admins can cancel a sale.' using errcode = '42501';
  end if;
  if s.voided_at is not null then raise exception 'This sale is already cancelled.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 200 then
    raise exception 'Write why this sale is cancelled (3 to 200 letters).' using errcode = '22023';
  end if;
  update product_variants v set stock = least(99999, v.stock + x.n)
    from (select i.variant_id, sum(i.quantity)::int n from sale_items i where i.sale_id = s.id and i.variant_id is not null group by 1) x where v.id = x.variant_id;
  update sales set voided_at = now(), voided_by = auth.uid(), void_reason = btrim(p_reason) where id = s.id;
end; $$;

create or replace function public.add_book_entry(p_business uuid, p_id uuid, p_day date, p_memo text, p_lines jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_closed date;
  v_no int;
begin
  perform public.check_books(p_business);
  perform public.book_open(p_business);
  select s.closed_to into v_closed from book_state s where s.business_id = p_business for update;
  select e.entry_no into v_no from book_entries e where e.id = p_id and e.business_id = p_business;
  if v_no is not null then return v_no; end if;
  if p_id is null or p_day is null or p_day > public.nepal_today() or p_day < public.nepal_today() - 1100 or p_day <= v_closed then
    raise exception 'The day must be today or in the last 3 years, and not in a closed period.' using errcode = '22023';
  end if;
  if char_length(btrim(coalesce(p_memo, ''))) not between 2 and 200 then
    raise exception 'Write what this is for (2 to 200 letters).' using errcode = '22023';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 2 and 20 or exists (
    select 1 from jsonb_array_elements(p_lines) l where coalesce(l ->> 'debit', '') !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$' or coalesce(l ->> 'credit', '') !~ '^[0-9]{1,9}(\.[0-9]{1,2})?$'
      or ((l ->> 'debit')::numeric = 0) = ((l ->> 'credit')::numeric = 0)) then
    raise exception 'Use 2 to 20 lines, each with an amount on one side.' using errcode = '22023';
  end if;
  return public.book_post(p_business, p_id, p_day, btrim(p_memo), 'manual', null, null, null, p_lines);
end; $$;

create or replace function public.reverse_book_entry(p_entry uuid, p_reason text) returns int
language plpgsql security definer set search_path = public as $$
declare
  e book_entries;
begin
  select * into e from book_entries x where x.id = p_entry;
  if e.id is null or not public.is_admin(e.business_id) then
    raise exception 'Only the owner and admins can correct the books.' using errcode = '42501';
  end if;
  perform 1 from book_state s where s.business_id = e.business_id for update;
  if e.source <> 'manual' then
    raise exception 'The app wrote this entry. Correct the order, booking, fee or sale instead, and the books follow.' using errcode = '22023';
  end if;
  if exists (select 1 from book_entries x where x.reverses = e.id) then raise exception 'This entry is already taken back.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 200 then
    raise exception 'Write why (3 to 200 letters).' using errcode = '22023';
  end if;
  return public.book_undo(e.id, btrim(p_reason), false);
end; $$;

create or replace function public.add_book_account(p_business uuid, p_name text, p_kind text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_from int := case p_kind when 'asset' then 1000 when 'liability' then 2000 when 'equity' then 3000 when 'income' then 4000 when 'expense' then 5000 end;
  v_code int;
  v_id uuid;
begin
  perform public.check_books(p_business);
  perform public.book_open(p_business);
  perform 1 from book_state s where s.business_id = p_business for update;
  if v_from is null or char_length(btrim(coalesce(p_name, ''))) not between 1 and 60 then
    raise exception 'Give the account a name (up to 60 letters) and a kind.' using errcode = '22023';
  end if;
  if exists (select 1 from book_accounts a where a.business_id = p_business and lower(btrim(a.name)) = lower(btrim(p_name))) then
    raise exception 'There is already an account with this name.' using errcode = '22023';
  end if;
  select coalesce(max(a.code), v_from + 199) + 1 into v_code from book_accounts a where a.business_id = p_business and a.code between v_from + 200 and v_from + 999 and a.key is null;
  if v_code > v_from + 999 or (select count(*) from book_accounts a where a.business_id = p_business) >= 150 then
    raise exception 'There are too many accounts.' using errcode = '22023';
  end if;
  while exists (select 1 from book_accounts a where a.business_id = p_business and a.code = v_code) loop v_code := v_code + 1; end loop;
  insert into book_accounts (business_id, code, name, kind) values (p_business, v_code, btrim(p_name), p_kind) returning id into v_id;
  return v_id;
end; $$;

-- After an accountant has checked a period nothing in it changes any more. There is no way back, so only the owner can do it.
create or replace function public.close_books(p_business uuid, p_to date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from memberships m where m.business_id = p_business and m.user_id = auth.uid() and m.role = 'owner') then
    raise exception 'Only the owner can close a period.' using errcode = '42501';
  end if;
  if public.books_sync(p_business) >= 3000 then raise exception 'The books are still being written. Please try again.' using errcode = '22023'; end if;
  if p_to is null or p_to >= public.nepal_today() or p_to <= (select s.closed_to from book_state s where s.business_id = p_business) then
    raise exception 'Choose a day before today and after the last closed day.' using errcode = '22023';
  end if;
  update book_state s set closed_to = p_to where s.business_id = p_business;
end; $$;

-- Every account with its balance before the period, what moved, and the checks an accountant asks for first.
create or replace function public.book_report(p_business uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_books(p_business);
  if p_from is null or p_to is null or p_from > p_to then raise exception 'Choose a first and a last day.' using errcode = '22023'; end if;
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(to_jsonb(x) order by x.code) from (
      select a.id, a.code, a.name, a.kind, a.key,
        coalesce(sum(l.debit - l.credit) filter (where e.entry_date < p_from), 0) opening,
        coalesce(sum(l.debit) filter (where e.entry_date >= p_from), 0) debit,
        coalesce(sum(l.credit) filter (where e.entry_date >= p_from), 0) credit
      from book_accounts a left join (book_lines l join book_entries e on e.id = l.entry_id and e.entry_date <= p_to) on l.account_id = a.id
      where a.business_id = p_business group by a.id) x), '[]'::jsonb),
    'closed_to', (select s.closed_to from book_state s where s.business_id = p_business),
    'checks', (select jsonb_build_object(
      'entries', count(*),
      'unbalanced', (select count(*) from (select 1 from book_lines l where l.business_id = p_business group by l.entry_id having sum(l.debit) <> sum(l.credit)) u),
      'missing', coalesce(max(e.entry_no), 0) - count(*),
      'by_hand', count(*) filter (where e.source = 'manual' and e.entry_date between p_from and p_to),
      'taken_back', count(*) filter (where e.source = 'reversal' and e.entry_date between p_from and p_to),
      'late', count(*) filter (where e.source = 'manual' and e.entry_date between p_from and p_to and (e.created_at at time zone 'Asia/Kathmandu')::date > e.entry_date + 7),
      'cancelled_sales', (select count(*) from sales s where s.business_id = p_business and s.voided_at is not null and s.sold_on between p_from and p_to))
      from book_entries e where e.business_id = p_business),
    'cash_low', (select jsonb_build_object('day', c.day, 'amount', c.total) from (
      select d.day, sum(d.n) over (order by d.day) total from (
        select e.entry_date as day, sum(l.debit - l.credit) n from book_lines l join book_entries e on e.id = l.entry_id
        join book_accounts a on a.id = l.account_id and a.key = 'cash' where l.business_id = p_business group by 1) d) c
      where c.day between p_from and p_to and c.total < 0 order by c.total, c.day limit 1));
end; $$;

create or replace function public.book_ledger(p_business uuid, p_account uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_books(p_business);
  return jsonb_build_object(
    'opening', coalesce((select sum(l.debit - l.credit) from book_lines l join book_entries e on e.id = l.entry_id
      where l.business_id = p_business and l.account_id = p_account and e.entry_date < p_from), 0),
    'lines', coalesce((select jsonb_agg(to_jsonb(x) order by x.day, x.entry_no, x.position) from (
      select e.entry_date as day, e.entry_no, l.position, e.memo, l.debit, l.credit from book_lines l join book_entries e on e.id = l.entry_id
      where l.business_id = p_business and l.account_id = p_account and e.entry_date between p_from and p_to
      order by e.entry_date, e.entry_no, l.position limit 5000) x), '[]'::jsonb));
end; $$;

create or replace function public.business_analytics(p_business uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_days int := p_to - p_from + 1;
begin
  perform public.check_books(p_business);
  if v_days is null or v_days not between 1 and 800 then raise exception 'Choose a period of up to two years.' using errcode = '22023'; end if;
  return (
    with money as materialized (select * from public.money_in(p_business)),
    now_in as (select * from money m where m.day between p_from and p_to),
    lines as (
      select i.product_id, i.name, i.quantity, i.line_total, 'product' kind from now_in n join order_items i on n.source = 'order' and i.order_id = n.source_id
      union all select i.product_id, i.name, i.quantity, i.line_total, i.kind from now_in n join sale_items i on n.source = 'sale' and i.sale_id = n.source_id
      union all select null, b.service_name, 1, b.price, 'service' from now_in n join bookings b on n.source = 'booking' and b.id = n.source_id
    ), best as (
      -- One item under one name, also after it was renamed and in every size.
      select coalesce(max(p.name), max(l.name)) name, min(l.kind) kind, sum(l.quantity) quantity, sum(l.line_total) amount
      from lines l left join products p on p.id = l.product_id
      group by coalesce(l.product_id::text, l.kind || lower(btrim(l.name)))
    ), first_seen as (select m.phone_key, min(m.day) as day from money m where m.phone_key is not null group by 1)
    select jsonb_build_object(
      'total', (select coalesce(sum(n.amount), 0) from now_in n), 'count', (select count(*) from now_in),
      'before_total', (select coalesce(sum(m.amount), 0) from money m where m.day between p_from - v_days and p_from - 1),
      'before_count', (select count(*) from money m where m.day between p_from - v_days and p_from - 1),
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'amount', x.a, 'count', x.c) order by x.day) from (select n.day, sum(n.amount) a, count(*) c from now_in n group by 1) x), '[]'),
      'sources', coalesce((select jsonb_agg(jsonb_build_object('id', x.source, 'amount', x.a, 'count', x.c) order by x.a desc) from (select n.source, sum(n.amount) a, count(*) c from now_in n group by 1) x), '[]'),
      'methods', coalesce((select jsonb_agg(jsonb_build_object('id', x.method, 'amount', x.a, 'count', x.c) order by x.a desc) from (select n.method, sum(n.amount) a, count(*) c from now_in n group by 1) x), '[]'),
      'weekdays', coalesce((select jsonb_agg(jsonb_build_object('id', x.d, 'amount', x.a, 'count', x.c) order by x.d) from (select extract(dow from n.day)::int d, sum(n.amount) a, count(*) c from now_in n group by 1) x), '[]'),
      'hours', coalesce((select jsonb_agg(jsonb_build_object('id', x.h, 'amount', x.a, 'count', x.c) order by x.h) from (select extract(hour from n.at at time zone 'Asia/Kathmandu')::int h, sum(n.amount) a, count(*) c from now_in n where n.at is not null group by 1) x), '[]'),
      'items', coalesce((select jsonb_agg(to_jsonb(x) order by x.amount desc, x.name) from (select b.* from best b order by b.amount desc, b.name limit 100) x), '[]'),
      'unsold', coalesce((select jsonb_agg(x.name order by x.name) from (select p.name from products p where p.business_id = p_business and p.is_available
        and not exists (select 1 from lines l where l.product_id = p.id) order by p.name limit 30) x), '[]'),
      'billed', coalesce((select jsonb_agg(to_jsonb(x) order by x.amount desc) from (select l.name, count(*) quantity, sum(l.amount) amount from fee_bills f join fee_bill_lines l on l.bill_id = f.id
        where f.business_id = p_business and f.cancelled_at is null and f.issued_on between p_from and p_to group by 1 order by 3 desc limit 50) x), '[]'),
      'customers', (select count(distinct n.phone_key) from now_in n), 'returning', (select count(distinct n.phone_key) from now_in n join first_seen f using (phone_key) where f.day < p_from),
      'cancelled_orders', (select count(*) from orders o where o.business_id = p_business and o.status = 'cancelled' and (o.created_at at time zone 'Asia/Kathmandu')::date between p_from and p_to),
      'no_shows', (select count(*) from bookings b where b.business_id = p_business and b.status = 'no_show' and (b.starts_at at time zone 'Asia/Kathmandu')::date between p_from and p_to),
      'enquiries', (select count(*) from enquiries e where e.business_id = p_business and (e.created_at at time zone 'Asia/Kathmandu')::date between p_from and p_to)));
end; $$;

do $$
declare
  f text;
begin
  foreach f in array array['check_books(uuid)', 'member_name(uuid)', 'book_open(uuid)', 'money_in(uuid)', 'book_undo(uuid, text, boolean)',
    'book_post(uuid, uuid, date, text, text, uuid, text, uuid, jsonb)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['books_sync(uuid)', 'record_sale(uuid, uuid, jsonb, text, date, text)', 'void_sale(uuid, text)', 'add_book_entry(uuid, uuid, date, text, jsonb)',
    'reverse_book_entry(uuid, text)', 'add_book_account(uuid, text, text)', 'close_books(uuid, date)', 'book_report(uuid, date, date)',
    'book_ledger(uuid, uuid, date, date)', 'business_analytics(uuid, date, date)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end; $$;
