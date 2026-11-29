-- NIRMAAN step 7: usage limits for the AI builder and the landing page assistant.

-- 1) Per-business limits. Chat messages and menu reading have separate counters.
create or replace function public.claim_ai_usage(p_business uuid, p_kind text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if auth.uid() is null or not public.is_admin(p_business) then
    return false;
  end if;
  if p_kind not in ('builder_turn', 'menu_import') or p_limit < 1 or p_limit > 200 then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext(p_business::text || p_kind));
  select count(*) into v_count from public.ai_usage
    where business_id = p_business and kind = p_kind and created_at > now() - interval '24 hours';
  if v_count >= p_limit then
    return false;
  end if;
  insert into public.ai_usage (business_id, user_id, kind) values (p_business, auth.uid(), p_kind);
  return true;
end;
$$;

revoke all on function public.claim_ai_usage(uuid, text, integer) from public, anon;
grant execute on function public.claim_ai_usage(uuid, text, integer) to authenticated;

-- 2) Landing page assistant: counts questions per visitor (stored only as a hash) and per day.
create table if not exists public.public_chat_usage (
  id bigint generated always as identity primary key,
  ip_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists public_chat_usage_ip_idx on public.public_chat_usage (ip_hash, created_at desc);
create index if not exists public_chat_usage_time_idx on public.public_chat_usage (created_at desc);

alter table public.public_chat_usage enable row level security;
-- No policies and no grants: nobody can read this table from the browser.
revoke all on public.public_chat_usage from anon, authenticated;

create or replace function public.claim_public_chat(p_ip_hash text, p_ip_limit integer, p_global_limit integer)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip integer;
  v_global integer;
begin
  perform pg_advisory_xact_lock(7001);
  select count(*) into v_global from public.public_chat_usage where created_at > now() - interval '24 hours';
  if v_global >= p_global_limit then
    return 'global';
  end if;
  select count(*) into v_ip from public.public_chat_usage
    where ip_hash = p_ip_hash and created_at > now() - interval '1 hour';
  if v_ip >= p_ip_limit then
    return 'ip';
  end if;
  insert into public.public_chat_usage (ip_hash) values (p_ip_hash);
  delete from public.public_chat_usage where created_at < now() - interval '3 days'; -- tidy up old rows
  return 'ok';
end;
$$;

-- Only the server function (service role) may call this one.
revoke all on function public.claim_public_chat(text, integer, integer) from public, anon, authenticated;
grant execute on function public.claim_public_chat(text, integer, integer) to service_role;