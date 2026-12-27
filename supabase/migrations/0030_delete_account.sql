-- "Delete my account". The delete-account server function checks the password was just entered, removes the files,
-- then calls delete_account_data(). Users can only ask for the summary; they cannot call the other two.

-- What would go, for the person who is logged in.
create or replace function public.account_summary()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'owned', (select coalesce(jsonb_agg(jsonb_build_object(
        'name', b.name,
        'orders', (select count(*) from public.orders o where o.business_id = b.id),
        'open_orders', (select count(*) from public.orders o where o.business_id = b.id and o.status not in ('delivered', 'cancelled', 'awaiting_payment')),
        'coming_bookings', (select count(*) from public.bookings k where k.business_id = b.id and k.status in ('new', 'confirmed') and k.starts_at > now()),
        'students', (select count(*) from public.people p where p.business_id = b.id and p.kind = 'student'),
        'team', (select count(*) from public.memberships m where m.business_id = b.id and m.user_id <> auth.uid())
      ) order by b.created_at), '[]'::jsonb) from public.businesses b where b.owner_id = auth.uid()),
    'teams', (select coalesce(jsonb_agg(b.name order by b.name), '[]'::jsonb) from public.memberships m
              join public.businesses b on b.id = m.business_id where m.user_id = auth.uid() and b.owner_id <> auth.uid()),
    'children', (select count(*) from public.guardian_links l where l.user_id = auth.uid()),
    'messages', (select count(*) from public.chat_messages c where c.sender_id = auth.uid()));
$$;
revoke execute on function public.account_summary() from public, anon;
grant execute on function public.account_summary() to authenticated;

-- The files that go: everything of the businesses this person owns, and the chat photos they sent anywhere.
create or replace function public.account_files(p_user uuid)
returns table (bucket text, name text) language sql stable security definer set search_path = public as $$
  with owned as (select b.id::text as id from public.businesses b where b.owner_id = p_user)
  select o.bucket_id, o.name from storage.objects o
  where (o.bucket_id in ('business-media', 'staff-photos') and split_part(o.name, '/', 1) in (select id from owned))
     or (o.bucket_id = 'chat-photos' and (o.owner_id = p_user::text
         or split_part(o.name, '/', 1) in (select t.id::text from public.chat_threads t join owned on owned.id = t.business_id::text)));
$$;

-- Everything at once or nothing. Other tables follow through their links to the business or the login.
create or replace function public.delete_account_data(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_user is null or not exists (select 1 from auth.users u where u.id = p_user) then
    raise exception 'This account does not exist.' using errcode = 'P0002';
  end if;
  delete from public.businesses where owner_id = p_user;
  -- In other people's businesses: the messages this person wrote. The business's own records stay with the business.
  delete from public.chat_messages where sender_id = p_user;
  delete from auth.users where id = p_user;
end; $$;

revoke execute on function public.account_files(uuid), public.delete_account_data(uuid) from public, anon, authenticated;
grant execute on function public.account_files(uuid), public.delete_account_data(uuid) to service_role;
