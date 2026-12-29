-- Activity log: who changed the team, the payment settings, the website or the business profile, and who deleted an order.
-- Triggers write it, so no page or direct API call can skip it. It never holds customer names, phone numbers,
-- payment QR contents or old and new values: only what kind of thing changed, when, and by whom.
create table if not exists public.business_activity (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  subject_id uuid references auth.users(id) on delete set null,
  action text not null check (action in ('member_joined', 'member_role', 'member_removed', 'payment_settings', 'profile', 'website_published', 'website_unpublished', 'order_deleted', 'fee_payment_voided')),
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object' and pg_column_size(details) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists business_activity_recent on public.business_activity (business_id, id desc);
create index if not exists business_activity_actor on public.business_activity (actor_id);
create index if not exists business_activity_subject on public.business_activity (subject_id);
create index if not exists business_activity_age on public.business_activity (created_at);

-- Nobody reads or writes the table directly, not even the owner: business_activity_list below is the only way in.
alter table public.business_activity enable row level security;
revoke all on public.business_activity from anon, authenticated;

create or replace function public.log_activity(p_business uuid, p_action text, p_subject uuid default null, p_details jsonb default '{}'::jsonb)
returns void language sql security definer set search_path = public as $$
  -- When a whole business or account is being deleted, its rows are already gone here: then nothing is written.
  insert into public.business_activity (business_id, actor_id, subject_id, action, details)
  select b.id, (select u.id from auth.users u where u.id = auth.uid()), (select u.id from auth.users u where u.id = p_subject), p_action, p_details
  from public.businesses b where b.id = p_business;
$$;
revoke execute on function public.log_activity(uuid, text, uuid, jsonb) from public, anon, authenticated;

create or replace function public.note_member() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if new.role <> 'owner' then
      perform public.log_activity(new.business_id, 'member_joined', new.user_id, jsonb_build_object('role', new.role));
    end if;
  elsif tg_op = 'UPDATE' then
    if new.role is distinct from old.role then
      perform public.log_activity(new.business_id, 'member_role', new.user_id, jsonb_build_object('from', old.role, 'to', new.role));
    end if;
  else
    perform public.log_activity(old.business_id, 'member_removed', old.user_id, jsonb_build_object('role', old.role));
  end if;
  return null;
end; $$;

-- Which of the watched fields changed. Names only, never the values.
create or replace function public.changed_fields(p_old jsonb, p_new jsonb, p_watch text[]) returns jsonb
language sql immutable set search_path = public as $$
  select coalesce(jsonb_agg(f order by f), '[]'::jsonb) from unnest(p_watch) f where p_old -> f is distinct from p_new -> f;
$$;
revoke execute on function public.changed_fields(jsonb, jsonb, text[]) from public, anon, authenticated;

create or replace function public.note_payment_settings() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v jsonb;
begin
  if tg_op = 'INSERT' then
    perform public.log_activity(new.business_id, 'payment_settings', null, '{"first": true}');
    return null;
  end if;
  v := public.changed_fields(to_jsonb(old), to_jsonb(new), array['qr_on', 'cod_on', 'qr_text', 'payee_name', 'instructions']);
  if v <> '[]'::jsonb then
    perform public.log_activity(new.business_id, 'payment_settings', null, jsonb_build_object('fields', v));
  end if;
  return null;
end; $$;

create or replace function public.note_profile() returns trigger language plpgsql security definer set search_path = public as $$
declare
  v jsonb := public.changed_fields(to_jsonb(old), to_jsonb(new), array['name', 'business_type', 'phone', 'location', 'description']);
begin
  if v <> '[]'::jsonb then
    perform public.log_activity(new.id, 'profile', null, jsonb_build_object('fields', v));
  end if;
  return null;
end; $$;

create or replace function public.note_website() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.is_published and (not old.is_published or new.published_at is distinct from old.published_at) then
    perform public.log_activity(new.business_id, 'website_published');
  elsif old.is_published and not new.is_published then
    perform public.log_activity(new.business_id, 'website_unpublished');
  end if;
  return null;
end; $$;

create or replace function public.note_order_deleted() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.log_activity(old.business_id, 'order_deleted', null, jsonb_build_object('order_no', old.order_no, 'total', old.total));
  return null;
end; $$;

create or replace function public.note_fee_void() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.log_activity(new.business_id, 'fee_payment_voided', null, jsonb_build_object('receipt_no', new.receipt_no, 'amount', new.amount));
  return null;
end; $$;

revoke execute on function public.note_member(), public.note_payment_settings(), public.note_profile(), public.note_website(),
  public.note_order_deleted(), public.note_fee_void() from public, anon, authenticated;

create or replace trigger note_member after insert or update of role or delete on public.memberships for each row execute function public.note_member();
create or replace trigger note_payment_settings after insert or update on public.payment_settings for each row execute function public.note_payment_settings();
create or replace trigger note_profile after update on public.businesses for each row execute function public.note_profile();
create or replace trigger note_website after update of is_published, published_at on public.websites for each row execute function public.note_website();
create or replace trigger note_order_deleted after delete on public.orders for each row execute function public.note_order_deleted();
create or replace trigger note_fee_void after update of voided_at on public.fee_payments for each row
  when (old.voided_at is null and new.voided_at is not null) execute function public.note_fee_void();

-- The newest entries, for the owner and admins. p_before is the smallest id already shown, to load older ones.
create or replace function public.business_activity_list(p_business_id uuid, p_before bigint default null)
returns table (id bigint, action text, details jsonb, created_at timestamptz, actor text, subject text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin(p_business_id) then
    raise exception 'Only the owner and admins can see the activity log.' using errcode = '42501';
  end if;
  return query
    select a.id, a.action, a.details, a.created_at, nullif(btrim(p.full_name), ''), nullif(btrim(s.full_name), '')
    from public.business_activity a
    left join public.profiles p on p.id = a.actor_id
    left join public.profiles s on s.id = a.subject_id
    where a.business_id = p_business_id and (p_before is null or a.id < p_before)
    order by a.id desc limit 20;
end; $$;
revoke execute on function public.business_activity_list(uuid, bigint) from public, anon;
grant execute on function public.business_activity_list(uuid, bigint) to authenticated;

-- Entries are kept for one year.
select cron.schedule('trim-activity', '20 20 * * *', $$delete from public.business_activity where created_at < now() - interval '1 year'$$);
