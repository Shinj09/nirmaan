-- School fees: fee items (the price list), bills for students, and payments with receipt numbers.
--
-- Who can do what:
--   owner/admins : everything below. Teachers and other staff do not see fees.
--   guardians    : their own child's bills and payments only, through child_fees().
-- Money records are never edited or deleted. A wrong payment is voided with a reason and a wrong bill is
-- cancelled, so the history stays. A student who has fee records cannot be deleted (mark them as left instead).
-- There is no online payment here: the office records money it has received (cash, bank, eSewa, Khalti, Fonepay).
-- Amounts are rupees with up to 2 decimals (paisa); a single amount is at most Rs. 1,00,00,000.

create table if not exists public.fee_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  class_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  amount numeric(12,2) not null check (amount >= 0 and amount <= 10000000),
  frequency text not null default 'monthly' check (frequency in ('monthly', 'term', 'yearly', 'once')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  foreign key (class_id, business_id) references public.classes(id, business_id) on delete cascade
);
create index if not exists fee_items_business_idx on public.fee_items(business_id);

create table if not exists public.fee_bills (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  person_id uuid not null,
  bill_no int not null,
  period text not null check (char_length(btrim(period)) between 1 and 40),
  issued_on date not null default ((now() at time zone 'Asia/Kathmandu')::date),
  due_on date,
  note text not null default '' check (char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users(id) on delete set null,
  unique (business_id, bill_no),
  -- No "on delete": a student with bills cannot be deleted on their own. Deleting the whole school still works.
  foreign key (person_id, business_id) references public.people(id, business_id)
);
create index if not exists fee_bills_person_idx on public.fee_bills(person_id);
-- One bill per student per period ("Poush 2083"), so running the monthly bills twice cannot charge twice.
-- A cancelled bill does not count, so the period can be billed again after a mistake.
create unique index if not exists fee_bills_one_per_period on public.fee_bills (person_id, lower(period)) where cancelled_at is null;

create table if not exists public.fee_bill_lines (
  id uuid primary key default gen_random_uuid(),
  bill_id uuid not null references public.fee_bills(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  -- A negative line is a discount or scholarship.
  amount numeric(12,2) not null check (amount between -10000000 and 10000000),
  position int not null default 0
);
create index if not exists fee_bill_lines_bill_idx on public.fee_bill_lines(bill_id);

create table if not exists public.fee_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  person_id uuid not null,
  receipt_no int not null,
  amount numeric(12,2) not null check (amount > 0 and amount <= 10000000),
  method text not null check (method in ('cash', 'bank', 'esewa', 'khalti', 'fonepay', 'cheque', 'other')),
  reference text not null default '' check (char_length(reference) <= 80),
  paid_on date not null,
  note text not null default '' check (char_length(note) <= 300),
  received_by uuid references auth.users(id) on delete set null,
  received_by_name text not null default '',
  created_at timestamptz not null default now(),
  voided_at timestamptz,
  voided_by uuid references auth.users(id) on delete set null,
  void_reason text not null default '' check (char_length(void_reason) <= 200),
  unique (business_id, receipt_no),
  foreign key (person_id, business_id) references public.people(id, business_id)
);
create index if not exists fee_payments_person_idx on public.fee_payments(person_id);

-- The next bill and receipt number for each school.
create table if not exists public.fee_counters (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  next_bill int not null default 1,
  next_receipt int not null default 1
);

alter table public.fee_items enable row level security;
alter table public.fee_bills enable row level security;
alter table public.fee_bill_lines enable row level security;
alter table public.fee_payments enable row level security;
alter table public.fee_counters enable row level security;

drop policy if exists fee_items_admin on public.fee_items;
drop policy if exists fee_bills_admin on public.fee_bills;
drop policy if exists fee_bill_lines_admin on public.fee_bill_lines;
drop policy if exists fee_payments_admin on public.fee_payments;
create policy fee_items_admin on public.fee_items for all to authenticated
  using (public.is_admin(business_id)) with check (public.is_admin(business_id));
create policy fee_bills_admin on public.fee_bills for select to authenticated using (public.is_admin(business_id));
create policy fee_bill_lines_admin on public.fee_bill_lines for select to authenticated
  using (exists (select 1 from public.fee_bills b where b.id = bill_id and public.is_admin(b.business_id)));
create policy fee_payments_admin on public.fee_payments for select to authenticated using (public.is_admin(business_id));

revoke all on public.fee_items, public.fee_bills, public.fee_bill_lines, public.fee_payments, public.fee_counters
  from public, anon, authenticated;
grant select, insert, update, delete on public.fee_items to authenticated;
-- Bills, lines and payments are read directly by owner/admins and written only through the functions below.
grant select on public.fee_bills, public.fee_bill_lines, public.fee_payments to authenticated;

-- Today in Nepal.
create or replace function public.nepal_today()
returns date language sql stable set search_path = public as $$
  select (now() at time zone 'Asia/Kathmandu')::date;
$$;

-- Bills for several students at once, with the same lines. Students who already have a bill for this period
-- (not cancelled), who have left, or who are not in this school are skipped.
-- p_lines: [{"name": "Tuition", "amount": 3500}, {"name": "Scholarship", "amount": -500}]
create or replace function public.create_fee_bills(p_business_id uuid, p_person_ids uuid[], p_period text, p_due_on date,
                                                   p_lines jsonb, p_note text default '')
returns table (created int, skipped int)
language plpgsql security definer set search_path = public as $$
declare
  v_period text := btrim(coalesce(p_period, ''));
  v_note text := btrim(coalesce(p_note, ''));
  v_lines jsonb := coalesce(p_lines, '[]'::jsonb);
  v_total numeric := 0;
  v_amount numeric;
  v_asked int;
  v_ids uuid[];
  v_count int;
  v_first int;
  l jsonb;
begin
  if not public.is_admin(p_business_id) then
    raise exception 'Only the owner or an admin can make fee bills.' using errcode = '42501';
  end if;
  if char_length(v_period) not between 1 and 40 then
    raise exception 'Give the bills a period, like "Poush 2083".' using errcode = '22023';
  end if;
  if char_length(v_note) > 300 then
    raise exception 'The note can have up to 300 letters.' using errcode = '22023';
  end if;
  if p_due_on is not null and (p_due_on < public.nepal_today() - 60 or p_due_on > public.nepal_today() + 400) then
    raise exception 'The due date must be between 60 days ago and 400 days from now.' using errcode = '22023';
  end if;
  if jsonb_typeof(v_lines) <> 'array' or jsonb_array_length(v_lines) not between 1 and 20 then
    raise exception 'A bill needs 1 to 20 lines.' using errcode = '22023';
  end if;
  for l in select value from jsonb_array_elements(v_lines) loop
    if jsonb_typeof(l -> 'amount') is distinct from 'number' or char_length(btrim(coalesce(l ->> 'name', ''))) not between 1 and 60 then
      raise exception 'Each line needs a name (up to 60 letters) and an amount.' using errcode = '22023';
    end if;
    v_amount := (l ->> 'amount')::numeric;
    if v_amount not between -10000000 and 10000000 or v_amount <> round(v_amount, 2) then
      raise exception 'An amount must be at most Rs. 1,00,00,000, with at most 2 decimals.' using errcode = '22023';
    end if;
    v_total := v_total + v_amount;
  end loop;
  if v_total < 0 then
    raise exception 'The discounts are larger than the fees.' using errcode = '22023';
  end if;

  v_asked := coalesce(cardinality(array(select distinct x from unnest(p_person_ids) x where x is not null)), 0);
  if v_asked > 3000 then
    raise exception 'Make bills for at most 3000 students at a time.' using errcode = '22023';
  end if;
  select array_agg(p.id order by p.class_name, p.section, p.roll_no, p.full_name) into v_ids
  from public.people p
  where p.business_id = p_business_id and p.kind = 'student' and p.active and p.id = any(p_person_ids)
    and not exists (select 1 from public.fee_bills b
                    where b.person_id = p.id and b.cancelled_at is null and lower(b.period) = lower(v_period));
  v_count := coalesce(cardinality(v_ids), 0);
  if v_count = 0 then
    return query select 0, v_asked;
    return;
  end if;

  insert into public.fee_counters (business_id) values (p_business_id) on conflict (business_id) do nothing;
  update public.fee_counters c set next_bill = c.next_bill + v_count where c.business_id = p_business_id
    returning c.next_bill - v_count into v_first;

  with ins as (
    insert into public.fee_bills (business_id, person_id, bill_no, period, due_on, note)
    select p_business_id, x.id, v_first + x.ord::int - 1, v_period, p_due_on, v_note
    from unnest(v_ids) with ordinality as x(id, ord)
    returning id
  )
  insert into public.fee_bill_lines (bill_id, name, amount, position)
  select ins.id, btrim(l2.value ->> 'name'), (l2.value ->> 'amount')::numeric, l2.ord::int
  from ins cross join jsonb_array_elements(v_lines) with ordinality as l2(value, ord);

  return query select v_count, v_asked - v_count;
end; $$;

create or replace function public.cancel_fee_bill(p_bill_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  b public.fee_bills;
begin
  select * into b from public.fee_bills x where x.id = p_bill_id for update;
  if b.id is null or not public.is_admin(b.business_id) then
    raise exception 'Only the owner or an admin can cancel bills.' using errcode = '42501';
  end if;
  if b.cancelled_at is not null then
    raise exception 'This bill is already cancelled.' using errcode = '22023';
  end if;
  update public.fee_bills set cancelled_at = now(), cancelled_by = auth.uid() where id = p_bill_id;
end; $$;

-- Money received for a student. Returns the receipt number.
create or replace function public.record_fee_payment(p_person_id uuid, p_amount numeric, p_method text, p_paid_on date,
                                                     p_reference text default '', p_note text default '')
returns table (payment_id uuid, receipt_no int)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  bid uuid;
  v_no int;
  v_id uuid;
  v_name text;
begin
  select p.business_id into bid from public.people p where p.id = p_person_id and p.kind = 'student';
  if bid is null or not public.is_admin(bid) then
    raise exception 'Only the owner or an admin can record fee payments.' using errcode = '42501';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000 or p_amount <> round(p_amount, 2) then
    raise exception 'Enter an amount above 0, at most Rs. 1,00,00,000.' using errcode = '22023';
  end if;
  if p_method is null or p_method not in ('cash', 'bank', 'esewa', 'khalti', 'fonepay', 'cheque', 'other') then
    raise exception 'Choose how it was paid.' using errcode = '22023';
  end if;
  if p_paid_on is null or p_paid_on > public.nepal_today() or p_paid_on < public.nepal_today() - 400 then
    raise exception 'The payment date must be today or in the last 400 days.' using errcode = '22023';
  end if;
  if char_length(coalesce(p_reference, '')) > 80 or char_length(coalesce(p_note, '')) > 300 then
    raise exception 'The reference can have up to 80 letters and the note up to 300.' using errcode = '22023';
  end if;

  insert into public.fee_counters (business_id) values (bid) on conflict (business_id) do nothing;
  update public.fee_counters c set next_receipt = c.next_receipt + 1 where c.business_id = bid
    returning c.next_receipt - 1 into v_no;
  v_name := coalesce(
    (select p.full_name from public.people p where p.business_id = bid and p.user_id = auth.uid() and p.kind = 'staff' limit 1),
    nullif(btrim((select u.raw_user_meta_data ->> 'full_name' from auth.users u where u.id = auth.uid())), ''),
    '');
  insert into public.fee_payments (business_id, person_id, receipt_no, amount, method, reference, paid_on, note, received_by, received_by_name)
    values (bid, p_person_id, v_no, p_amount, p_method, btrim(coalesce(p_reference, '')), p_paid_on, btrim(coalesce(p_note, '')),
            auth.uid(), v_name)
    returning id into v_id;
  return query select v_id, v_no;
end; $$;

-- A wrong payment is voided, never deleted: it stays on the list, crossed out, with the reason.
create or replace function public.void_fee_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
declare
  y public.fee_payments;
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  select * into y from public.fee_payments x where x.id = p_payment_id for update;
  if y.id is null or not public.is_admin(y.business_id) then
    raise exception 'Only the owner or an admin can void payments.' using errcode = '42501';
  end if;
  if y.voided_at is not null then
    raise exception 'This payment is already voided.' using errcode = '22023';
  end if;
  if char_length(v_reason) not between 3 and 200 then
    raise exception 'Write why this payment is voided (3 to 200 letters).' using errcode = '22023';
  end if;
  update public.fee_payments set voided_at = now(), voided_by = auth.uid(), void_reason = v_reason where id = p_payment_id;
end; $$;

-- Owner/admins: every student with what was billed, paid and is still due. Others get no rows.
create or replace function public.fee_balances(p_business_id uuid)
returns table (person_id uuid, full_name text, class_name text, section text, roll_no text, active boolean,
               billed numeric, paid numeric, balance numeric, last_paid_on date)
language sql security definer set search_path = public stable as $$
  select p.id, p.full_name, p.class_name, p.section, p.roll_no, p.active,
         coalesce(b.billed, 0), coalesce(y.paid, 0), coalesce(b.billed, 0) - coalesce(y.paid, 0), y.last_paid_on
  from public.people p
  left join lateral (
    select sum(l.amount) as billed from public.fee_bills fb join public.fee_bill_lines l on l.bill_id = fb.id
    where fb.person_id = p.id and fb.cancelled_at is null) b on true
  left join lateral (
    select sum(fp.amount) as paid, max(fp.paid_on) as last_paid_on from public.fee_payments fp
    where fp.person_id = p.id and fp.voided_at is null) y on true
  where p.business_id = p_business_id and p.kind = 'student' and public.is_admin(p_business_id)
    and (p.active or b.billed is not null or y.paid is not null)
  order by p.class_name, p.section, p.roll_no, p.full_name
  limit 5000;
$$;

-- One student's bills and payments: for their guardian (connected, current student) and for owner/admins.
create or replace function public.child_fees(p_person_id uuid)
returns jsonb language plpgsql security definer set search_path = public stable as $$
declare
  v_billed numeric;
  v_paid numeric;
begin
  if not (public.is_guardian_of(p_person_id)
          or exists (select 1 from public.people p where p.id = p_person_id and p.kind = 'student' and public.is_admin(p.business_id))) then
    raise exception 'You cannot see this student''s fees.' using errcode = '42501';
  end if;
  select coalesce(sum(l.amount), 0) into v_billed
    from public.fee_bills b join public.fee_bill_lines l on l.bill_id = b.id
    where b.person_id = p_person_id and b.cancelled_at is null;
  select coalesce(sum(y.amount), 0) into v_paid from public.fee_payments y where y.person_id = p_person_id and y.voided_at is null;
  return jsonb_build_object(
    'billed', v_billed,
    'paid', v_paid,
    'balance', v_billed - v_paid,
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', b.id, 'bill_no', b.bill_no, 'period', b.period, 'issued_on', b.issued_on, 'due_on', b.due_on, 'note', b.note,
               'total', (select coalesce(sum(l.amount), 0) from public.fee_bill_lines l where l.bill_id = b.id),
               'lines', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'amount', l.amount) order by l.position), '[]'::jsonb)
                         from public.fee_bill_lines l where l.bill_id = b.id))
             order by b.issued_on desc, b.bill_no desc)
      from (select * from public.fee_bills x where x.person_id = p_person_id and x.cancelled_at is null
            order by x.issued_on desc, x.bill_no desc limit 200) b), '[]'::jsonb),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', y.id, 'receipt_no', y.receipt_no, 'amount', y.amount, 'method', y.method, 'reference', y.reference,
               'paid_on', y.paid_on, 'note', y.note, 'voided', y.voided_at is not null, 'void_reason', y.void_reason,
               'received_by_name', y.received_by_name)
             order by y.paid_on desc, y.receipt_no desc)
      from (select * from public.fee_payments x where x.person_id = p_person_id
            order by x.paid_on desc, x.receipt_no desc limit 300) y), '[]'::jsonb));
end; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_fee_bills(uuid, uuid[], text, date, jsonb, text)', 'cancel_fee_bill(uuid)',
    'record_fee_payment(uuid, numeric, text, date, text, text)', 'void_fee_payment(uuid, text)',
    'fee_balances(uuid)', 'child_fees(uuid)', 'nepal_today()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
