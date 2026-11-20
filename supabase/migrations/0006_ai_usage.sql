-- NIRMAAN step 6: AI usage tracking + daily limit.

create table if not exists public.ai_usage (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null default 'site_generation',
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_business_idx on public.ai_usage(business_id, created_at desc);

alter table public.ai_usage enable row level security;

drop policy if exists "ai_usage_select" on public.ai_usage;
create policy "ai_usage_select" on public.ai_usage for select
  using (public.is_member(business_id));

grant select on public.ai_usage to authenticated;

-- Returns true and records one use if the business is under 15 generations in 24 hours.
create or replace function public.claim_ai_generation(p_business uuid)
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
  perform pg_advisory_xact_lock(hashtext(p_business::text));
  select count(*) into v_count from public.ai_usage
    where business_id = p_business and created_at > now() - interval '24 hours';
  if v_count >= 15 then
    return false;
  end if;
  insert into public.ai_usage (business_id, user_id) values (p_business, auth.uid());
  return true;
end;
$$;

revoke all on function public.claim_ai_generation(uuid) from public;
grant execute on function public.claim_ai_generation(uuid) to authenticated;