-- Enquiry alerts: devices are private to each member; only the server (service role) can
-- claim an alert, once per enquiry, and only while it is fresh.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('e0000000-0000-0000-0000-0000000000e1', 'alert-owner@test.invalid'),
  ('f0000000-0000-0000-0000-0000000000f1', 'alert-other@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('e0000000-0000-0000-0000-00000000000e', 'e0000000-0000-0000-0000-0000000000e1', 'Alert School', 'alert-school', 'school'),
  ('f0000000-0000-0000-0000-00000000000f', 'f0000000-0000-0000-0000-0000000000f1', 'Other Shop', 'alert-other', 'shop');
insert into public.websites (business_id, config, is_published) values
  ('e0000000-0000-0000-0000-00000000000e', '{"brand":{"name":"School"}}', true);

-- ---------- Visitors ----------
set local role anon;
select throws_ok($$select * from public.push_subscriptions$$, '42501', null, 'visitors cannot read devices');
select throws_ok($$select claim_enquiry_alert(gen_random_uuid())$$, '42501', null, 'visitors cannot claim alerts');
select throws_ok($$select forget_push_endpoints(array['https://x.invalid'])$$, '42501', null, 'visitors cannot remove devices');

create temporary table sent (id uuid) on commit drop;
grant insert, select on sent to anon, service_role;
insert into sent select (submit_enquiry('alert-school', 'admission', 'Test Parent', '9800000030', '', 'Grade 2', '', '') ->> 'id')::uuid;
select isnt((select id from sent), null, 'submit_enquiry returns the new id');

-- ---------- The owner ----------
set local role authenticated;
set local request.jwt.claim.sub = 'e0000000-0000-0000-0000-0000000000e1';
select lives_ok($$insert into public.push_subscriptions (business_id, endpoint, p256dh, auth)
  values ('e0000000-0000-0000-0000-00000000000e', 'https://fcm.googleapis.com/fcm/send/owner-phone', repeat('k', 87), repeat('a', 22))$$,
  'the owner can turn on alerts for their business');
select throws_ok($$insert into public.push_subscriptions (business_id, endpoint, p256dh, auth)
  values ('f0000000-0000-0000-0000-00000000000f', 'https://fcm.googleapis.com/fcm/send/sneaky', repeat('k', 87), repeat('a', 22))$$,
  '42501', null, 'nobody can subscribe to another business');
select throws_ok($$insert into public.push_subscriptions (business_id, endpoint, p256dh, auth)
  values ('e0000000-0000-0000-0000-00000000000e', 'http://insecure.invalid/x', repeat('k', 87), repeat('a', 22))$$,
  '23514', null, 'only https push addresses are stored');
select throws_ok($$select claim_enquiry_alert(gen_random_uuid())$$, '42501', null, 'logged-in users cannot claim alerts either');

-- ---------- Another business ----------
set local request.jwt.claim.sub = 'f0000000-0000-0000-0000-0000000000f1';
select is((select count(*)::int from public.push_subscriptions), 0, 'another business sees no devices');
delete from public.push_subscriptions;

-- ---------- The server (notify-enquiry function) ----------
set local role service_role;
select is(claim_enquiry_alert((select id from sent)) -> 'devices' -> 0 ->> 'endpoint',
  'https://fcm.googleapis.com/fcm/send/owner-phone', 'the alert goes to the owner''s device');
select is(claim_enquiry_alert((select id from sent)), null, 'the same enquiry is never announced twice');
select is(claim_enquiry_alert(gen_random_uuid()), null, 'an unknown id announces nothing');

reset role;
update public.enquiries set notified_at = null, created_at = now() - interval '1 hour' where id = (select id from sent);
set local role service_role;
select is(claim_enquiry_alert((select id from sent)), null, 'an old enquiry is not announced');

select lives_ok($$select forget_push_endpoints(array['https://fcm.googleapis.com/fcm/send/owner-phone'])$$, 'the server can remove dead devices');
reset role;
select is((select count(*)::int from public.push_subscriptions), 0, 'the dead device is gone');

select * from finish();
rollback;
