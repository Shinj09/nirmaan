-- Owners switch parts of NIRMAAN on and off (docs/NIRMAAN_MODULE_ARCHITECTURE.md). Only what an owner changed is stored,
-- so every existing business keeps exactly what it has. Switching off never deletes anything.
alter table public.module_registry add column if not exists switchable boolean not null default false;
alter table public.industry_modules add column if not exists starts_on boolean not null default true;

do $$
declare
  -- The same list as src/platform/registry.js. A test in the app compares the two.
  r jsonb := $registry$
{
  "modules": {
    "core.website": {"needs":[],"switchable":false},
    "core.enquiries": {"needs":[],"switchable":false},
    "core.people": {"needs":[],"switchable":false},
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
    {"id":"salon","site":"store","words":"beauty|salon|parlou?r|barber|makeup| spa | nails? ","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders","service.bookings"],"optional":["commerce.sizes"]},
    {"id":"services","site":"consultancy","words":"consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis","modules":["core.website","core.enquiries","core.people","commerce.items"],"optional":[]},
    {"id":"hotel","site":"food","words":"hotel|resort|homestay|guest ?house|hostel","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders"],"optional":["commerce.sizes"]},
    {"id":"restaurant","site":"food","words":"restaurant| caf|bakery|food|momo|kitchen| bar |catering","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders"],"optional":["commerce.sizes"]},
    {"id":"clothing","site":"store","words":"clothing|fashion|boutique","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders","commerce.sizes"],"optional":[]},
    {"id":"shop","site":"store","words":"shop|store|retail|commerce|cosmetic|pharmacy|mart ","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders","commerce.sizes"],"optional":[]},
    {"id":"other","site":"general","words":"","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders"],"optional":["commerce.sizes"]}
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

create table if not exists public.business_modules (
  business_id uuid not null references public.businesses(id) on delete cascade,
  module_id text not null references public.module_registry(id),
  is_on boolean not null,
  changed_at timestamptz not null default now(),
  primary key (business_id, module_id)
);
alter table public.business_modules enable row level security;
revoke all on public.business_modules from anon, authenticated;
grant select on public.business_modules to authenticated;
drop policy if exists business_modules_select on public.business_modules;
create policy business_modules_select on public.business_modules for select to authenticated
  using (business_id in (select public.my_business_ids()));

-- Whether a business uses a module: its industry must offer it, then the owner's switch counts, then the usual start.
create or replace function public.business_has_module(p_business uuid, p_module text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select coalesce(o.is_on, im.starts_on)
    from public.businesses b
    join public.industry_modules im on im.industry_id = b.industry_id and im.module_id = p_module
    left join public.business_modules o on o.business_id = b.id and o.module_id = p_module
    where b.id = p_business), false);
$$;
revoke execute on function public.business_has_module(uuid, text) from public, anon, authenticated;

alter table public.business_activity drop constraint if exists business_activity_action_check;
alter table public.business_activity add constraint business_activity_action_check check (action in ('member_joined', 'member_role', 'member_removed',
  'payment_settings', 'profile', 'website_published', 'website_unpublished', 'order_deleted', 'fee_payment_voided', 'module'));

create or replace function public.set_module(p_business_id uuid, p_module text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_starts boolean;
  v_waiting int := 0;
begin
  if p_on is null or public.my_role(p_business_id) is distinct from 'owner' then
    raise exception 'Only the owner can switch this.' using errcode = '42501';
  end if;
  -- One switch at a time for a business, so two devices cannot pass the checks below together.
  perform 1 from public.businesses b where b.id = p_business_id for no key update;
  select im.starts_on into v_starts
  from public.businesses b
  join public.industry_modules im on im.industry_id = b.industry_id and im.module_id = p_module
  join public.module_registry m on m.id = im.module_id and m.switchable
  where b.id = p_business_id;
  if v_starts is null then
    raise exception 'This cannot be switched for your kind of business.' using errcode = '22023';
  end if;
  if public.business_has_module(p_business_id, p_module) = p_on then
    return;
  end if;

  if p_on then
    if exists (select 1 from public.module_dependencies d where d.module_id = p_module and not public.business_has_module(p_business_id, d.needs)) then
      raise exception 'Something this needs is switched off. Switch that on first.' using errcode = '22023';
    end if;
  else
    if exists (select 1 from public.module_dependencies d where d.needs = p_module and public.business_has_module(p_business_id, d.module_id)) then
      raise exception 'Something else that is switched on needs this. Switch that off first.' using errcode = '22023';
    end if;
    -- Nobody who is waiting for an answer may be forgotten behind a hidden page.
    if p_module = 'commerce.orders' then
      select count(*) into v_waiting from public.orders o where o.business_id = p_business_id and o.status not in ('delivered', 'cancelled');
      if v_waiting > 0 then
        raise exception 'Open orders: %. Finish or cancel them first.', v_waiting using errcode = '22023';
      end if;
    elsif p_module = 'service.bookings' then
      select count(*) into v_waiting from public.bookings k where k.business_id = p_business_id and k.status in ('new', 'confirmed') and k.ends_at > now();
      if v_waiting > 0 then
        raise exception 'Open bookings: %. Finish or cancel them first.', v_waiting using errcode = '22023';
      end if;
    elsif p_module = 'school.admissions' then
      select count(*) into v_waiting from public.admission_applications a where a.business_id = p_business_id and a.status = 'new';
      if v_waiting > 0 then
        raise exception 'New applications: %. Answer them first.', v_waiting using errcode = '22023';
      end if;
    elsif p_module = 'commerce.sizes' and exists (select 1 from public.product_variants v where v.business_id = p_business_id) then
      raise exception 'Some items still have sizes or colours. Remove those first.' using errcode = '22023';
    end if;
  end if;

  if p_on = v_starts then
    delete from public.business_modules o where o.business_id = p_business_id and o.module_id = p_module;
  else
    insert into public.business_modules (business_id, module_id, is_on) values (p_business_id, p_module, p_on)
      on conflict (business_id, module_id) do update set is_on = excluded.is_on, changed_at = now();
  end if;
  perform public.log_activity(p_business_id, 'module', null, jsonb_build_object('module', p_module, 'on', p_on));
end; $$;
revoke execute on function public.set_module(uuid, text, boolean) from public, anon;
grant execute on function public.set_module(uuid, text, boolean) to authenticated;

-- What visitors can call must refuse when the module is off. Each function gets one changed condition and stays the same
-- otherwise, so the change is made in its current text. If a text is not found, the whole migration stops.
do $$
declare
  c record;
  v_old text;
begin
  for c in select * from (values
    ('booking_page(text)', 'public.is_salon_type(b.business_type)', 'public.business_has_module(b.id, ''service.bookings'')'),
    ('booking_slots(text,uuid,date,uuid)', 'public.is_salon_type(b.business_type)', 'public.business_has_module(b.id, ''service.bookings'')'),
    ('request_booking(text,jsonb)', 'public.is_salon_type(b.business_type)', 'public.business_has_module(b.id, ''service.bookings'')'),
    ('admission_form(text)', 'public.is_school_type(b.business_type)', 'public.business_has_module(b.id, ''school.admissions'')'),
    ('submit_admission(text,jsonb)', 'public.is_school_type(b.business_type)', 'public.business_has_module(b.id, ''school.admissions'')'),
    ('place_order(text,text,text,text,text,jsonb,text)', 'where b.slug = p_slug and w.is_published = true',
     'where b.slug = p_slug and w.is_published = true and public.business_has_module(b.id, ''commerce.orders'')'),
    ('payment_options(text)', '''qr'', coalesce(s.qr_on, false))', '''qr'', coalesce(s.qr_on, false), ''orders'', public.business_has_module(b.id, ''commerce.orders''))')
  ) x(fn, was, becomes) loop
    v_old := pg_get_functiondef(('public.' || c.fn)::regprocedure);
    if position(c.becomes in v_old) = 0 then
      if (length(v_old) - length(replace(v_old, c.was, ''))) / length(c.was) <> 1 then
        raise exception 'Could not find the condition to change in %', c.fn;
      end if;
      execute replace(v_old, c.was, c.becomes);
    end if;
  end loop;
end; $$;
