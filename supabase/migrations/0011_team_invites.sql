-- Team: owners and admins invite people by a link or code; roles decide what each person can do.
--   owner: everything, the only one who can make or remove admins.
--   admin: edits the website, products and settings; invites and removes staff.
--   staff: sees and handles orders and enquiries; cannot change the website or settings.
-- Invites are single-use, expire after 7 days and can be cancelled. Nobody writes the tables
-- directly: every change goes through the functions below, which check the caller's role.

create table if not exists public.business_invites (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{10}$'),
  role text not null check (role in ('admin', 'staff')),
  label text not null default '' check (char_length(label) <= 80),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists business_invites_business_idx on public.business_invites(business_id);

alter table public.business_invites enable row level security;
revoke all on public.business_invites from anon, authenticated;
grant select on public.business_invites to authenticated;
drop policy if exists "business_invites_select" on public.business_invites;
create policy "business_invites_select" on public.business_invites for select
  using (public.is_admin(business_id));

-- The caller's role in a business, or null.
create or replace function public.my_role(bid uuid)
returns text language sql security definer set search_path = public stable as $$
  select m.role from public.memberships m where m.business_id = bid and m.user_id = auth.uid();
$$;
revoke execute on function public.my_role(uuid) from public, anon;
grant execute on function public.my_role(uuid) to authenticated;

-- 10 letters and digits without look-alikes (no I, O, 0, 1): easy to read out over the phone.
create or replace function public.new_invite_code()
returns text language plpgsql volatile set search_path = public, extensions as $$
declare
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := extensions.gen_random_bytes(10);
  out text := '';
begin
  for i in 0..9 loop
    out := out || substr(alphabet, (get_byte(bytes, i) % 32) + 1, 1);
  end loop;
  return out;
end; $$;
revoke execute on function public.new_invite_code() from public, anon, authenticated;

create or replace function public.create_invite(p_business_id uuid, p_role text, p_label text default '')
returns table (id uuid, code text, expires_at timestamptz)
language plpgsql security definer set search_path = public as $$
declare
  caller text := public.my_role(p_business_id);
  c text;
begin
  if caller is null or caller not in ('owner', 'admin') then
    raise exception 'Only the owner or an admin can invite people.' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'staff') then
    raise exception 'Choose admin or staff.' using errcode = '22023';
  end if;
  if p_role = 'admin' and caller <> 'owner' then
    raise exception 'Only the owner can invite admins.' using errcode = '42501';
  end if;
  if (select count(*) from public.business_invites i
      where i.business_id = p_business_id and i.used_at is null and i.revoked_at is null and i.expires_at > now()) >= 20 then
    raise exception 'You already have 20 open invites. Cancel some first.' using errcode = '54000';
  end if;
  loop
    c := public.new_invite_code();
    exit when not exists (select 1 from public.business_invites i where i.code = c);
  end loop;
  return query
    insert into public.business_invites as bi (business_id, code, role, label, created_by)
    values (p_business_id, c, p_role, left(btrim(coalesce(p_label, '')), 80), auth.uid())
    returning bi.id, bi.code, bi.expires_at;
end; $$;

create or replace function public.revoke_invite(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare bid uuid;
begin
  select i.business_id into bid from public.business_invites i where i.id = p_id;
  if bid is null or not public.is_admin(bid) then
    raise exception 'Invite not found.' using errcode = '42501';
  end if;
  update public.business_invites set revoked_at = now() where id = p_id and used_at is null and revoked_at is null;
end; $$;

-- What a signed-in person sees before joining: only the business name and the role offered.
create or replace function public.peek_invite(p_code text)
returns table (business_name text, role text, status text)
language plpgsql security definer set search_path = public stable as $$
declare inv public.business_invites;
begin
  select * into inv from public.business_invites i where i.code = upper(btrim(p_code));
  if inv.id is null then
    return query select null::text, null::text, 'not_found'::text;
    return;
  end if;
  return query
    select b.name, inv.role,
      case
        when exists (select 1 from public.memberships m where m.business_id = inv.business_id and m.user_id = auth.uid()) then 'member'
        when inv.revoked_at is not null or inv.used_at is not null then 'used'
        when inv.expires_at <= now() then 'expired'
        else 'open'
      end
    from public.businesses b where b.id = inv.business_id;
end; $$;

create or replace function public.accept_invite(p_code text)
returns uuid language plpgsql security definer set search_path = public as $$
declare inv public.business_invites;
begin
  if auth.uid() is null then
    raise exception 'Please log in first.' using errcode = '42501';
  end if;
  select * into inv from public.business_invites i where i.code = upper(btrim(p_code)) for update;
  if inv.id is null then
    raise exception 'This invite code does not exist.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.memberships m where m.business_id = inv.business_id and m.user_id = auth.uid()) then
    return inv.business_id;
  end if;
  if inv.revoked_at is not null or inv.used_at is not null then
    raise exception 'This invite was already used or cancelled. Ask for a new one.' using errcode = '22023';
  end if;
  if inv.expires_at <= now() then
    raise exception 'This invite has expired. Ask for a new one.' using errcode = '22023';
  end if;
  insert into public.memberships (business_id, user_id, role) values (inv.business_id, auth.uid(), inv.role);
  update public.business_invites set used_by = auth.uid(), used_at = now() where id = inv.id;
  return inv.business_id;
end; $$;

-- The team, for anyone in the business. Emails are shown only to the owner and admins.
create or replace function public.list_team(p_business_id uuid)
returns table (user_id uuid, full_name text, email text, role text, joined_at timestamptz, is_me boolean)
language plpgsql security definer set search_path = public stable as $$
begin
  if not public.is_member(p_business_id) then
    raise exception 'Not your business.' using errcode = '42501';
  end if;
  return query
    select m.user_id, coalesce(p.full_name, ''),
      case when public.is_admin(p_business_id) or m.user_id = auth.uid() then u.email::text else '' end,
      m.role, m.created_at, m.user_id = auth.uid()
    from public.memberships m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = m.user_id
    where m.business_id = p_business_id
    order by case m.role when 'owner' then 0 when 'admin' then 1 else 2 end, m.created_at;
end; $$;

-- Only the owner changes roles, and the owner's own role never changes here.
create or replace function public.set_member_role(p_business_id uuid, p_user_id uuid, p_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role(p_business_id) is distinct from 'owner' then
    raise exception 'Only the owner can change roles.' using errcode = '42501';
  end if;
  if p_role not in ('admin', 'staff') then
    raise exception 'Choose admin or staff.' using errcode = '22023';
  end if;
  update public.memberships set role = p_role
  where business_id = p_business_id and user_id = p_user_id and role <> 'owner';
  if not found then
    raise exception 'Team member not found.' using errcode = 'P0002';
  end if;
end; $$;

-- The owner removes anyone but themself; an admin removes staff; anyone but the owner can leave.
create or replace function public.remove_member(p_business_id uuid, p_user_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  caller text := public.my_role(p_business_id);
  target text;
begin
  select m.role into target from public.memberships m where m.business_id = p_business_id and m.user_id = p_user_id;
  if caller is null or target is null then
    raise exception 'Team member not found.' using errcode = 'P0002';
  end if;
  if target = 'owner' then
    raise exception 'The owner cannot be removed.' using errcode = '42501';
  end if;
  if not (p_user_id = auth.uid() or caller = 'owner' or (caller = 'admin' and target = 'staff')) then
    raise exception 'You cannot remove this person.' using errcode = '42501';
  end if;
  delete from public.memberships where business_id = p_business_id and user_id = p_user_id;
  -- Their phone alerts for this business stop too.
  delete from public.push_subscriptions where business_id = p_business_id and user_id = p_user_id;
end; $$;

do $$
declare f text;
begin
  foreach f in array array[
    'create_invite(uuid, text, text)', 'revoke_invite(uuid)', 'peek_invite(text)', 'accept_invite(text)',
    'list_team(uuid)', 'set_member_role(uuid, uuid, text)', 'remove_member(uuid, uuid)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
