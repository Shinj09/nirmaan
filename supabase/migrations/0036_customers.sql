-- Customers: one list per business, made from its orders, bookings and enquiries. The same phone number is the same
-- customer. Only what the team writes down itself (a name, an email address, a note, a walk-in customer) is stored
-- here; the rest is read from the records, so a deleted order also disappears from the list.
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
    "service.bookings": {"needs":["core.people"],"switchable":true},
    "school.classes": {"needs":["core.people"],"switchable":false},
    "school.marks": {"needs":["school.classes"],"switchable":false},
    "school.notices": {"needs":["school.classes"],"switchable":false},
    "school.fees": {"needs":["school.classes"],"switchable":false},
    "school.admissions": {"needs":["school.classes"],"switchable":true},
    "school.family": {"needs":["school.classes"],"switchable":false}
  },
  "industries": [
    {"id":"coaching","site":"school","words":"coaching|tuition|institute","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":[]},
    {"id":"college","site":"school","words":"college|campus","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":[]},
    {"id":"school","site":"school","words":"school|academy|montessori|kindergarten|education(?!.*consult)","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":[]},
    {"id":"salon","site":"store","words":"beauty|salon|parlou?r|barber|makeup| spa | nails? ","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","service.bookings"],"optional":["commerce.sizes"]},
    {"id":"services","site":"consultancy","words":"consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers"],"optional":[]},
    {"id":"hotel","site":"food","words":"hotel|resort|homestay|guest ?house|hostel","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes"]},
    {"id":"restaurant","site":"food","words":"restaurant| caf|bakery|food|momo|kitchen| bar |catering","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes"]},
    {"id":"clothing","site":"store","words":"clothing|fashion|boutique","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.sizes"],"optional":[]},
    {"id":"shop","site":"store","words":"shop|store|retail|commerce|cosmetic|pharmacy|mart ","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.sizes"],"optional":[]},
    {"id":"other","site":"general","words":"","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes"]}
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

-- One spelling for a phone number: only digits, without Nepal's country code. Null when it cannot be a number.
-- It reads no table and has no fixed search path, so the database can work it out inside a larger question (much faster).
create or replace function public.phone_key(p_phone text) returns text language sql immutable as $$
  select case when p_phone ~ '^9[0-9]{9}$' then p_phone
    when regexp_replace(p_phone, '[^0-9]', '', 'g') ~ '^(00)?977[0-9]{10}$' then right(regexp_replace(p_phone, '[^0-9]', '', 'g'), 10)
    when regexp_replace(p_phone, '[^0-9]', '', 'g') ~ '^[0-9]{7,15}$' then regexp_replace(p_phone, '[^0-9]', '', 'g') end;
$$;
revoke execute on function public.phone_key(text) from public, anon, authenticated;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  phone_key text not null check (phone_key ~ '^[0-9]{7,15}$'),
  phone text not null check (phone ~ '^[0-9+ -]{7,20}$'),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  email text not null default '' check (char_length(email) <= 100),
  note text not null default '' check (char_length(note) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, phone_key)
);
-- Nobody reads or writes the table directly: the functions below check who asks.
alter table public.customers enable row level security;
revoke all on public.customers from anon, authenticated;

create or replace function public.check_customers(p_business uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin(p_business) then
    raise exception 'Only the owner and admins can see customers.' using errcode = '42501';
  end if;
  if not public.business_has_module(p_business, 'core.customers') then
    raise exception 'This kind of business has no customer list.' using errcode = '22023';
  end if;
end; $$;
revoke execute on function public.check_customers(uuid) from public, anon, authenticated;

-- Every contact that counts. Orders that were never confirmed and requests that were turned down are left out,
-- so fake orders do not fill the list. "amount" is money the business counts as a sale.
create or replace function public.customer_contacts(p_business uuid, p_key text default null)
returns table (phone_key text, kind text, id uuid, at timestamptz, name text, phone text, email text, label text, status text, amount numeric)
language sql stable security definer set search_path = public as $$
  select x.* from (
    select public.phone_key(o.customer_phone) k, 'order', o.id, o.created_at, o.customer_name, o.customer_phone, '', '#' || o.order_no, o.status, o.total
    from public.orders o where o.business_id = p_business and o.status not in ('awaiting_payment', 'payment_check', 'cancelled')
    union all
    select public.phone_key(b.phone), 'booking', b.id, b.starts_at, b.customer_name, b.phone, '', b.service_name, b.status,
           case when b.status = 'done' then coalesce(b.price, 0) else 0 end
    from public.bookings b where b.business_id = p_business and b.status not in ('declined', 'cancelled')
    union all
    select public.phone_key(e.phone), 'enquiry', e.id, e.created_at, e.name, e.phone, e.email, e.subject, e.status, 0
    from public.enquiries e where e.business_id = p_business
  ) x where x.k is not null and (p_key is null or x.k = p_key);
$$;
revoke execute on function public.customer_contacts(uuid, text) from public, anon, authenticated;

create or replace function public.customer_list(p_business_id uuid, p_search text default '', p_sort text default 'recent', p_offset int default 0)
returns table (phone_key text, name text, phone text, email text, note text, saved boolean, orders bigint, bookings bigint, enquiries bigint,
               spent numeric, last_at timestamptz, total bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_words text := lower(btrim(left(coalesce(p_search, ''), 100)));
  v_digits text := regexp_replace(coalesce(p_search, ''), '[^0-9]', '', 'g');
begin
  perform public.check_customers(p_business_id);
  if v_digits like '977%' and length(v_digits) > 10 then v_digits := substr(v_digits, 4); end if;
  return query
  with seen as (
    select c.phone_key, (array_agg(c.name order by c.at desc))[1] name, (array_agg(c.phone order by c.at desc))[1] phone,
           coalesce((array_agg(c.email order by c.at desc) filter (where c.email <> ''))[1], '') email,
           count(*) filter (where c.kind = 'order') orders, count(*) filter (where c.kind = 'booking') bookings,
           count(*) filter (where c.kind = 'enquiry') enquiries, sum(c.amount) spent, max(c.at) last_at
    from public.customer_contacts(p_business_id) c group by c.phone_key
  ), everyone as (
    select coalesce(s.phone_key, n.phone_key) phone_key, coalesce(s.name, n.name) name, coalesce(s.phone, n.phone) phone,
           coalesce(nullif(s.email, ''), n.email, '') email, coalesce(s.note, '') note, s.id is not null saved,
           coalesce(n.orders, 0) orders, coalesce(n.bookings, 0) bookings, coalesce(n.enquiries, 0) enquiries,
           coalesce(n.spent, 0) spent, coalesce(n.last_at, s.created_at) last_at
    from seen n full join (select * from public.customers c where c.business_id = p_business_id) s on s.phone_key = n.phone_key
  )
  select e.*, count(*) over () from everyone e
  where v_words = '' or position(v_words in lower(e.name)) > 0 or (length(v_digits) >= 3 and position(v_digits in e.phone_key) > 0)
  order by case when p_sort = 'spent' then e.spent end desc nulls last, e.last_at desc, e.phone_key
  limit 30 offset greatest(0, coalesce(p_offset, 0));
end; $$;

create or replace function public.customer_history(p_business_id uuid, p_key text)
returns table (kind text, id uuid, at timestamptz, label text, status text, amount numeric)
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.check_customers(p_business_id);
  return query select c.kind, c.id, c.at, c.label, c.status, c.amount
    from public.customer_contacts(p_business_id, coalesce(p_key, '')) c order by c.at desc, c.id limit 50;
end; $$;

-- p_new: a customer typed in by hand. A number that is already saved is refused then, so an old note is never overwritten.
create or replace function public.save_customer(p_business_id uuid, p_name text, p_phone text, p_email text, p_note text, p_new boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_key text := public.phone_key(p_phone);
  v_name text := btrim(coalesce(p_name, ''));
  v_email text := btrim(coalesce(p_email, ''));
  v_note text := btrim(coalesce(p_note, ''));
begin
  perform public.check_customers(p_business_id);
  if char_length(v_name) not between 1 and 100 then
    raise exception 'Please enter a name (up to 100 letters).' using errcode = '22023';
  end if;
  if v_key is null or btrim(p_phone) !~ '^[0-9+ -]{7,20}$' then
    raise exception 'Please enter a valid phone number.' using errcode = '22023';
  end if;
  if v_email <> '' and (char_length(v_email) > 100 or v_email !~ '^[^[:space:]@<>"]+@[^[:space:]@<>"]+\.[^[:space:]@<>"]+$') then
    raise exception 'Please check the email address.' using errcode = '22023';
  end if;
  if char_length(v_note) > 1000 then
    raise exception 'The note is too long (up to 1000 letters).' using errcode = '22023';
  end if;
  if (select count(*) from public.customers c where c.business_id = p_business_id) >= 20000 then
    raise exception 'The list is full.' using errcode = '54000';
  end if;
  insert into public.customers as c (business_id, phone_key, phone, name, email, note)
    values (p_business_id, v_key, btrim(p_phone), v_name, v_email, v_note)
    on conflict (business_id, phone_key) do update
      set name = excluded.name, email = excluded.email, note = excluded.note, updated_at = now()
      where not coalesce(p_new, true);
  if not found then
    raise exception 'This phone number is already in your list.' using errcode = '22023';
  end if;
end; $$;

-- Forgets what the team wrote down. Orders, bookings and enquiries stay, and are deleted on their own pages.
create or replace function public.forget_customer(p_business_id uuid, p_key text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.check_customers(p_business_id);
  delete from public.customers c where c.business_id = p_business_id and c.phone_key = p_key;
end; $$;

revoke execute on function public.customer_list(uuid, text, text, int), public.customer_history(uuid, text),
  public.save_customer(uuid, text, text, text, text, boolean), public.forget_customer(uuid, text) from public, anon;
grant execute on function public.customer_list(uuid, text, text, int), public.customer_history(uuid, text),
  public.save_customer(uuid, text, text, text, text, boolean), public.forget_customer(uuid, text) to authenticated;
