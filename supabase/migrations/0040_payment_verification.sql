-- Payment verification for website orders: several ways to pay, proof from the customer, a check by the team, part payments
-- and refunds. It extends 0025 and 0032 and replaces nothing: NIRMAAN still never holds money, and a person decides.
--
-- Two separate questions, two columns:
--   orders.status         : where the order is. Its values are unchanged. awaiting_payment, payment_check and new are "pending".
--   orders.payment_status : where the money is. Only the functions below write it.
-- order_payments is the truth about money. orders.paid_amount and refunded_amount are its sums, so lists need no extra query.
--
-- Who can do what:
--   visitors    : with an order's secret link: see how to pay, send a payment number, amount and screenshot. Never "paid".
--   team        : check payments, unless the owner keeps that to the owner and admins (payment_settings.staff_confirm).
--   owner/admin : also write down refunds.
--   owner only  : decide where the money goes (payment_methods).

-- 1. Ways to pay -----------------------------------------------------------------------------------------------------

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  kind text not null check (kind in ('esewa', 'khalti', 'bank', 'qr', 'manual')),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  payee_name text not null default '' check (char_length(payee_name) <= 80),
  account_no text not null default '' check (char_length(account_no) <= 60),
  bank_name text not null default '' check (char_length(bank_name) <= 80),
  bank_branch text not null default '' check (char_length(bank_branch) <= 80),
  -- The text inside the QR, not a picture (0025).
  qr_text text not null default '' check (char_length(qr_text) <= 800 and qr_text !~ '[[:cntrl:]]'),
  instructions text not null default '' check (char_length(instructions) <= 300),
  is_on boolean not null default true,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payment_methods_usable check (case kind
    when 'manual' then char_length(btrim(instructions)) >= 5
    when 'qr' then char_length(qr_text) >= 8 and char_length(btrim(payee_name)) >= 2
    when 'bank' then char_length(btrim(payee_name)) >= 2 and (char_length(qr_text) >= 8 or (char_length(btrim(account_no)) >= 4 and char_length(btrim(bank_name)) >= 2))
    else char_length(btrim(payee_name)) >= 2 and (char_length(qr_text) >= 8 or char_length(btrim(account_no)) >= 4) end)
);
create index payment_methods_business_idx on public.payment_methods (business_id);
create unique index payment_methods_one_default on public.payment_methods (business_id) where is_default;
alter table public.payment_methods enable row level security;
create policy payment_methods_select on public.payment_methods for select to authenticated using (public.is_member(business_id));
revoke all on public.payment_methods from public, anon, authenticated;
grant select on public.payment_methods to authenticated;

alter table public.payment_settings
  add column whatsapp text not null default '' check (whatsapp ~ '^[0-9+ -]{0,20}$'),
  add column staff_confirm boolean not null default true;
comment on column public.payment_settings.staff_confirm is 'Whether staff may check payments. The owner and admins always can.';
grant insert (whatsapp, staff_confirm), update (whatsapp, staff_confirm) on public.payment_settings to authenticated;
-- The single QR of 0025 becomes the first payment method. Its old columns stay, empty.
alter table public.payment_settings drop constraint payment_settings_qr_ready;

-- An app page from before this migration still saves its QR in payment_settings: it is moved to where it belongs now.
alter table public.business_activity drop constraint business_activity_action_check;
alter table public.business_activity add constraint business_activity_action_check check (action in ('member_joined', 'member_role', 'member_removed',
  'payment_settings', 'payment_method', 'profile', 'website_published', 'website_unpublished', 'order_deleted', 'fee_payment_voided', 'module'));

create function public.keep_payment_ready() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if char_length(new.qr_text) >= 8 and char_length(btrim(new.payee_name)) >= 2 then
    if exists (select 1 from payment_methods m where m.business_id = new.business_id and m.qr_text = new.qr_text) then
      update payment_methods m set payee_name = btrim(new.payee_name), instructions = new.instructions, is_on = true, updated_at = now()
       where m.id = (select x.id from payment_methods x where x.business_id = new.business_id and x.qr_text = new.qr_text order by x.created_at limit 1);
    else
      insert into payment_methods (business_id, kind, name, payee_name, qr_text, instructions, is_default)
      values (new.business_id, 'qr', 'QR payment', btrim(new.payee_name), new.qr_text, new.instructions,
              not exists (select 1 from payment_methods m where m.business_id = new.business_id and m.is_default));
    end if;
    perform public.log_activity(new.business_id, 'payment_method', null, jsonb_build_object('name', 'QR payment', 'did', 'changed'));
    new.qr_text := '';
    new.payee_name := '';
    new.instructions := '';
  end if;
  if new.qr_on and not exists (select 1 from payment_methods m where m.business_id = new.business_id and m.is_on) then
    raise exception 'Add a way to pay first.' using errcode = '23514';
  end if;
  return new;
end; $$;
revoke execute on function public.keep_payment_ready() from public, anon, authenticated;
create trigger keep_payment_ready before insert or update on public.payment_settings for each row execute function public.keep_payment_ready();
update public.payment_settings set updated_at = updated_at where qr_text <> '';

-- Adds a way to pay (p_id null) or changes one. The first one, and the one ticked as default, is shown first.
create function public.save_payment_method(p_business uuid, p_id uuid, p_data jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := p_id;
  v_on boolean := coalesce((p_data ->> 'is_on')::boolean, true);
  v_default boolean := coalesce((p_data ->> 'is_default')::boolean, false);
begin
  if public.my_role(p_business) is distinct from 'owner' then
    raise exception 'Only the owner can change where the money goes.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('payment_methods' || p_business::text, 0));
  if p_id is null and (select count(*) from payment_methods m where m.business_id = p_business) >= 10 then
    raise exception 'You can have up to 10 ways to pay.' using errcode = '22023';
  end if;
  if p_id is not null and not v_on then perform public.keep_one_way_to_pay(p_business, p_id); end if;
  -- Fields that the chosen kind does not show are emptied, so customers never see an account the owner thinks is gone.
  p_data := case p_data ->> 'kind' when 'manual' then p_data - array['payee_name', 'account_no', 'bank_name', 'bank_branch', 'qr_text']
    when 'qr' then p_data - array['account_no', 'bank_name', 'bank_branch'] when 'bank' then p_data else p_data - array['bank_name', 'bank_branch'] end;
  -- A way to pay that is switched off cannot be the first one customers see.
  v_default := v_on and (v_default or not exists (select 1 from payment_methods m where m.business_id = p_business and m.is_default and m.id is distinct from p_id));
  if v_default then update payment_methods m set is_default = false where m.business_id = p_business and m.is_default; end if;
  begin
    if p_id is null then
      insert into payment_methods (business_id, kind, name, payee_name, account_no, bank_name, bank_branch, qr_text, instructions, is_on, is_default)
      values (p_business, p_data ->> 'kind', btrim(p_data ->> 'name'), btrim(coalesce(p_data ->> 'payee_name', '')), btrim(coalesce(p_data ->> 'account_no', '')),
              btrim(coalesce(p_data ->> 'bank_name', '')), btrim(coalesce(p_data ->> 'bank_branch', '')), coalesce(p_data ->> 'qr_text', ''),
              btrim(coalesce(p_data ->> 'instructions', '')), v_on, v_default)
      returning id into v_id;
    else
      update payment_methods m set kind = p_data ->> 'kind', name = btrim(p_data ->> 'name'), payee_name = btrim(coalesce(p_data ->> 'payee_name', '')),
             account_no = btrim(coalesce(p_data ->> 'account_no', '')), bank_name = btrim(coalesce(p_data ->> 'bank_name', '')),
             bank_branch = btrim(coalesce(p_data ->> 'bank_branch', '')), qr_text = coalesce(p_data ->> 'qr_text', ''),
             instructions = btrim(coalesce(p_data ->> 'instructions', '')), is_on = v_on, is_default = v_default, updated_at = now()
       where m.id = p_id and m.business_id = p_business;
      if not found then raise exception 'This way to pay no longer exists.' using errcode = '22023'; end if;
    end if;
  exception when check_violation or not_null_violation then
    raise exception 'Please fill in the name and the account details or QR.' using errcode = '22023';
  end;
  perform public.log_activity(p_business, 'payment_method', null, jsonb_build_object('name', btrim(p_data ->> 'name'), 'did', case when p_id is null then 'added' else 'changed' end));
  return v_id;
end; $$;

create function public.keep_one_way_to_pay(p_business uuid, p_without uuid) returns void
language plpgsql stable security definer set search_path = public as $$
begin
  if exists (select 1 from payment_settings s where s.business_id = p_business and s.qr_on)
     and not exists (select 1 from payment_methods m where m.business_id = p_business and m.is_on and m.id <> p_without) then
    raise exception 'This is your only way to pay. Switch off paying first, or add another way.' using errcode = '22023';
  end if;
end; $$;

create function public.delete_payment_method(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m payment_methods;
begin
  select * into m from payment_methods x where x.id = p_id;
  if m.id is null or public.my_role(m.business_id) is distinct from 'owner' then
    raise exception 'Only the owner can change where the money goes.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('payment_methods' || m.business_id::text, 0));
  perform public.keep_one_way_to_pay(m.business_id, m.id);
  delete from payment_methods x where x.id = m.id;
  if m.is_default then
    update payment_methods x set is_default = true
     where x.id = (select y.id from payment_methods y where y.business_id = m.business_id and y.is_on order by y.created_at limit 1);
  end if;
  perform public.log_activity(m.business_id, 'payment_method', null, jsonb_build_object('name', m.name, 'did', 'removed'));
end; $$;

-- 2. Payments of an order --------------------------------------------------------------------------------------------

alter table public.orders
  add column payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'payment_submitted', 'verification_pending', 'partially_paid', 'paid', 'payment_rejected', 'refunded')),
  add column paid_amount numeric(12,2) not null default 0,
  add column refunded_amount numeric(12,2) not null default 0,
  add column refund_off numeric(12,2) not null default 0;
comment on column public.orders.paid_amount is 'Everything the team saw arrive, before refunds. 0 for orders marked paid before 0040.';
comment on column public.orders.refund_off is 'The part of the refunds that made the order cheaper. The customer does not have to pay it again.';

-- What a customer says about a payment. A claim, never money.
create table public.payment_submissions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  method_id uuid references public.payment_methods(id) on delete set null,
  method_name text not null default '',
  claimed_amount numeric(12,2) not null check (claimed_amount > 0),
  ref text check (ref ~ '^[A-Z0-9-]{4,40}$'),
  note text not null default '' check (char_length(note) <= 200),
  proof_path text,
  status text not null default 'sent' check (status in ('sent', 'checking', 'accepted', 'rejected', 'replaced')),
  verified_amount numeric(12,2),
  reason text not null default '' check (char_length(reason) <= 200),
  decided_by uuid references auth.users(id) on delete set null,
  decided_by_name text not null default '',
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  check (ref is not null or proof_path is not null)
);
create index payment_submissions_list_idx on public.payment_submissions (business_id, status, created_at desc);
create index payment_submissions_order_idx on public.payment_submissions (order_id, created_at desc);
create index payment_submissions_method_idx on public.payment_submissions (method_id);
create index payment_submissions_decided_by_idx on public.payment_submissions (decided_by);
-- One transaction pays once, and an order has one open claim at a time.
create unique index payment_submissions_ref_idx on public.payment_submissions (business_id, ref) where ref is not null and status in ('sent', 'checking', 'accepted');
create unique index payment_submissions_proof_idx on public.payment_submissions (proof_path) where status in ('sent', 'checking', 'accepted');
create unique index payment_submissions_open_idx on public.payment_submissions (order_id) where status in ('sent', 'checking');

-- Money that the team saw. A refund is a negative row. Rows are never changed.
create table public.order_payments (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  submission_id uuid unique references public.payment_submissions(id) on delete cascade,
  amount numeric(12,2) not null check (amount <> 0),
  method text not null check (method in ('cash', 'bank')),
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid references auth.users(id) on delete set null,
  created_by_name text not null default '',
  received_at timestamptz not null default clock_timestamp()
);
create index order_payments_order_idx on public.order_payments (order_id, received_at);
create index order_payments_business_idx on public.order_payments (business_id, received_at desc);
create index order_payments_created_by_idx on public.order_payments (created_by);

-- Who did what and when. Only added to.
create table public.payment_events (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete cascade,
  submission_id uuid references public.payment_submissions(id) on delete cascade,
  kind text not null check (kind in ('submitted', 'checking', 'accepted', 'rejected', 'received', 'refunded', 'confirmed')),
  amount numeric(12,2),
  note text not null default '',
  actor_id uuid references auth.users(id) on delete set null,
  actor_name text not null default '', -- empty: the customer
  created_at timestamptz not null default now()
);
create index payment_events_order_idx on public.payment_events (order_id, id);
create index payment_events_business_idx on public.payment_events (business_id);
create index payment_events_submission_idx on public.payment_events (submission_id);
create index payment_events_actor_idx on public.payment_events (actor_id);

create function public.can_check_payments(p_business uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin(p_business) or (public.is_member(p_business)
    and coalesce((select s.staff_confirm from payment_settings s where s.business_id = p_business), true));
$$;
-- The same answer as a list, so a page of rows asks once instead of once per row.
create function public.my_payment_business_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select m.business_id from memberships m left join payment_settings s on s.business_id = m.business_id
  where m.user_id = auth.uid() and (m.role in ('owner', 'admin') or coalesce(s.staff_confirm, true));
$$;

do $$
declare t text;
begin
  foreach t in array array['payment_submissions', 'order_payments', 'payment_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (business_id in (select public.my_payment_business_ids()))', t || '_select', t);
  end loop;
end $$;

-- Orders from before this migration.
insert into public.payment_submissions (business_id, order_id, method_name, claimed_amount, ref, created_at)
select o.business_id, o.id, 'QR payment', o.total, o.payment_ref, coalesce(o.payment_sent_at, o.updated_at)
from public.orders o where o.status = 'payment_check' and o.payment_ref is not null and o.total > 0;
insert into public.payment_events (business_id, order_id, submission_id, kind, amount, created_at)
select s.business_id, s.order_id, s.id, 'submitted', s.claimed_amount, s.created_at from public.payment_submissions s;
update public.orders set payment_status = case when paid_at is not null then 'paid' when status = 'payment_check' then 'payment_submitted' else 'payment_rejected' end
where paid_at is not null or status = 'payment_check' or payment_problem;

-- 3. The rules -------------------------------------------------------------------------------------------------------

-- What is still to pay.
create function public.order_due(o public.orders) returns numeric
language sql immutable set search_path = public as $$
  select case when o.paid_at is not null and o.paid_amount = 0 then 0 else greatest(0, o.total - o.refund_off - (o.paid_amount - o.refunded_amount)) end;
$$;

-- A waiting order without money stays open for 48 hours. A rejected payment starts them again, so the customer can answer.
create function public.pay_until(o public.orders) returns timestamptz
language sql stable security definer set search_path = public as $$
  select greatest(o.created_at, (select max(s.decided_at) from payment_submissions s where s.order_id = o.id and s.status = 'rejected')) + interval '48 hours';
$$;

-- Whether a customer may send a payment for this order now.
create function public.order_takes_payment(o public.orders) returns boolean
language sql stable security definer set search_path = public as $$
  select o.payment_method in ('qr', 'whatsapp') and o.status <> 'cancelled' and public.order_due(o) > 0
    -- Before the first payment only a waiting order; after a part payment also one that is being prepared.
    and (o.paid_amount > 0 or (o.status in ('awaiting_payment', 'payment_check') and (o.status = 'payment_check' or public.pay_until(o) > now())))
    and (o.payment_method = 'qr' or exists (select 1 from payment_settings s where s.business_id = o.business_id and s.qr_on));
$$;

-- Works out the money columns of one order from its payments and claims. The caller holds the order's row.
create function public.refresh_order_payment(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders;
  v_in numeric;
  v_out numeric;
  v_last text;
  v_paid boolean;
  v_newer boolean; -- money came in after the last claim was rejected
begin
  select * into o from orders x where x.id = p_order;
  select coalesce(sum(p.amount) filter (where p.amount > 0), 0), coalesce(-sum(p.amount) filter (where p.amount < 0), 0) into v_in, v_out
    from order_payments p where p.order_id = p_order;
  select s.status, exists (select 1 from order_payments p where p.order_id = p_order and p.amount > 0 and p.received_at > s.decided_at) into v_last, v_newer
    from payment_submissions s where s.order_id = p_order and s.status <> 'replaced' order by s.created_at desc, s.id limit 1;
  v_paid := v_in > 0 and v_in - v_out + o.refund_off >= o.total;
  update orders x set
    paid_amount = v_in, refunded_amount = v_out,
    paid_at = case when v_in = 0 then o.paid_at when v_paid then coalesce(o.paid_at, now()) end,
    payment_status = case
      when v_paid and v_out >= v_in then 'refunded'
      when v_paid then 'paid'
      when v_in = 0 and o.paid_at is not null then 'paid'
      when v_last = 'sent' then 'payment_submitted'
      when v_last = 'checking' then 'verification_pending'
      when v_last = 'rejected' and not v_newer then 'payment_rejected'
      when v_in > 0 and v_out >= v_in then 'refunded' -- a deposit was given back: the whole order is to pay again
      when v_in > 0 then 'partially_paid'
      else 'unpaid' end,
    updated_at = now()
  where x.id = p_order;
end; $$;

create function public.note_payment(o public.orders, p_submission uuid, p_kind text, p_amount numeric, p_note text default '') returns void
language sql security definer set search_path = public as $$
  insert into payment_events (business_id, order_id, submission_id, kind, amount, note, actor_id, actor_name)
  values (o.business_id, o.id, p_submission, p_kind, p_amount, left(coalesce(p_note, ''), 200),
          case when p_kind <> 'submitted' then auth.uid() end,
          case when p_kind <> 'submitted' then coalesce(nullif(public.member_name(o.business_id), ''), 'Team member') else '' end);
$$;

-- An order marked paid before 0040 gets its payment row before anything about its money changes, on the day it was paid.
create function public.note_earlier_payment(o public.orders) returns public.orders
language plpgsql security definer set search_path = public as $$
begin
  if o.paid_at is not null and o.paid_amount = 0 and o.total > 0 then
    insert into order_payments (business_id, order_id, amount, method, note, created_by, received_at)
    values (o.business_id, o.id, o.total, case when o.payment_method = 'qr' then 'bank' else 'cash' end, 'Marked paid earlier', o.paid_by, o.paid_at);
    o.paid_amount := o.total;
  end if;
  return o;
end; $$;

-- Cancelling such an order does not make its money disappear from the books: only a refund does.
create function public.keep_earlier_payment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.note_earlier_payment(new);
  perform public.refresh_order_payment(new.id);
  return null;
end; $$;
revoke execute on function public.keep_earlier_payment() from public, anon, authenticated;
create trigger keep_earlier_payment after update of status on public.orders for each row
  when (new.status = 'cancelled' and old.status <> 'cancelled' and new.paid_at is not null and new.paid_amount = 0 and new.total > 0)
  execute function public.keep_earlier_payment();

-- Money was seen: writes it down once and moves the order on. The caller has checked the person, the amount and holds the order's row.
create function public.take_payment(o public.orders, p_id uuid, p_submission uuid, p_amount numeric, p_method text, p_confirm boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_paid boolean;
begin
  insert into order_payments (id, business_id, order_id, submission_id, amount, method, created_by, created_by_name)
  values (coalesce(p_id, gen_random_uuid()), o.business_id, o.id, p_submission, p_amount, p_method, auth.uid(), public.member_name(o.business_id));
  perform public.note_payment(o, p_submission, case when p_submission is null then 'received' else 'accepted' end, p_amount);
  update orders x set paid_by = auth.uid(), payment_problem = false where x.id = o.id;
  perform public.refresh_order_payment(o.id);
  if o.status in ('awaiting_payment', 'payment_check', 'new') then
    select x.payment_status = 'paid' into v_paid from orders x where x.id = o.id;
    update orders x set status = case when p_confirm then 'confirmed' when v_paid then 'new' else 'awaiting_payment' end where x.id = o.id;
  end if;
end; $$;

-- Whoever confirms a sale, with its payment or later on the Orders page, is in the history.
create function public.note_order_confirmed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.note_payment(new, null, 'confirmed', new.total);
  return null;
end; $$;
revoke execute on function public.note_order_confirmed() from public, anon, authenticated;
create trigger note_order_confirmed after update of status on public.orders for each row
  when (new.status = 'confirmed' and old.status is distinct from 'confirmed') execute function public.note_order_confirmed();

-- The customer says "I have paid" (0025, now with an amount, a way to pay, a note and a screenshot). It asks the store to look.
create function public.submit_payment(p_token uuid, p_ref text, p_amount numeric default null, p_method uuid default null, p_note text default '', p_proof text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o orders;
  s payment_submissions;
  v_ref text := nullif(upper(regexp_replace(coalesce(p_ref, ''), '\s', '', 'g')), '');
  v_note text := left(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]+', ' ', 'g')), 200);
  v_amount numeric;
  v_name text;
  v_id uuid;
begin
  select * into o from orders x where x.track_token = p_token for update;
  if o.id is null then raise exception 'This order was not found.' using errcode = '22023'; end if;
  if o.status = 'awaiting_payment' and o.paid_amount = 0 and public.pay_until(o) < now() then
    raise exception 'This order is too old. Please contact the store.' using errcode = '22023';
  end if;
  if not public.order_takes_payment(o) then raise exception 'This order no longer needs a payment.' using errcode = '22023'; end if;
  if v_ref is not null and v_ref !~ '^[A-Z0-9-]{4,40}$' or (v_ref is null and p_proof is null) then
    raise exception 'Please enter the transaction number from your payment app.' using errcode = '22023';
  end if;
  v_amount := coalesce(p_amount, public.order_due(o));
  if v_amount <= 0 or v_amount > 9999999 or v_amount <> round(v_amount, 2) then raise exception 'Please enter the amount you paid.' using errcode = '22023'; end if;
  if p_proof is not null and (public.proof_token(p_proof) is distinct from p_token
     or not exists (select 1 from storage.objects f where f.bucket_id = 'payment-proofs' and f.name = p_proof)) then
    raise exception 'The picture did not arrive. Please choose it again.' using errcode = '22023';
  end if;
  if exists (select 1 from payment_submissions x where x.proof_path = p_proof and x.status = 'accepted') then
    raise exception 'The store already used this picture. Please add the one of your new payment.' using errcode = '22023';
  end if;
  select * into s from payment_submissions x where x.order_id = o.id and x.status in ('sent', 'checking');
  -- A second tap, or a retry after a lost answer.
  if s.id is not null and s.ref is not distinct from v_ref and s.claimed_amount = v_amount and s.proof_path is not distinct from p_proof then
    return jsonb_build_object('ok', true);
  end if;
  if o.payment_tries >= 5 then raise exception 'Too many tries. Please contact the store.' using errcode = '54000'; end if;
  select m.name into v_name from payment_methods m where m.id = p_method and m.business_id = o.business_id;
  begin
    update payment_submissions x set status = 'replaced', decided_at = now() where x.id = s.id;
    insert into payment_submissions (business_id, order_id, method_id, method_name, claimed_amount, ref, note, proof_path, created_at)
    values (o.business_id, o.id, case when v_name is not null then p_method else s.method_id end, coalesce(v_name, s.method_name, ''), v_amount, v_ref, v_note, p_proof, clock_timestamp()) returning id into v_id;
    update orders x set payment_ref = v_ref, payment_tries = o.payment_tries + 1, payment_sent_at = now(), payment_problem = false,
           notified_at = null, status = case when o.status = 'awaiting_payment' then 'payment_check' else o.status end
     where x.id = o.id;
  exception when unique_violation then
    raise exception 'This transaction number was already used for another order. Please check it, or contact the store.' using errcode = '22023';
  end;
  perform public.note_payment(o, v_id, 'submitted', v_amount);
  perform public.refresh_order_payment(o.id);
  return jsonb_build_object('ok', true);
end; $$;

-- The way a page from before this migration sends it.
create or replace function public.send_payment(p_token uuid, p_ref text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(btrim(p_ref), '') = '' then raise exception 'Please enter the transaction number from your payment app.' using errcode = '22023'; end if;
  return public.submit_payment(p_token, p_ref);
end; $$;

-- Locks the order of a claim (always the order first, so two people never wait for each other) and checks the person.
create function public.lock_claim(p_submission uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  o orders;
begin
  select x.* into o from orders x where x.id = (select s.order_id from payment_submissions s where s.id = p_submission) for update;
  if o.id is null or not public.can_check_payments(o.business_id) then
    raise exception 'You are not allowed to check payments of this store.' using errcode = '42501';
  end if;
  return o;
end; $$;

-- Someone opened the claim: the customer sees that the store is looking.
create function public.start_payment_check(p_submission uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders := public.lock_claim(p_submission);
begin
  update payment_submissions x set status = 'checking' where x.id = p_submission and x.status = 'sent';
  if found then
    perform public.note_payment(o, p_submission, 'checking', null);
    perform public.refresh_order_payment(o.id);
  end if;
end; $$;

-- "The money is in my account": p_amount is what arrived. p_confirm also confirms the sale.
create function public.verify_payment(p_submission uuid, p_amount numeric, p_confirm boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o orders := public.lock_claim(p_submission);
  s payment_submissions;
begin
  select * into s from payment_submissions x where x.id = p_submission;
  -- Tapped twice, or on two phones: the first one counted.
  if s.status = 'accepted' then return jsonb_build_object('already', true, 'amount', s.verified_amount); end if;
  if s.status not in ('sent', 'checking') then raise exception 'This payment was already answered, or the customer sent a new one.' using errcode = '22023'; end if;
  if o.status = 'cancelled' then
    raise exception 'This order is cancelled. Reject the payment and tell the customer why. If the money arrived, give it back.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then raise exception 'Enter the amount that arrived.' using errcode = '22023'; end if;
  if p_amount > public.order_due(o) then
    raise exception 'Only Rs. % is still to pay. Enter at most that, and give the rest back to the customer.', trim_scale(public.order_due(o)) using errcode = '22023';
  end if;
  update payment_submissions x set status = 'accepted', verified_amount = p_amount, decided_by = auth.uid(),
         decided_by_name = public.member_name(o.business_id), decided_at = now() where x.id = s.id;
  update orders x set payment_tries = 0 where x.id = o.id;
  perform public.take_payment(o, null, s.id, p_amount, 'bank', coalesce(p_confirm, true));
  return jsonb_build_object('already', false, 'amount', p_amount);
end; $$;

create function public.reject_payment(p_submission uuid, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders := public.lock_claim(p_submission);
  s payment_submissions;
  v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]+', ' ', 'g'));
begin
  select * into s from payment_submissions x where x.id = p_submission;
  if s.status = 'rejected' then return; end if;
  if s.status not in ('sent', 'checking') then raise exception 'This payment was already answered, or the customer sent a new one.' using errcode = '22023'; end if;
  if char_length(v_reason) not between 3 and 200 then raise exception 'Choose or write a reason. The customer sees it.' using errcode = '22023'; end if;
  update payment_submissions x set status = 'rejected', reason = v_reason, decided_by = auth.uid(),
         decided_by_name = public.member_name(o.business_id), decided_at = clock_timestamp() where x.id = s.id;
  -- The number is freed, so the right order can still use it. The claim keeps it.
  update orders x set payment_ref = null, payment_problem = true, status = case when o.status = 'payment_check' then 'awaiting_payment' else o.status end where x.id = o.id;
  perform public.note_payment(o, s.id, 'rejected', s.claimed_amount, v_reason);
  perform public.refresh_order_payment(o.id);
end; $$;

-- Money without a claim: agreed on WhatsApp, cash at the door, or the rest of a part payment.
create function public.receive_payment(p_order uuid, p_id uuid, p_amount numeric, p_method text, p_confirm boolean default true) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders;
begin
  select * into o from orders x where x.id = p_order for update;
  if o.id is null or not public.can_check_payments(o.business_id) then
    raise exception 'You are not allowed to check payments of this store.' using errcode = '42501';
  end if;
  if exists (select 1 from order_payments p where p.id = p_id and p.order_id = o.id) then return; end if;
  if p_id is null or p_method is null or p_method not in ('cash', 'bank') then raise exception 'Choose how it was paid.' using errcode = '22023'; end if;
  if o.status = 'cancelled' then raise exception 'This order is cancelled.' using errcode = '22023'; end if;
  if exists (select 1 from payment_submissions s where s.order_id = o.id and s.status in ('sent', 'checking')) then
    raise exception 'The customer sent a payment for this order. Check that one first.' using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) or p_amount > public.order_due(o) then
    raise exception 'Enter an amount up to what is still to pay (Rs. %).', trim_scale(public.order_due(o)) using errcode = '22023';
  end if;
  perform public.take_payment(o, p_id, null, p_amount, p_method, coalesce(p_confirm, true));
end; $$;

-- Writes down money given back. NIRMAAN does not send it.
create function public.refund_payment(p_order uuid, p_id uuid, p_amount numeric, p_method text, p_reason text) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders;
  v_reason text := btrim(regexp_replace(coalesce(p_reason, ''), '[[:cntrl:]]+', ' ', 'g'));
  v_due numeric;
begin
  select * into o from orders x where x.id = p_order for update;
  v_due := public.order_due(o);
  if o.id is null or not public.is_admin(o.business_id) then
    raise exception 'Only the owner and admins can write down refunds.' using errcode = '42501';
  end if;
  if exists (select 1 from order_payments p where p.id = p_id and p.order_id = o.id) then return; end if;
  if p_id is null or p_method is null or p_method not in ('cash', 'bank') then raise exception 'Choose how you gave it back.' using errcode = '22023'; end if;
  if char_length(v_reason) not between 3 and 200 then raise exception 'Write why (3 to 200 letters).' using errcode = '22023'; end if;
  if exists (select 1 from payment_submissions s where s.order_id = o.id and s.status in ('sent', 'checking')) then
    raise exception 'The customer sent a payment for this order. Check that one first.' using errcode = '22023';
  end if;
  o := public.note_earlier_payment(o);
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) or p_amount > o.paid_amount - o.refunded_amount then
    raise exception 'Enter an amount up to what the customer paid (Rs. %).', trim_scale(o.paid_amount - o.refunded_amount) using errcode = '22023';
  end if;
  insert into order_payments (id, business_id, order_id, amount, method, note, created_by, created_by_name)
  values (p_id, o.business_id, o.id, -p_amount, p_method, v_reason, auth.uid(), public.member_name(o.business_id));
  -- Money given back on a settled order made it cheaper. Given back while something was still to pay, it is to pay again.
  if v_due = 0 then
    update orders x set refund_off = greatest(0, o.total - (o.paid_amount - o.refunded_amount - p_amount)) where x.id = o.id;
  end if;
  perform public.note_payment(o, null, 'refunded', p_amount, v_reason);
  perform public.refresh_order_payment(o.id);
end; $$;

-- Confirms a waiting order whose money question is settled for now: a part arrived, or there is nothing to pay.
create function public.confirm_order(p_order uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders;
begin
  select * into o from orders x where x.id = p_order for update;
  if o.id is null or not public.can_check_payments(o.business_id) then
    raise exception 'You are not allowed to check payments of this store.' using errcode = '42501';
  end if;
  if o.status = 'confirmed' then return; end if;
  if o.status <> 'awaiting_payment' or (public.order_due(o) > 0 and o.paid_amount - o.refunded_amount <= 0) or o.payment_status = 'refunded' then
    raise exception 'Check the payment first.' using errcode = '22023';
  end if;
  update orders x set status = 'confirmed', updated_at = now(), paid_by = coalesce(x.paid_by, auth.uid()),
         paid_at = case when public.order_due(o) = 0 then coalesce(x.paid_at, now()) else x.paid_at end where x.id = o.id;
  perform public.refresh_order_payment(o.id);
end; $$;

-- The simple yes or no of 0025, for WhatsApp orders and for pages from before this migration.
create or replace function public.check_payment(p_order uuid, p_received boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  o orders;
  v_claim uuid;
begin
  select * into o from orders x where x.id = p_order for update;
  if o.id is null or not public.can_check_payments(o.business_id) then
    raise exception 'You are not allowed to check payments of this store.' using errcode = '42501';
  end if;
  if p_received is null or o.status not in ('awaiting_payment', 'payment_check') then
    raise exception 'This order is not waiting for a payment.' using errcode = '22023';
  end if;
  select s.id into v_claim from payment_submissions s where s.order_id = o.id and s.status in ('sent', 'checking');
  -- A page from before 0040 does not show the amount, so it may only confirm the whole one.
  if p_received and exists (select 1 from payment_submissions s where s.id = v_claim and s.claimed_amount < public.order_due(o)) then
    raise exception 'The customer sent only a part of the money. Reload the page to check it.' using errcode = '22023';
  end if;
  if p_received and v_claim is not null then
    perform public.verify_payment(v_claim, public.order_due(o), true);
  elsif p_received and public.order_due(o) = 0 then
    perform public.confirm_order(p_order);
  elsif p_received then
    perform public.take_payment(o, null, null, public.order_due(o), case when o.payment_method = 'qr' then 'bank' else 'cash' end, true);
  elsif v_claim is not null then
    perform public.reject_payment(v_claim, 'Payment not received.');
  end if;
end; $$;

-- As in 0032, and money that was given back does not bring an order back to life. Coming back without being fully paid is a
-- decision about money, so it needs someone who may check payments.
create or replace function public.guard_unpaid_orders() returns trigger
language plpgsql set search_path to 'public' as $$
begin
  if current_user in ('authenticated', 'anon') and new.status is distinct from old.status
     and ((old.status in ('awaiting_payment', 'payment_check') and new.status <> 'cancelled')
          or new.status in ('awaiting_payment', 'payment_check')
          or (old.status = 'cancelled' and (old.payment_status = 'refunded' or (old.payment_method in ('qr', 'whatsapp') and old.paid_at is null
              and (old.paid_amount = 0 or old.business_id not in (select public.my_payment_business_ids())))))) then
    raise exception 'Check the payment first.' using errcode = '22023';
  end if;
  return new;
end; $$;

-- As in 0032, but an order with money in it never closes by itself.
create or replace function public.release_unpaid_orders() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare
  n int;
begin
  update orders o set status = 'cancelled', updated_at = now()
   where o.status = 'awaiting_payment' and o.paid_amount = 0
     and ((o.created_at < now() - interval '48 hours' and public.pay_until(o) < now())
          or (o.updated_at < now() - interval '2 hours'
              and exists (select 1 from order_items i where i.order_id = o.id and i.variant_id is not null)));
  get diagnostics n = row_count;
  delete from order_visits where created_at < now() - interval '2 days';
  return n;
end; $$;

-- 4. The customer's page and alerts ----------------------------------------------------------------------------------

create or replace function public.order_page(p_token uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'store', b.name, 'slug', b.slug, 'phone', coalesce(b.phone, ''),
    'order_no', o.order_no, 'status', o.status, 'payment', o.payment_method, 'paid', o.paid_at is not null,
    'payment_status', o.payment_status, 'paid_amount', o.paid_amount, 'refunded_amount', o.refunded_amount, 'due', public.order_due(o),
    'total', o.total, 'placed_at', o.created_at, 'problem', o.payment_problem, 'ref', o.payment_ref,
    -- The number is already public: on the store's website, or written by the owner for this page.
    'whatsapp', coalesce(nullif(s.whatsapp, ''),
      (select nullif(w.config #>> '{contact,whatsapp}', '') from public.websites w where w.business_id = b.id and w.is_published), b.phone, ''),
    'claim', (select jsonb_build_object('amount', c.claimed_amount, 'ref', c.ref, 'method', c.method_name, 'picture', c.proof_path is not null, 'at', c.created_at, 'status', c.status,
                'reason', case when c.status = 'rejected' then c.reason else '' end)
              from public.payment_submissions c where c.order_id = o.id and c.status <> 'replaced' order by c.created_at desc, c.id limit 1),
    'tries_left', greatest(0, 5 - o.payment_tries),
    'expired', o.status = 'awaiting_payment' and o.paid_amount = 0 and public.pay_until(o) < now(),
    -- Counted pieces are kept for an unpaid order for 2 hours (release_unpaid_orders).
    'hold_until', case when o.status = 'awaiting_payment' and o.paid_amount = 0 and exists (select 1 from public.order_items h where h.order_id = o.id and h.variant_id is not null)
                       then o.updated_at + interval '2 hours' end,
    'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'quantity', i.quantity, 'total', i.line_total) order by i.name), '[]'::jsonb)
              from public.order_items i where i.order_id = o.id),
    'pay', case when o.status <> 'payment_check' and s.qr_on and public.order_takes_payment(o) then (
      select case when count(*) > 0 then jsonb_build_object(
        'methods', jsonb_agg(jsonb_build_object('id', m.id, 'kind', m.kind, 'name', m.name, 'payee', m.payee_name, 'account', m.account_no, 'bank', m.bank_name,
          'branch', m.bank_branch, 'qr', m.qr_text, 'instructions', m.instructions) order by m.is_default desc, m.created_at),
        -- For a page from before 0040, which knows one QR.
        'qr', coalesce((array_agg(m.qr_text order by m.is_default desc, m.created_at) filter (where m.qr_text <> ''))[1], ''),
        'payee', coalesce((array_agg(m.payee_name order by m.qr_text <> '' desc, m.is_default desc, m.created_at))[1], ''),
        'instructions', coalesce((array_agg(m.instructions order by m.qr_text <> '' desc, m.is_default desc, m.created_at))[1], '')) end
      from public.payment_methods m where m.business_id = o.business_id and m.is_on) end)
  from public.orders o
  join public.businesses b on b.id = o.business_id
  left join public.payment_settings s on s.business_id = o.business_id
  where o.track_token = p_token;
$$;

-- An order is announced when it needs someone: agreed on WhatsApp, or a payment was sent (each new claim once).
-- An unpaid "pay first" order is not announced: that is how fake orders stay quiet.
create or replace function public.claim_order_alert(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  o public.orders;
begin
  update public.orders x set notified_at = now()
  where x.track_token = p_token and x.notified_at is null
    and ((x.created_at > now() - interval '10 minutes' and (x.status = 'new' or (x.status = 'awaiting_payment' and x.payment_method = 'whatsapp')))
         or (x.payment_status = 'payment_submitted' and x.payment_sent_at > now() - interval '10 minutes'))
  returning * into o;
  if o.id is null then return null; end if;
  return jsonb_build_object(
    'order_no', o.order_no, 'name', o.customer_name, 'total', o.total, 'check_payment', o.payment_status = 'payment_submitted',
    'devices', coalesce((
      select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
      from public.push_subscriptions s
      join public.memberships m on m.business_id = s.business_id and m.user_id = s.user_id
      where s.business_id = o.business_id), '[]'::jsonb));
end; $$;

-- 5. Screenshots: a private bucket, files named <the order's secret link>/<random>.<jpg|webp> ------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 614400, array['image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create function public.proof_token(p_name text) returns uuid
language sql immutable set search_path = public as $$
  select case when p_name ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.(jpg|webp)$' then split_part(p_name, '/', 1)::uuid end;
$$;

-- Only for an order that takes a payment now: two pictures, and one more after each claim, 20 in all. A business takes 300 a day,
-- and the first picture of an order still up to 1000, so somebody who fills the first limit does not lock out other customers.
create function public.proof_can_upload(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select mine.n < least(20, 2 + (select count(*) from payment_submissions s where s.order_id = o.id)) and (
      select count(*) from orders x join storage.objects f on f.bucket_id = 'payment-proofs'
        and f.name collate "C" >= x.track_token::text || '/' and f.name collate "C" < x.track_token::text || '0'
      where x.business_id = o.business_id and x.created_at > now() - interval '1 day') < case when mine.n = 0 then 1000 else 300 end
    -- "0" comes right after "/", so this reads only the order's own folder from the index.
    from orders o, lateral (select count(*) n from storage.objects f where f.bucket_id = 'payment-proofs'
      and f.name collate "C" >= o.track_token::text || '/' and f.name collate "C" < o.track_token::text || '0') mine
    where o.track_token = public.proof_token(p_name) and o.payment_tries < 5 and public.order_takes_payment(o)), false);
$$;

create function public.proof_can_view(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from orders o where o.track_token = public.proof_token(p_name) and public.can_check_payments(o.business_id));
$$;

-- Only the plain upload. A signed upload link asks this rule when it is made, not when it is used, so it would get around the limits.
create policy payment_proofs_insert on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'payment-proofs' and storage.allow_only_operation('storage.object.upload') and public.proof_can_upload(name));
create policy payment_proofs_select on storage.objects for select to authenticated using (bucket_id = 'payment-proofs' and public.proof_can_view(name));
-- No rule for changing or deleting: evidence stays. It goes with the business (account_files below).

-- 6. What already existed, with the smallest change ----------------------------------------------------------------------

-- edit_order (0028): items stay fixed once money or a claim is in, and a new total works out again what is still to pay.
CREATE OR REPLACE FUNCTION public.edit_order(p_order uuid, p_name text, p_phone text, p_address text, p_note text, p_items jsonb DEFAULT NULL::jsonb)
 RETURNS numeric
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

  if (o.payment_method = 'qr' and (o.status <> 'awaiting_payment' or o.paid_amount > 0)) or o.status = 'payment_check'
     or exists (select 1 from payment_submissions s where s.order_id = o.id and s.status in ('sent', 'checking')) then
    raise exception 'The customer has already paid or sent a payment for this amount, so the items cannot change.' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'An order needs 1 to 30 items. To remove everything, cancel or delete the order.' using errcode = '22023';
  end if;

  -- What was paid is written down with the old total, so a higher one is not taken for paid. Nothing was paid for a total of 0.
  o := public.note_earlier_payment(o);
  if o.paid_at is not null and o.total = 0 then update orders set paid_at = null where id = o.id; end if;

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
  -- What a refund took off does not lower a smaller total a second time.
  update orders x set total = v_total,
         refund_off = case when v_total < o.total then least(x.refund_off, greatest(0, v_total - (x.paid_amount - x.refunded_amount))) else x.refund_off end
   where x.id = o.id;
  perform public.refresh_order_payment(o.id);
  return v_total;
end; $function$;

-- delete_order (0028): an order with a payment history stays.
CREATE OR REPLACE FUNCTION public.delete_order(p_order uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if exists (select 1 from payment_submissions s where s.order_id = o.id) or exists (select 1 from order_payments p where p.order_id = o.id)
     or exists (select 1 from storage.objects f where f.bucket_id = 'payment-proofs' and split_part(f.name, '/', 1) = o.track_token::text) then
    raise exception 'This order has a payment history, so it stays as a record. You can cancel it.' using errcode = '22023';
  end if;
  if o.status = 'delivered' then
    raise exception 'This order was delivered. Cancel it first if that was a mistake.' using errcode = '22023';
  end if;
  -- Cancelling puts counted pieces back (return_stock, 0027). The order lines go with the order.
  update orders set status = 'cancelled' where id = o.id and status <> 'cancelled';
  delete from orders where id = o.id;
end; $function$;

-- account_files (0030): the screenshots go with the business.
CREATE OR REPLACE FUNCTION public.account_files(p_user uuid)
 RETURNS TABLE(bucket text, name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  with owned as (select b.id::text as id from public.businesses b where b.owner_id = p_user)
  select o.bucket_id, o.name from storage.objects o
  where (o.bucket_id in ('business-media', 'staff-photos') and split_part(o.name, '/', 1) in (select id from owned))
     or (o.bucket_id = 'payment-proofs' and split_part(o.name, '/', 1) in (select x.track_token::text from public.orders x join owned on owned.id = x.business_id::text))
     or (o.bucket_id = 'chat-photos' and (o.owner_id = p_user::text
         or split_part(o.name, '/', 1) in (select t.id::text from public.chat_threads t join owned on owned.id = t.business_id::text)));
$function$;

-- customer_contacts (0036): what a customer spent is what arrived, when the payments are known.
CREATE OR REPLACE FUNCTION public.customer_contacts(p_business uuid, p_key text DEFAULT NULL::text)
 RETURNS TABLE(phone_key text, kind text, id uuid, at timestamp with time zone, name text, phone text, email text, label text, status text, amount numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select x.* from (
    select public.phone_key(o.customer_phone) k, 'order', o.id, o.created_at, o.customer_name, o.customer_phone, '', '#' || o.order_no, o.status,
           case when o.paid_amount > 0 then o.paid_amount - o.refunded_amount else o.total end
    from public.orders o where o.business_id = p_business and o.status not in ('awaiting_payment', 'payment_check', 'cancelled')
    union all
    select public.phone_key(b.phone), 'booking', b.id, b.starts_at, b.customer_name, b.phone, '', b.service_name, b.status,
           case when b.status = 'done' then coalesce(b.price, 0) else 0 end
    from public.bookings b where b.business_id = p_business and b.status not in ('declined', 'cancelled')
    union all
    select public.phone_key(e.phone), 'enquiry', e.id, e.created_at, e.name, e.phone, e.email, e.subject, e.status, 0
    from public.enquiries e where e.business_id = p_business
  ) x where x.k is not null and (p_key is null or x.k = p_key);
$function$;

-- note_payment_settings (0033): the new settings are in the activity log too.
CREATE OR REPLACE FUNCTION public.note_payment_settings()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.business_id, 'payment_settings', null, '{"first": true}');
    return null;
  end if;
  v := public.changed_fields(to_jsonb(old), to_jsonb(new), array['qr_on', 'cod_on', 'qr_text', 'payee_name', 'instructions', 'whatsapp', 'staff_confirm']);
  if v <> '[]'::jsonb then
    perform public.log_activity(new.business_id, 'payment_settings', null, jsonb_build_object('fields', v));
  end if;
  return null;
end; $function$;

-- 7. The books (0039). An order counts by its payments when it has them, otherwise as before. Never both.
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
  select 'sale', s.id, case when (s.created_at at time zone 'Asia/Kathmandu')::date = s.sold_on then s.created_at end, s.sold_on, s.method, s.total,
         coalesce((select sum(i.line_total) from sale_items i where i.sale_id = s.id and i.kind = 'service'), 0), 'Walk-in sale no. ' || s.sale_no, null
  from sales s where s.business_id = p_business and s.voided_at is null;
$function$;

alter table public.book_entries drop constraint book_entries_source_check;
alter table public.book_entries add constraint book_entries_source_check check (source in ('order', 'payment', 'booking', 'fee', 'sale', 'manual', 'reversal'));

-- books_sync (0039): knows payments, and writes a refund the other way round.
CREATE OR REPLACE FUNCTION public.books_sync(p_business uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    where e.business_id = p_business and e.source in ('order', 'payment', 'booking', 'fee', 'sale')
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
        (case r.method when 'credit' then 'receivable' else r.method end, greatest(r.amount, 0), greatest(-r.amount, 0)),
        (case when r.source = 'fee' then 'fees' else 'sales' end, greatest(r.services - r.amount, 0), greatest(r.amount - r.services, 0)),
        ('services', 0, r.services)) l(k, d, c) where l.d + l.c > 0));
    v_n := v_n + 1;
  end loop;
  return v_n;
end; $function$;

-- business_analytics (0039): the same numbers, with part payments and refunds.
CREATE OR REPLACE FUNCTION public.business_analytics(p_business uuid, p_from date, p_to date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_days int := p_to - p_from + 1;
begin
  perform public.check_books(p_business);
  if v_days is null or v_days not between 1 and 800 then raise exception 'Choose a period of up to two years.' using errcode = '22023'; end if;
  return (
    with money as materialized (
      -- Payments of one order are one sale: they share a key. "paid" is false for a refund and for a cancelled order: money, but not a sale.
      select m.source_id, case m.source when 'payment' then 'order' else m.source end source, m.source raw, m.at, m.day, m.method, m.amount, m.phone_key,
             coalesce(p.order_id, m.source_id) sale, m.amount > 0 and o.status is distinct from 'cancelled' paid
      from public.money_in(p_business) m left join order_payments p on m.source = 'payment' and p.id = m.source_id left join orders o on o.id = p.order_id),
    now_in as (select * from money m where m.day between p_from and p_to),
    lines as (
      select i.product_id, i.name, i.quantity, i.line_total, 'product' kind from now_in n join order_items i on n.raw = 'order' and i.order_id = n.source_id
      -- A part payment pays the same part of every item; the pieces are counted with the first one.
      union all select i.product_id, i.name, case when o.status <> 'cancelled' and p.id = (select f.id from order_payments f where f.order_id = p.order_id order by f.received_at, f.id limit 1) then i.quantity else 0 end,
        i.line_total * p.amount / nullif(o.total, 0), 'product' from now_in n join order_payments p on n.raw = 'payment' and p.id = n.source_id join orders o on o.id = p.order_id join order_items i on i.order_id = o.id
      union all select i.product_id, i.name, i.quantity, i.line_total, i.kind from now_in n join sale_items i on n.source = 'sale' and i.sale_id = n.source_id
      union all select null, b.service_name, 1, b.price, 'service' from now_in n join bookings b on n.source = 'booking' and b.id = n.source_id
    ), best as (
      -- One item under one name, also after it was renamed and in every size.
      select coalesce(max(p.name), max(l.name)) name, min(l.kind) kind, sum(l.quantity) quantity, round(sum(l.line_total), 2) amount
      from lines l left join products p on p.id = l.product_id
      group by coalesce(l.product_id::text, l.kind || lower(btrim(l.name))) having sum(l.quantity) <> 0 or round(sum(l.line_total), 2) <> 0
    ), first_seen as (select m.phone_key, min(m.day) as day from money m where m.paid and m.phone_key is not null group by 1)
    select jsonb_build_object(
      'total', (select coalesce(sum(n.amount), 0) from now_in n), 'count', (select count(distinct n.sale) from now_in n where n.paid),
      'before_total', (select coalesce(sum(m.amount), 0) from money m where m.day between p_from - v_days and p_from - 1),
      'before_count', (select count(distinct m.sale) from money m where m.paid and m.day between p_from - v_days and p_from - 1),
      'days', coalesce((select jsonb_agg(jsonb_build_object('day', x.day, 'amount', x.a, 'count', x.c) order by x.day) from (select n.day, sum(n.amount) a, count(distinct n.sale) filter (where n.paid) c from now_in n group by 1) x), '[]'),
      'sources', coalesce((select jsonb_agg(jsonb_build_object('id', x.source, 'amount', x.a, 'count', x.c) order by x.a desc) from (select n.source, sum(n.amount) a, count(distinct n.sale) filter (where n.paid) c from now_in n group by 1) x), '[]'),
      'methods', coalesce((select jsonb_agg(jsonb_build_object('id', x.method, 'amount', x.a, 'count', x.c) order by x.a desc) from (select n.method, sum(n.amount) a, count(distinct n.sale) filter (where n.paid) c from now_in n group by 1) x), '[]'),
      'weekdays', coalesce((select jsonb_agg(jsonb_build_object('id', x.d, 'amount', x.a, 'count', x.c) order by x.d) from (select extract(dow from n.day)::int d, sum(n.amount) a, count(distinct n.sale) filter (where n.paid) c from now_in n group by 1) x), '[]'),
      'hours', coalesce((select jsonb_agg(jsonb_build_object('id', x.h, 'amount', x.a, 'count', x.c) order by x.h) from (select extract(hour from n.at at time zone 'Asia/Kathmandu')::int h, sum(n.amount) a, count(distinct n.sale) filter (where n.paid) c from now_in n where n.at is not null group by 1) x), '[]'),
      'items', coalesce((select jsonb_agg(to_jsonb(x) order by x.amount desc, x.name) from (select b.* from best b order by b.amount desc, b.name limit 100) x), '[]'),
      'unsold', coalesce((select jsonb_agg(x.name order by x.name) from (select p.name from products p where p.business_id = p_business and p.is_available
        and not exists (select 1 from lines l where l.product_id = p.id) order by p.name limit 30) x), '[]'),
      'billed', coalesce((select jsonb_agg(to_jsonb(x) order by x.amount desc) from (select l.name, count(*) quantity, sum(l.amount) amount from fee_bills f join fee_bill_lines l on l.bill_id = f.id
        where f.business_id = p_business and f.cancelled_at is null and f.issued_on between p_from and p_to group by 1 order by 3 desc limit 50) x), '[]'),
      'customers', (select count(distinct n.phone_key) from now_in n where n.paid), 'returning', (select count(distinct n.phone_key) from now_in n join first_seen f using (phone_key) where n.paid and f.day < p_from),
      'cancelled_orders', (select count(*) from orders o where o.business_id = p_business and o.status = 'cancelled' and (o.created_at at time zone 'Asia/Kathmandu')::date between p_from and p_to),
      'no_shows', (select count(*) from bookings b where b.business_id = p_business and b.status = 'no_show' and (b.starts_at at time zone 'Asia/Kathmandu')::date between p_from and p_to),
      'enquiries', (select count(*) from enquiries e where e.business_id = p_business and (e.created_at at time zone 'Asia/Kathmandu')::date between p_from and p_to)));
end; $function$;

-- 8. Who may call what -----------------------------------------------------------------------------------------------

do $$
declare f text;
begin
  foreach f in array array['keep_one_way_to_pay(uuid, uuid)', 'order_due(public.orders)', 'order_takes_payment(public.orders)', 'refresh_order_payment(uuid)',
    'note_payment(public.orders, uuid, text, numeric, text)', 'take_payment(public.orders, uuid, uuid, numeric, text, boolean)', 'lock_claim(uuid)',
    'proof_token(text)', 'pay_until(public.orders)', 'note_earlier_payment(public.orders)', 'can_check_payments(uuid)', 'my_payment_business_ids()', 'proof_can_upload(text)', 'proof_can_view(text)',
    'save_payment_method(uuid, uuid, jsonb)', 'delete_payment_method(uuid)', 'submit_payment(uuid, text, numeric, uuid, text, text)', 'start_payment_check(uuid)',
    'verify_payment(uuid, numeric, boolean)', 'reject_payment(uuid, text)', 'receive_payment(uuid, uuid, numeric, text, boolean)', 'refund_payment(uuid, uuid, numeric, text, text)', 'confirm_order(uuid)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['save_payment_method(uuid, uuid, jsonb)', 'delete_payment_method(uuid)', 'start_payment_check(uuid)', 'verify_payment(uuid, numeric, boolean)',
    'reject_payment(uuid, text)', 'receive_payment(uuid, uuid, numeric, text, boolean)', 'refund_payment(uuid, uuid, numeric, text, text)', 'confirm_order(uuid)',
    'my_payment_business_ids()', 'proof_can_view(text)'] loop
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  foreach f in array array['submit_payment(uuid, text, numeric, uuid, text, text)', 'proof_can_upload(text)'] loop
    execute 'grant execute on function public.' || f || ' to anon, authenticated';
  end loop;
end $$;
