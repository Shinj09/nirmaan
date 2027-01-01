-- Tables in a restaurant: what each table ordered, and one tap to close it as paid or on credit. A closed table becomes a
-- normal walk-in sale (0039), so stock, analytics and the books follow by themselves. Also: who still owes money, by name.
do $$
declare
  -- The same list as src/platform/registry.js. A test in the app compares the two.
  r jsonb := $registry$
{
  "modules": {
    "core.website": {"needs":[],"switchable":false},
    "core.enquiries": {"needs":[],"switchable":false},
    "core.people": {"needs":[],"switchable":false},
    "core.customers": {"needs":[],"switchable":false},
    "commerce.items": {"needs":[],"switchable":false},
    "commerce.orders": {"needs":["commerce.items"],"switchable":true},
    "commerce.sizes": {"needs":["commerce.items"],"switchable":true},
    "commerce.bot": {"needs":["commerce.items"],"switchable":true},
    "commerce.tables": {"needs":["commerce.items","core.customers"],"switchable":true},
    "service.bookings": {"needs":["core.people"],"switchable":true},
    "school.classes": {"needs":["core.people"],"switchable":false},
    "school.marks": {"needs":["school.classes"],"switchable":false},
    "school.notices": {"needs":["school.classes"],"switchable":false},
    "school.fees": {"needs":["school.classes"],"switchable":false},
    "school.admissions": {"needs":["school.classes"],"switchable":true},
    "school.family": {"needs":["school.classes"],"switchable":false},
    "school.photos": {"needs":["school.classes"],"switchable":true}
  },
  "industries": [
    {"id":"coaching","site":"school","words":"coaching|tuition|institute","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":["school.photos"]},
    {"id":"college","site":"school","words":"college|campus","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":["school.photos"]},
    {"id":"school","site":"school","words":"school|academy|montessori|kindergarten|education(?!.*consult)","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":["school.photos"]},
    {"id":"salon","site":"store","words":"beauty|salon|parlou?r|barber|makeup| spa | nails? ","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","service.bookings"],"optional":["commerce.sizes","commerce.bot"]},
    {"id":"services","site":"consultancy","words":"consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers"],"optional":[]},
    {"id":"hotel","site":"food","words":"hotel|resort|homestay|guest ?house|hostel","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes","commerce.bot","commerce.tables"]},
    {"id":"restaurant","site":"food","words":"restaurant| caf|bakery|food|momo|kitchen| bar |catering","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.tables"],"optional":["commerce.sizes","commerce.bot"]},
    {"id":"clothing","site":"store","words":"clothing|fashion|boutique","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.sizes"],"optional":["commerce.bot"]},
    {"id":"shop","site":"store","words":"shop|store|retail|commerce|cosmetic|pharmacy|mart ","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.sizes"],"optional":["commerce.bot"]},
    {"id":"other","site":"general","words":"","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes","commerce.bot"]}
  ]
}
$registry$;
begin
  insert into public.module_registry (id, switchable) select m.key, (m.value ->> 'switchable')::boolean from jsonb_each(r -> 'modules') m
    on conflict (id) do update set switchable = excluded.switchable;
  -- The lists are rebuilt from the text above. No business record hangs on these two tables.
  delete from public.module_dependencies;
  insert into public.module_dependencies (module_id, needs)
    select m.key, n from jsonb_each(r -> 'modules') m, jsonb_array_elements_text(m.value -> 'needs') n;
  insert into public.industry_registry (id, position, site, words)
    select i.value ->> 'id', i.ordinality, i.value ->> 'site', i.value ->> 'words' from jsonb_array_elements(r -> 'industries') with ordinality i
    on conflict (id) do update set position = excluded.position, site = excluded.site, words = excluded.words;
  delete from public.industry_modules;
  insert into public.industry_modules (industry_id, module_id, starts_on)
    select i ->> 'id', m, true from jsonb_array_elements(r -> 'industries') i, jsonb_array_elements_text(i -> 'modules') m
    union all
    select i ->> 'id', m, false from jsonb_array_elements(r -> 'industries') i, jsonb_array_elements_text(i -> 'optional') m;
end; $$;

create table if not exists public.table_setup (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  tables int not null check (tables between 1 and 200)
);

-- One open bill for a table. Its id becomes the id of the sale, so closing it twice cannot make two sales.
create table if not exists public.table_bills (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  table_no int not null check (table_no between 1 and 200),
  opened_at timestamptz not null default now(),
  unique (business_id, table_no)
);

create table if not exists public.table_items (
  id uuid primary key, -- chosen by the app, so a retry on bad wifi does not add the food twice
  bill_id uuid not null references public.table_bills(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.product_variants(id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity int not null check (quantity between 1 and 999),
  added_by uuid references auth.users(id) on delete set null,
  added_by_name text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists table_items_bill on public.table_items (bill_id);
create index if not exists table_items_business on public.table_items (business_id);
create index if not exists table_items_product on public.table_items (product_id);
create index if not exists table_items_variant on public.table_items (variant_id);
create index if not exists table_items_added_by on public.table_items (added_by);

-- Who owes for a sale on credit, and what they paid back since. The entry is in the journal: taking it back there makes the debt open again.
alter table public.sales add column if not exists customer_name text not null default '' check (char_length(customer_name) <= 100);
alter table public.sales add column if not exists customer_phone text not null default '' check (char_length(customer_phone) <= 20);
create table if not exists public.credit_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  entry_id uuid not null references public.book_entries(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  unique (entry_id, sale_id)
);
create index if not exists credit_payments_sale on public.credit_payments (sale_id);
create index if not exists credit_payments_business on public.credit_payments (business_id);
create index if not exists sales_on_credit on public.sales (business_id, sold_on) where method = 'credit' and voided_at is null;

do $$
declare
  t text;
begin
  foreach t in array array['table_setup', 'table_bills', 'table_items', 'credit_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    -- The team sees the tables. Nobody writes here directly, and what people owe is read only through credit_list().
    if t <> 'credit_payments' then
      execute format('grant select on public.%I to authenticated', t);
      execute format('create policy %I on public.%I for select to authenticated using (business_id in (select public.my_business_ids()))', t || '_read', t);
    end if;
  end loop;
end; $$;

alter table public.business_activity drop constraint if exists business_activity_action_check;
alter table public.business_activity add constraint business_activity_action_check check (action in ('member_joined', 'member_role', 'member_removed',
  'payment_settings', 'payment_method', 'profile', 'website_published', 'website_unpublished', 'order_deleted', 'fee_payment_voided', 'module', 'table_item_removed'));

-- record_sale also keeps who owes, and takes longer bills. Everything else in it stays the same; stops if a line is not found.
do $$
declare
  f text := pg_get_functiondef('public.record_sale(uuid, uuid, jsonb, text, date, text)'::regprocedure);
  c text[];
begin
  foreach c slice 1 in array array[
    ['p_note text DEFAULT ''''::text)', 'p_note text DEFAULT ''''::text, p_customer text DEFAULT ''''::text, p_phone text DEFAULT ''''::text)'],
    ['method, total, note, sold_by, sold_by_name)', 'method, total, note, sold_by, sold_by_name, customer_name, customer_phone)'],
    ['auth.uid(), public.member_name(p_business));', 'auth.uid(), public.member_name(p_business),
            case when p_method = ''credit'' then left(btrim(coalesce(p_customer, '''')), 100) else '''' end, case when p_method = ''credit'' then left(btrim(coalesce(p_phone, '''')), 20) else '''' end);'],
    ['not between 1 and 30 then', 'not between 1 and 100 then'], ['Add 1 to 30 lines.', 'Add 1 to 100 lines.']
  ] loop
    if (length(f) - length(replace(f, c[1], ''))) / length(c[1]) <> 1 then raise exception 'record_sale changed: %', c[1]; end if;
    f := replace(f, c[1], c[2]);
  end loop;
  drop function public.record_sale(uuid, uuid, jsonb, text, date, text);
  execute f;
end; $$;
revoke execute on function public.record_sale(uuid, uuid, jsonb, text, date, text, text, text) from public, anon;
grant execute on function public.record_sale(uuid, uuid, jsonb, text, date, text, text, text) to authenticated;

-- A sale that was partly paid back cannot be cancelled, and tables with food on them cannot be switched off.
do $$
declare
  f text := pg_get_functiondef('public.void_sale(uuid, text)'::regprocedure);
  a text := 'update product_variants v set stock';
begin
  if (length(f) - length(replace(f, a, ''))) / length(a) <> 1 then raise exception 'void_sale changed'; end if;
  execute replace(f, a, 'perform 1 from book_state b where b.business_id = s.business_id for update;
  if public.credit_left(s.id) < s.total then
    raise exception ''Part of this credit was paid back. Take that entry back in the journal first.'' using errcode = ''22023'';
  end if;
  ' || a);
  f := pg_get_functiondef('public.set_module(uuid, text, boolean)'::regprocedure);
  a := 'elsif p_module = ''commerce.sizes'' and';
  if (length(f) - length(replace(f, a, ''))) / length(a) <> 1 then raise exception 'set_module changed'; end if;
  execute replace(f, a, 'elsif p_module = ''commerce.tables'' and exists (select 1 from public.table_bills t where t.business_id = p_business_id) then
      raise exception ''Some tables still have an open bill. Close them first.'' using errcode = ''22023'';
    ' || a);
end; $$;

-- What is still owed for one sale. A payment that was taken back in the journal does not count.
create or replace function public.credit_left(p_sale uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select s.total - coalesce((select sum(c.amount) from credit_payments c where c.sale_id = s.id
    and not exists (select 1 from book_entries r where r.reverses = c.entry_id)), 0) from sales s where s.id = p_sale;
$$;
revoke execute on function public.credit_left(uuid) from public, anon, authenticated;

create or replace function public.check_tables(p_business uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_member(p_business) or not public.business_has_module(p_business, 'commerce.tables') then
    raise exception 'Only the team of a restaurant with tables can do this.' using errcode = '42501';
  end if;
end; $$;
revoke execute on function public.check_tables(uuid) from public, anon, authenticated;

create or replace function public.set_tables(p_business uuid, p_tables int) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_open int;
begin
  perform public.check_tables(p_business);
  if not public.is_admin(p_business) then
    raise exception 'Only the owner and admins can change the number of tables.' using errcode = '42501';
  end if;
  if p_tables is null or p_tables not between 1 and 200 then raise exception 'Choose 1 to 200 tables.' using errcode = '22023'; end if;
  insert into table_setup (business_id, tables) values (p_business, p_tables) on conflict (business_id) do update set tables = excluded.tables;
  select max(b.table_no) into v_open from table_bills b where b.business_id = p_business;
  if v_open > p_tables then raise exception 'Table % still has an open bill. Close it first.', v_open using errcode = '22023'; end if;
end; $$;

-- Adds what a table ordered. Names and prices come from the menu; only "something else" brings its own.
create or replace function public.add_to_table(p_business uuid, p_table int, p_items jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_bill uuid;
  i jsonb;
  p products;
  v product_variants;
begin
  perform public.check_tables(p_business);
  -- Holding the row means the number of tables cannot shrink under an order.
  perform 1 from table_setup s where s.business_id = p_business and p_table between 1 and s.tables for share;
  if not found then raise exception 'This table does not exist.' using errcode = '22023'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'Choose what the table ordered.' using errcode = '22023';
  end if;
  insert into table_bills (business_id, table_no) values (p_business, p_table)
    on conflict (business_id, table_no) do update set table_no = excluded.table_no returning id into v_bill;
  for i in select value from jsonb_array_elements(p_items) loop
    if coalesce(i ->> 'quantity', '') !~ '^[0-9]{1,3}$' or (i ->> 'quantity')::int < 1 or coalesce(i ->> 'line', '') !~ '^[0-9a-f-]{36}$' then
      raise exception 'Every line needs a quantity from 1 to 999.' using errcode = '22023';
    end if;
    p := null;
    v := null;
    if i ->> 'id' is not null then
      select * into p from products x where x.id::text = i ->> 'id' and x.business_id = p_business;
      if p.id is null then raise exception 'One of these items is no longer on the menu.' using errcode = '22023'; end if;
      if not p.in_stock then raise exception '% is sold out.', p.name using errcode = '22023'; end if;
      if exists (select 1 from product_variants x where x.product_id = p.id) then
        select * into v from product_variants x where x.product_id = p.id and x.id::text = i ->> 'variant';
        if v.id is null then raise exception 'Choose the size or colour of %.', p.name using errcode = '22023'; end if;
      end if;
    elsif nullif(btrim(coalesce(i ->> 'name', '')), '') is null or coalesce(i ->> 'price', '') !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' then
      raise exception 'Every line needs a name and a price.' using errcode = '22023';
    end if;
    insert into table_items (id, bill_id, business_id, product_id, variant_id, name, unit_price, quantity, added_by, added_by_name)
      values ((i ->> 'line')::uuid, v_bill, p_business, p.id, v.id,
        case when p.id is null then left(btrim(i ->> 'name'), 80)
          else left(p.name || coalesce(nullif(' (' || concat_ws(', ', nullif(v.size, ''), nullif(v.colour, '')) || ')', ' ()'), ''), 200) end,
        case when p.id is null then (i ->> 'price')::numeric else p.price end, (i ->> 'quantity')::int, auth.uid(), public.member_name(p_business))
      on conflict (id) do nothing;
  end loop;
  if (select count(*) from table_items t where t.bill_id = v_bill) > 100 then
    raise exception 'This bill is full. Close it and start a new one.' using errcode = '22023';
  end if;
  -- When nothing new was added (the same lines sent again for another table), no empty bill stays behind.
  delete from table_bills b where b.id = v_bill and not exists (select 1 from table_items t where t.bill_id = b.id);
end; $$;

-- Changes the quantity of one line; 0 takes it off. The owner sees in the activity log what was taken off, except a quick
-- correction by the same person, because food that disappears from a bill can be money that disappears.
create or replace function public.change_table_item(p_item uuid, p_quantity int) returns void
language plpgsql security definer set search_path = public as $$
declare
  t table_items;
  v_table int;
begin
  select * into t from table_items x where x.id = p_item;
  if t.id is null then raise exception 'This line is no longer on the bill.' using errcode = '22023'; end if;
  perform public.check_tables(t.business_id);
  if p_quantity is null or p_quantity not between 0 and 999 then raise exception 'Choose a quantity from 0 to 999.' using errcode = '22023'; end if;
  select b.table_no into v_table from table_bills b where b.id = t.bill_id for update;
  select * into t from table_items x where x.id = p_item; -- again, now that nobody else can change it
  if t.id is null then raise exception 'This line is no longer on the bill.' using errcode = '22023'; end if;
  if p_quantity = 0 then
    delete from table_items where id = t.id;
    delete from table_bills b where b.id = t.bill_id and not exists (select 1 from table_items x where x.bill_id = b.id);
  else
    update table_items set quantity = p_quantity where id = t.id;
  end if;
  if p_quantity < t.quantity and (t.added_by is distinct from auth.uid() or t.created_at < now() - interval '2 minutes') then
    perform public.log_activity(t.business_id, 'table_item_removed', null, jsonb_build_object('table', v_table, 'name', left(t.name, 100), 'count', t.quantity - p_quantity, 'price', t.unit_price));
  end if;
end; $$;

-- Closes a table: one walk-in sale, and the table is free again. p_total is what the person saw, so nobody is charged for
-- something that was added at the same moment. On credit a name is needed.
create or replace function public.settle_table(p_business uuid, p_bill uuid, p_method text, p_total numeric, p_customer text default '', p_phone text default '') returns int
language plpgsql security definer set search_path = public as $$
declare
  b table_bills;
  v_no int;
  v_items jsonb;
  v_total numeric;
begin
  perform public.check_tables(p_business);
  select * into b from table_bills x where x.id = p_bill and x.business_id = p_business for update;
  if b.id is null then
    select s.sale_no into v_no from sales s where s.id = p_bill and s.business_id = p_business; -- a second tap
    if v_no is null then raise exception 'This bill is no longer open.' using errcode = '22023'; end if;
    return v_no;
  end if;
  if p_method = 'credit' and char_length(btrim(coalesce(p_customer, ''))) < 2 then
    raise exception 'Write the name of who pays later.' using errcode = '22023';
  end if;
  select sum(t.unit_price * t.quantity) into v_total from table_items t where t.bill_id = b.id;
  if v_total is distinct from p_total then raise exception 'The bill has just changed. Look at it once more.' using errcode = '22023'; end if;
  -- The same food from several rounds becomes one line. An item that left the menu since keeps its name.
  select jsonb_agg(jsonb_build_object('kind', case when x.known then 'product' else 'other' end, 'id', x.product_id, 'variant', x.variant_id,
      'name', x.name, 'price', x.unit_price::text, 'quantity', x.n::text) order by x.first) into v_items
  from (select t.product_id, t.variant_id, t.name, t.unit_price, sum(t.quantity) n, min(t.created_at) as first,
      t.product_id is not null and (t.variant_id is not null or not exists (select 1 from product_variants v where v.product_id = t.product_id)) known
    from table_items t where t.bill_id = b.id group by 1, 2, 3, 4) x;
  v_no := public.record_sale(p_business, b.id, v_items, p_method, public.nepal_today(), 'Table ' || b.table_no, p_customer, p_phone);
  delete from table_bills x where x.id = b.id;
  return v_no;
end; $$;

-- Every sale on credit that is not fully paid back, oldest first.
create or replace function public.credit_list(p_business uuid)
returns table (sale_id uuid, sale_no int, sold_on date, customer text, phone text, note text, total numeric, still_owed numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_books(p_business);
  return query select * from (
    select s.id, s.sale_no, s.sold_on, s.customer_name, s.customer_phone, s.note, s.total, public.credit_left(s.id) n
    from sales s where s.business_id = p_business and s.method = 'credit' and s.voided_at is null) x
  where x.n > 0 order by x.sold_on, x.sale_no limit 1000;
end; $$;

-- A person pays back all or a part: the oldest sale first. It is no new income, so it moves from "Customers owe you" to cash or bank.
create or replace function public.collect_credit(p_business uuid, p_id uuid, p_sales uuid[], p_amount numeric, p_method text) returns void
language plpgsql security definer set search_path = public as $$
declare
  s record;
  v_rest numeric := p_amount;
  v_name text;
begin
  perform public.check_books(p_business);
  perform public.book_open(p_business);
  perform 1 from book_state b where b.business_id = p_business for update;
  if exists (select 1 from book_entries e where e.id = p_id and e.business_id = p_business) then return; end if; -- a second tap
  if p_id is null or p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then raise exception 'Write how much was paid.' using errcode = '22023'; end if;
  if p_method is null or p_method not in ('cash', 'bank') then raise exception 'Choose how it was paid.' using errcode = '22023'; end if;
  select max(x.customer_name) into v_name from sales x where x.id = any (p_sales) and x.business_id = p_business;
  perform public.book_post(p_business, p_id, public.nepal_today(), coalesce(nullif(v_name, ''), 'A customer') || ' paid what they owed', 'manual', null, null, null,
    jsonb_build_array(jsonb_build_object('key', p_method, 'debit', p_amount, 'credit', 0), jsonb_build_object('key', 'receivable', 'debit', 0, 'credit', p_amount)));
  for s in select x.id, public.credit_left(x.id) n from sales x
    where x.id = any (p_sales) and x.business_id = p_business and x.method = 'credit' and x.voided_at is null order by x.sold_on, x.sale_no
  loop
    exit when v_rest <= 0;
    if s.n > 0 then
      insert into credit_payments (business_id, entry_id, sale_id, amount) values (p_business, p_id, s.id, least(s.n, v_rest));
      v_rest := v_rest - least(s.n, v_rest);
    end if;
  end loop;
  if v_rest > 0 then raise exception 'That is more than this person still owes.' using errcode = '22023'; end if;
end; $$;

do $$
declare
  f text;
begin
  foreach f in array array['set_tables(uuid, int)', 'add_to_table(uuid, int, jsonb)', 'change_table_item(uuid, int)',
    'settle_table(uuid, uuid, text, numeric, text, text)', 'credit_list(uuid)', 'collect_credit(uuid, uuid, uuid[], numeric, text)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end; $$;
