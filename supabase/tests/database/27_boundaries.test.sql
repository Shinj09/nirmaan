-- Boundaries for the whole database at once, read from its own catalogue. A new table or function that forgets
-- its access rules fails here, even when nobody wrote a test for it.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select is_empty($$select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'every table has row level security switched on');
select is_empty($$select c.relname, p from pg_class c, unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm') and has_table_privilege('anon', c.oid, p)$$,
  'a visitor cannot touch any table directly');
select is_empty($$select tablename, policyname from pg_policies where schemaname = 'public'
  and (coalesce(qual, '') in ('true', '(true)') or coalesce(with_check, '') in ('true', '(true)'))$$,
  'no access rule simply lets everybody in');
select is_empty($$select proname from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
  and not coalesce(array_to_string(proconfig, ','), '') like '%search_path=%'$$,
  'every function with raised rights has a fixed search path');
-- Rows of a business must say which business, so the rules can check it. These tables hang on another row or on a person instead.
select is_empty($$select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
  and not exists (select 1 from pg_attribute a where a.attrelid = c.oid and a.attname = 'business_id' and not a.attisdropped)
  and c.relname not in ('businesses', 'profiles', 'chat_reads', 'fee_bill_lines', 'fee_reminders', 'guardian_code_failures',
    'order_visit_salt', 'public_chat_usage', 'reminder_config',
    -- The lists of industries and modules: the same for everybody.
    'industry_registry', 'module_registry', 'module_dependencies', 'industry_modules')$$,
  'every other table names its business');
select is_empty($$select c.relname from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attname = 'business_id' and not a.attisdropped
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p') and not exists (select 1 from pg_constraint k
    where k.conrelid = c.oid and k.contype = 'f' and a.attnum = any (k.conkey))$$,
  'business_id is always a real link, so deleting a business leaves nothing behind');
-- What a visitor without a login may call. Add a name here only after checking what it gives away.
select set_eq($$select distinct p.proname::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
    and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')$$,
  array['admission_form', 'booking_page', 'booking_slots', 'get_preview_site', 'get_public_products', 'get_public_site', 'order_page',
    'payment_options', 'place_order', 'public_business_details', 'request_booking', 'send_payment', 'submit_payment', 'submit_admission', 'submit_enquiry',
    -- Answer "no" without a login, or only sort a business type.
    'claim_ai_generation',
    -- Yes or no for a file name that holds an order secret link.
    'proof_can_upload', 'is_admin', 'is_member', 'is_salon_type', 'is_school_type'],
  'visitors can call exactly the public functions');
select * from finish();
rollback;
