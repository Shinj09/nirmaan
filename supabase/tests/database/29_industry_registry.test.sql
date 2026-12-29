-- One list of industries (0034): the same answers as before, set by the database, and closed to everybody.
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','biz']);
grant select on ids to authenticated;
insert into auth.users (id, email) select id, 'owner@reg.test' from ids where k = 'owner';

select results_eq($$select t, public.industry_of(t) from unnest(array['restaurant','cafe','hotel','travel agency','retail shop','ecommerce',
    'clothing brand','boutique','beauty salon','school','college','coaching / tuition','education consultancy','consultancy',
    'professional services','real estate','portfolio','education','other','',null]) t$$,
  $$values ('restaurant','restaurant'),('cafe','restaurant'),('hotel','hotel'),('travel agency','services'),('retail shop','shop'),('ecommerce','shop'),
    ('clothing brand','clothing'),('boutique','clothing'),('beauty salon','salon'),('school','school'),('college','college'),('coaching / tuition','coaching'),
    ('education consultancy','services'),('consultancy','services'),('professional services','services'),('real estate','services'),
    ('portfolio','other'),('education','school'),('other','other'),('','other'),(null,'other')$$, 'every known type gets its industry');
-- The two word rules as they were before 0034.
select is_empty($$select t from unnest(array['restaurant','cafe','hotel','travel agency','retail shop','ecommerce','clothing brand','boutique','beauty salon',
    'school','college','coaching / tuition','education consultancy','consultancy','professional services','real estate','portfolio','education','other','',null,
    'Spa','Nail studio','Barber','coworking space','Shree Montessori','Makeup artist']) t
  where public.is_salon_type(t) is distinct from (lower(coalesce(t, '')) ~ '(beauty|salon|parlou?r|barber|makeup|\mspa\M|\mnails?\M)')
     or public.is_school_type(t) is distinct from (lower(coalesce(t, '')) ~ '(school|college|academy|campus|coaching|tuition|institute|montessori|kindergarten)'
        or (lower(coalesce(t, '')) ~ 'education' and lower(coalesce(t, '')) !~ 'education.*consult'))$$, 'booking and admission checks answer as before');
select is_empty($$select im.industry_id, d.needs from public.industry_modules im join public.module_dependencies d on d.module_id = im.module_id
  where not exists (select 1 from public.industry_modules x where x.industry_id = im.industry_id and x.module_id = d.needs)$$, 'no industry misses a module that another one needs');
select is_empty($$select id from public.businesses where industry_id <> public.industry_of(business_type)$$, 'every existing business was filled in');

set local role authenticated;
select set_config('request.jwt.claims', json_build_object('sub', (select id from ids where k = 'owner'), 'role', 'authenticated')::text, true) \g /dev/null
insert into public.businesses (id, owner_id, name, slug, business_type, industry_id)
  select (select id from ids where k = 'biz'), id, 'Reg', 'reg-biz', 'beauty salon', 'school' from ids where k = 'owner';
select is((select industry_id from public.businesses where slug = 'reg-biz'), 'salon', 'an industry sent by the app is ignored');
update public.businesses set business_type = 'college' where slug = 'reg-biz';
select is((select industry_id from public.businesses where slug = 'reg-biz'), 'college', 'changing the type changes the industry');
select throws_ok($$update public.businesses set industry_id = 'salon' where slug = 'reg-biz'$$, '42501', null, 'the owner cannot set the industry directly');
select throws_ok('select * from public.industry_registry', '42501', null, 'the industry list is closed');
select throws_ok('select * from public.industry_modules', '42501', null, 'the module lists are closed');
select throws_ok($$insert into public.module_registry values ('evil.module')$$, '42501', null, 'nobody can add a module');
select throws_ok($$select public.industry_of('school')$$, '42501', null, 'the word check is not callable directly');
insert into public.admission_settings (business_id) select id from ids where k = 'biz';
select pass('a college can still set up admissions');
select throws_ok($$insert into public.booking_settings (business_id) select id from ids where k = 'biz'$$, '42501', null, 'a college still cannot set up salon booking');
select * from finish();
rollback;
