-- Schools may let the AI read photos of their lists (students, staff, marks, attendance). These photos show children's
-- names, so it is off until the owner switches it on, and the database says for every photo whether it may be read.
do $$
declare
  -- The same list as src/platform/registry.js. A test in the app compares the two.
  r jsonb := $registry$
{
  "modules": {
    "core.website": {"needs":[],"switchable":false},
    "core.enquiries": {"needs":[],"switchable":false},
    "core.people": {"needs":[],"switchable":false},
    "core.customers": {"needs":[],"switchable":false},
    "commerce.items": {"needs":[],"switchable":false},
    "commerce.orders": {"needs":["commerce.items"],"switchable":true},
    "commerce.sizes": {"needs":["commerce.items"],"switchable":true},
    "commerce.bot": {"needs":["commerce.items"],"switchable":true},
    "service.bookings": {"needs":["core.people"],"switchable":true},
    "school.classes": {"needs":["core.people"],"switchable":false},
    "school.marks": {"needs":["school.classes"],"switchable":false},
    "school.notices": {"needs":["school.classes"],"switchable":false},
    "school.fees": {"needs":["school.classes"],"switchable":false},
    "school.admissions": {"needs":["school.classes"],"switchable":true},
    "school.family": {"needs":["school.classes"],"switchable":false},
    "school.photos": {"needs":["school.classes"],"switchable":true}
  },
  "industries": [
    {"id":"coaching","site":"school","words":"coaching|tuition|institute","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":["school.photos"]},
    {"id":"college","site":"school","words":"college|campus","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":["school.photos"]},
    {"id":"school","site":"school","words":"school|academy|montessori|kindergarten|education(?!.*consult)","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"],"optional":["school.photos"]},
    {"id":"salon","site":"store","words":"beauty|salon|parlou?r|barber|makeup| spa | nails? ","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","service.bookings"],"optional":["commerce.sizes","commerce.bot"]},
    {"id":"services","site":"consultancy","words":"consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers"],"optional":[]},
    {"id":"hotel","site":"food","words":"hotel|resort|homestay|guest ?house|hostel","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes","commerce.bot"]},
    {"id":"restaurant","site":"food","words":"restaurant| caf|bakery|food|momo|kitchen| bar |catering","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes","commerce.bot"]},
    {"id":"clothing","site":"store","words":"clothing|fashion|boutique","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.sizes"],"optional":["commerce.bot"]},
    {"id":"shop","site":"store","words":"shop|store|retail|commerce|cosmetic|pharmacy|mart ","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders","commerce.sizes"],"optional":["commerce.bot"]},
    {"id":"other","site":"general","words":"","modules":["core.website","core.enquiries","core.people","commerce.items","core.customers","commerce.orders"],"optional":["commerce.sizes","commerce.bot"]}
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

-- Asked before every photo. Answers "ok" and counts it, or says why not: "role", "off" or "limit".
create or replace function public.claim_list_photo(p_business uuid, p_list text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_role text := public.my_role(p_business);
begin
  -- Teachers enter marks and attendance; the lists of people belong to the owner and admins.
  if v_role is null or p_list is null or p_list not in ('students', 'staff', 'marks', 'attendance')
     or (p_list in ('students', 'staff') and v_role not in ('owner', 'admin')) then
    return 'role';
  end if;
  if not public.business_has_module(p_business, 'school.photos') then return 'off'; end if;
  -- One at a time for a school, so a burst cannot pass the limit together.
  perform pg_advisory_xact_lock(hashtextextended(p_business::text, 43));
  if (select count(*) from public.ai_usage u where u.business_id = p_business and u.kind = 'list_photo' and u.created_at > now() - interval '24 hours') >= 60 then
    return 'limit';
  end if;
  insert into public.ai_usage (business_id, user_id, kind) values (p_business, auth.uid(), 'list_photo');
  return 'ok';
end; $$;
revoke all on function public.claim_list_photo(uuid, text) from public, anon;
grant execute on function public.claim_list_photo(uuid, text) to authenticated;
