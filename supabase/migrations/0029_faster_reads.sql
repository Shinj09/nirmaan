-- Faster reads. Nobody sees more or less than before: the same rules are checked once per request instead of once per row.
-- Measured on a test copy with 1,270 made-up users and a year of history.

-- 1. The "needs you" count and the waiting-for-payment list read every order of a business to find a few.
create index if not exists orders_business_status_idx on public.orders (business_id, status, created_at desc);

-- 2. "Is this person a member?" was asked again for every row of a list.
create or replace function public.my_business_ids()
returns setof uuid language sql stable security definer rows 2 set search_path = public as $$
  select m.business_id from public.memberships m where m.user_id = auth.uid();
$$;
revoke execute on function public.my_business_ids() from public, anon;
grant execute on function public.my_business_ids() to authenticated;

alter policy orders_select on public.orders using (business_id in (select public.my_business_ids()));
alter policy order_items_select on public.order_items using (business_id in (select public.my_business_ids()));
alter policy products_select on public.products using (business_id in (select public.my_business_ids()));
alter policy product_variants_select on public.product_variants using (business_id in (select public.my_business_ids()));
alter policy people_select on public.people using (business_id in (select public.my_business_ids()));
alter policy attendance_select on public.attendance using (business_id in (select public.my_business_ids()));
alter policy assessments_select on public.assessments using (business_id in (select public.my_business_ids()));
alter policy marks_select on public.marks using (business_id in (select public.my_business_ids()));

-- 3. The unread number and the inbox worked out access and unread messages one conversation at a time.
-- chat_access() stays the rule for single conversations and for the table policies. This gives the same answer for all
-- conversations of one school at once (the 23_faster_reads test compares the two). Not callable by users.
create or replace function public.chat_threads_open(p_business_id uuid)
returns table (thread_id uuid, access text, unread int)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_admin boolean := public.is_admin(p_business_id);
  v_me uuid := public.my_person_id(p_business_id);
begin
  if not public.is_member(p_business_id) then
    return;
  end if;
  return query
  with mine as materialized (
    select c.id, c.name, c.section, coalesce(c.class_teacher_id = v_me, false) as leads
    from public.classes c
    where c.business_id = p_business_id
      and (c.class_teacher_id = v_me or exists (select 1 from public.subjects s where s.class_id = c.id and s.teacher_id = v_me))
  ), seen as (
    select t.id,
      case
        when t.kind = 'staff' then 'post'
        when t.kind = 'class' then case when v_admin or t.class_id in (select m.id from mine m) then 'post' else 'none' end
        when t.guardian_id = auth.uid() then case when public.is_guardian_of(t.person_id) then 'post' else 'none' end
        when v_admin or exists (select 1 from public.people p join mine m on m.name = p.class_name and m.section = p.section
                                where p.id = t.person_id and p.business_id = p_business_id and m.leads)
          then case when exists (select 1 from public.guardian_links l join public.people p on p.id = l.person_id
                                 where l.person_id = t.person_id and l.user_id = t.guardian_id and p.active and p.kind = 'student')
                    then 'post' else 'read' end
        else 'none'
      end as how
    from public.chat_threads t
    where t.business_id = p_business_id
  )
  select s.id, s.how,
    (select count(*)::int from public.chat_messages m
     where m.thread_id = s.id and m.sender_id is distinct from auth.uid() and m.deleted_at is null and m.hidden_at is null
       and m.created_at > coalesce((select r.last_read_at from public.chat_reads r where r.thread_id = s.id and r.user_id = auth.uid()),
                                   '-infinity'::timestamptz))
  from seen s
  where s.how <> 'none';
end; $$;
revoke execute on function public.chat_threads_open(uuid) from public, anon, authenticated;

create or replace function public.chat_unread_total(p_business_id uuid)
returns integer language sql stable security definer set search_path = public as $$
  select coalesce(sum(o.unread), 0)::int from public.chat_threads_open(p_business_id) o;
$$;

create or replace function public.chat_inbox(p_business_id uuid)
returns table (thread_id uuid, kind text, title text, subtitle text, class_id uuid, person_id uuid, guardian_id uuid,
               last_message_at timestamptz, unread integer, can_post boolean)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not public.is_member(p_business_id) then
    raise exception 'Only the school team can see these conversations.' using errcode = '42501';
  end if;
  perform public.open_staff_room(p_business_id);
  insert into public.chat_threads (business_id, kind, class_id)
    select c.business_id, 'class', c.id from public.classes c
    where c.business_id = p_business_id
      and c.id not in (select x.class_id from public.chat_threads x where x.business_id = p_business_id and x.kind = 'class')
      and (public.is_admin(p_business_id) or public.teaches_class(c.id))
    on conflict do nothing;
  return query
    select t.id, t.kind,
      case t.kind when 'staff' then 'Staff room'
                  when 'class' then c.name || case when c.section <> '' then ' ' || c.section else '' end
                  else coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 'Guardian') end,
      case t.kind when 'staff' then 'Everyone in the school team'
                  when 'class' then 'Teachers of this class and the office'
                  else coalesce(nullif(l.relation, ''), 'Guardian') || ' of ' || p.full_name
                       || coalesce(' · ' || nullif(btrim(p.class_name || ' ' || p.section), ''), '') end,
      t.class_id, t.person_id, t.guardian_id, t.last_message_at, o.unread, o.access = 'post'
    from public.chat_threads_open(p_business_id) o
    join public.chat_threads t on t.id = o.thread_id
    left join public.classes c on c.id = t.class_id
    left join public.people p on p.id = t.person_id
    left join auth.users u on u.id = t.guardian_id
    left join public.guardian_links l on l.person_id = t.person_id and l.user_id = t.guardian_id
    where t.kind <> 'family' or t.last_message_at is not null
    order by (t.kind = 'staff') desc, t.last_message_at desc nulls last, 3
    limit 500;
end; $$;
