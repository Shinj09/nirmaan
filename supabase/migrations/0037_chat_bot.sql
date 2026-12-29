-- The chat bot on a business's website. It answers from the shop's own items and fills the visitor's cart; the order
-- itself still goes through place_order() and waits for the shop. It is off until the owner switches it on.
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
    "commerce.bot": {"needs":["commerce.orders"],"switchable":true},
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

-- How many messages were sent, so nobody can use up the AI. No words are stored. Rows go after 2 days.
create table if not exists public.bot_usage (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  visitor text not null,
  created_at timestamptz not null default now()
);
create index if not exists bot_usage_business_idx on public.bot_usage (business_id, created_at desc);
create index if not exists bot_usage_time_idx on public.bot_usage (created_at);
alter table public.bot_usage enable row level security;
revoke all on public.bot_usage from anon, authenticated;

-- Counts one message and gives the server function what the bot may know: only what the public website shows anyway.
create or replace function public.bot_context(p_slug text, p_address text, p_visitor_limit int, p_shop_limit int, p_total_limit int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  b public.businesses;
  v_site jsonb;
  v_ip inet;
  v_key text;
begin
  select x.* into b from businesses x where x.slug = p_slug;
  select w.config into v_site from websites w where w.business_id = b.id and w.is_published;
  if v_site is null or not business_has_module(b.id, 'commerce.bot') or not business_has_module(b.id, 'commerce.orders') then
    return jsonb_build_object('verdict', 'off');
  end if;

  begin
    v_ip := nullif(btrim(p_address), '')::inet;
  exception when others then
    v_ip := null;
  end;
  if family(v_ip) = 6 then v_ip := network(set_masklen(v_ip, 64)); end if;
  -- Visitors without a readable address share one count.
  select encode(sha256(convert_to(s.salt::text || coalesce(v_ip::text, ''), 'UTF8')), 'hex') into v_key from order_visit_salt s;

  -- Messages for one shop are counted one after the other, so a burst cannot pass the limits together.
  perform pg_advisory_xact_lock(hashtextextended(b.id::text, 37));
  if (select count(*) from bot_usage u where u.business_id = b.id and u.visitor = v_key and u.created_at > now() - interval '1 hour') >= p_visitor_limit then
    return jsonb_build_object('verdict', 'visitor');
  end if;
  if (select count(*) from bot_usage u where u.business_id = b.id and u.created_at > now() - interval '24 hours') >= p_shop_limit
     or (select count(*) from bot_usage u where u.created_at > now() - interval '24 hours') >= p_total_limit then
    return jsonb_build_object('verdict', 'busy');
  end if;
  insert into bot_usage (business_id, visitor) values (b.id, v_key);
  delete from bot_usage u where u.created_at < now() - interval '2 days';

  return jsonb_build_object(
    'verdict', 'ok',
    'name', b.name,
    'type', b.business_type,
    'contact', jsonb_strip_nulls(jsonb_build_object('address', v_site #> '{contact,address}', 'phone', v_site #> '{contact,phone}', 'whatsapp', v_site #> '{contact,whatsapp}')),
    'hours', (select s from jsonb_array_elements(case when jsonb_typeof(v_site -> 'sections') = 'array' then v_site -> 'sections' else '[]' end) s where s ->> 'type' = 'hours' limit 1),
    'booking', business_has_module(b.id, 'service.bookings'),
    'pay', (select jsonb_build_object('cod', coalesce(max(s.cod_on::int), 1) = 1, 'qr', coalesce(max(s.qr_on::int), 0) = 1) from payment_settings s where s.business_id = b.id),
    'products', get_public_products(p_slug));
end; $$;
revoke execute on function public.bot_context(text, text, int, int, int) from public, anon, authenticated;
grant execute on function public.bot_context(text, text, int, int, int) to service_role;

-- The website asks this anyway, so it also learns here whether to show the bot. One changed line; stops if not found.
do $$
declare
  v_old text := pg_get_functiondef('public.payment_options(text)'::regprocedure);
  v_was text := '''orders'', public.business_has_module(b.id, ''commerce.orders''))';
begin
  if position('commerce.bot' in v_old) = 0 then
    if (length(v_old) - length(replace(v_old, v_was, ''))) / length(v_was) <> 1 then
      raise exception 'Could not find the text to change in payment_options';
    end if;
    execute replace(v_old, v_was, '''orders'', public.business_has_module(b.id, ''commerce.orders''), ''bot'', public.business_has_module(b.id, ''commerce.bot''))');
  end if;
end; $$;
