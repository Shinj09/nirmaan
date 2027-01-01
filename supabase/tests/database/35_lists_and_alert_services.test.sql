-- The faster lists show the same rows as before, and alerts go only to real alert services.
begin;
select plan(11);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-000000003501', 'owner35@test.invalid'),
  ('00000000-0000-0000-0000-000000003502', 'other35@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('ab350000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000003501', 'Mine', 'mine-35', 'beauty salon'),
  ('ab350000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000003502', 'Theirs', 'theirs-35', 'beauty salon');
insert into public.enquiries (business_id, kind, name, phone, message)
  select b.id, 'enquiry', b.name, '9800000000', 'Hello' from public.businesses b where b.slug in ('mine-35', 'theirs-35');
insert into public.websites (business_id, config)
  select b.id, '{}'::jsonb from public.businesses b
  where b.slug in ('mine-35', 'theirs-35') and not exists (select 1 from public.websites w where w.business_id = b.id);

select is((select count(*)::int from pg_policies where schemaname = 'public' and qual like '%my_business_ids%'
           and policyname in ('enquiries_select', 'bookings_select', 'websites_select')), 3, 'the three lists check membership once');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000003501","role":"authenticated"}', true);
select results_eq($$select name from public.enquiries$$, $$values ('Mine')$$, 'an owner sees only their own enquiries');
select results_eq($$select business_id from public.websites$$, $$values ('ab350000-0000-0000-0000-000000000001'::uuid)$$, 'and only their own website');
select is((select count(*)::int from public.bookings where business_id = 'ab350000-0000-0000-0000-000000000002'), 0, 'and no bookings of another salon');

prepare save_device(text) as insert into public.push_subscriptions (business_id, endpoint, p256dh, auth)
  values ('ab350000-0000-0000-0000-000000000001', $1, repeat('p', 40), repeat('a', 20));
select lives_ok($$execute save_device('https://fcm.googleapis.com/fcm/send/abc')$$, 'Chrome can be saved');
select lives_ok($$execute save_device('https://updates.push.services.mozilla.com/wpush/v2/abc')$$, 'Firefox can be saved');
select lives_ok($$execute save_device('https://web.push.apple.com/abc')$$, 'iPhone can be saved');
select throws_ok($$execute save_device('https://attacker.invalid/collect')$$, '23514', null, 'any other address is refused');
select throws_ok($$execute save_device('https://fcm.googleapis.com.attacker.invalid/x')$$, '23514', null, 'also one that only looks real');
select throws_ok($$execute save_device('https://fcm.googleapis.com@attacker.invalid/x')$$, '23514', null, 'also one hidden behind an @');

set local role anon;
select throws_ok($$select count(*) from public.enquiries$$, '42501', null, 'visitors still cannot read enquiries');

select * from finish();
rollback;
