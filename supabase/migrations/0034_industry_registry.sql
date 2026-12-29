-- The list of industries and modules, and one stored industry for every business (docs/NIRMAAN_INDUSTRY_REGISTRY.md).
-- Before, the type was guessed from words in two places, the app and two functions here, which could disagree.
-- Nothing changes for anyone: every known type keeps exactly the pages it had.
create table if not exists public.module_registry (
  id text primary key check (id ~ '^[a-z]+\.[a-z]+$')
);
create table if not exists public.module_dependencies (
  module_id text not null references public.module_registry(id),
  needs text not null references public.module_registry(id),
  primary key (module_id, needs),
  check (module_id <> needs)
);
create table if not exists public.industry_registry (
  id text primary key check (id ~ '^[a-z_]+$'),
  position smallint not null,
  site text not null check (site in ('food', 'store', 'school', 'consultancy', 'general')),
  words text not null default ''
);
create table if not exists public.industry_modules (
  industry_id text not null references public.industry_registry(id),
  module_id text not null references public.module_registry(id),
  primary key (industry_id, module_id)
);

-- Only functions read these lists. They say nothing about any business.
alter table public.module_registry enable row level security;
alter table public.module_dependencies enable row level security;
alter table public.industry_registry enable row level security;
alter table public.industry_modules enable row level security;
revoke all on public.module_registry, public.module_dependencies, public.industry_registry, public.industry_modules from anon, authenticated;

do $$
declare
  -- The same list as src/platform/registry.js. A test in the app compares the two.
  r jsonb := $registry$
{
  "modules": {
    "core.website": [],
    "core.enquiries": [],
    "core.people": [],
    "commerce.items": [],
    "commerce.orders": ["commerce.items"],
    "commerce.sizes": ["commerce.items"],
    "service.bookings": ["core.people"],
    "school.classes": ["core.people"],
    "school.marks": ["school.classes"],
    "school.notices": ["school.classes"],
    "school.fees": ["school.classes"],
    "school.admissions": ["school.classes"],
    "school.family": ["school.classes"]
  },
  "industries": [
    {"id":"coaching","site":"school","words":"coaching|tuition|institute","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"]},
    {"id":"college","site":"school","words":"college|campus","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"]},
    {"id":"school","site":"school","words":"school|academy|montessori|kindergarten|education(?!.*consult)","modules":["core.website","core.enquiries","core.people","commerce.items","school.classes","school.marks","school.notices","school.fees","school.admissions","school.family"]},
    {"id":"salon","site":"store","words":"beauty|salon|parlou?r|barber|makeup| spa | nails? ","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders","service.bookings"]},
    {"id":"services","site":"consultancy","words":"consult|professional|agency|legal| law |account| tax |audit|real estate|clinic|advis","modules":["core.website","core.enquiries","core.people","commerce.items"]},
    {"id":"hotel","site":"food","words":"hotel|resort|homestay|guest ?house|hostel","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders"]},
    {"id":"restaurant","site":"food","words":"restaurant| caf|bakery|food|momo|kitchen| bar |catering","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders"]},
    {"id":"clothing","site":"store","words":"clothing|fashion|boutique","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders","commerce.sizes"]},
    {"id":"shop","site":"store","words":"shop|store|retail|commerce|cosmetic|pharmacy|mart ","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders","commerce.sizes"]},
    {"id":"other","site":"general","words":"","modules":["core.website","core.enquiries","core.people","commerce.items","commerce.orders"]}
  ]
}
$registry$;
begin
  insert into public.module_registry (id) select jsonb_object_keys(r -> 'modules') on conflict do nothing;
  insert into public.module_dependencies (module_id, needs)
    select m.key, n from jsonb_each(r -> 'modules') m, jsonb_array_elements_text(m.value) n on conflict do nothing;
  insert into public.industry_registry (id, position, site, words)
    select i.value ->> 'id', i.ordinality, i.value ->> 'site', i.value ->> 'words' from jsonb_array_elements(r -> 'industries') with ordinality i
    on conflict (id) do update set position = excluded.position, site = excluded.site, words = excluded.words;
  insert into public.industry_modules (industry_id, module_id)
    select i ->> 'id', m from jsonb_array_elements(r -> 'industries') i, jsonb_array_elements_text(i -> 'modules') m on conflict do nothing;
end; $$;

-- The industry a business type in words belongs to: the first matching line of the list, else "other".
create or replace function public.industry_of(p_type text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((
    select i.id from public.industry_registry i
    where i.words <> '' and ' ' || regexp_replace(lower(coalesce(p_type, '')), '[^a-z]+', ' ', 'g') || ' ' ~ i.words
    order by i.position limit 1), 'other');
$$;
revoke execute on function public.industry_of(text) from public, anon, authenticated;

alter table public.businesses add column if not exists industry_id text not null default 'other' references public.industry_registry(id);
create index if not exists businesses_industry on public.businesses (industry_id);

-- Always set here, whatever the app sends, so nobody can give a business an industry that its type does not have.
create or replace function public.set_industry() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.industry_id := public.industry_of(new.business_type);
  return new;
end; $$;
revoke execute on function public.set_industry() from public, anon, authenticated;
create or replace trigger set_industry before insert or update of business_type, industry_id on public.businesses
  for each row execute function public.set_industry();
update public.businesses set industry_id = public.industry_of(business_type);

-- The two old word checks now ask the same list. Booking and admission functions keep calling them.
create or replace function public.is_school_type(p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.industry_modules m where m.industry_id = public.industry_of(p_type) and m.module_id = 'school.admissions');
$$;
create or replace function public.is_salon_type(p_type text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.industry_modules m where m.industry_id = public.industry_of(p_type) and m.module_id = 'service.bookings');
$$;
