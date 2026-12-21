-- The in-app assistant (the floating button). Anyone in the team may ask it questions, so it has
-- its own daily allowance for members, separate from the website builder (owners and admins only).
-- Changes the assistant suggests are made by the app with the person's own login, so the normal
-- rules (RLS) decide what each role may change; this function only counts messages.
create or replace function public.claim_assistant_turn(p_business uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  if auth.uid() is null or not public.is_member(p_business) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtext(p_business::text || 'assistant_turn'));
  select count(*) into v_count from public.ai_usage
    where business_id = p_business and kind = 'assistant_turn' and created_at > now() - interval '24 hours';
  if v_count >= 100 then
    return false;
  end if;
  insert into public.ai_usage (business_id, user_id, kind) values (p_business, auth.uid(), 'assistant_turn');
  return true;
end; $$;

revoke all on function public.claim_assistant_turn(uuid) from public, anon;
grant execute on function public.claim_assistant_turn(uuid) to authenticated;
