-- The assistant's allowance: members only, 100 messages per business per day.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('b1000000-0000-0000-0000-0000000000b1', 'helper-owner@test.invalid'),
  ('b2000000-0000-0000-0000-0000000000b2', 'helper-staff@test.invalid'),
  ('b3000000-0000-0000-0000-0000000000b3', 'helper-outsider@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('b1000000-0000-0000-0000-00000000000b', 'b1000000-0000-0000-0000-0000000000b1', 'Helper Salon', 'helper-salon', 'beauty salon');
insert into public.memberships (business_id, user_id, role) values
  ('b1000000-0000-0000-0000-00000000000b', 'b2000000-0000-0000-0000-0000000000b2', 'staff');

set local role anon;
select throws_ok($$select claim_assistant_turn('b1000000-0000-0000-0000-00000000000b')$$, '42501', null, 'visitors cannot use the assistant');

set local role authenticated;
set local request.jwt.claim.sub = 'b2000000-0000-0000-0000-0000000000b2';
select ok(claim_assistant_turn('b1000000-0000-0000-0000-00000000000b'), 'staff can ask the assistant');
select is(claim_ai_usage('b1000000-0000-0000-0000-00000000000b', 'builder_turn', 80), false, 'staff still cannot use the website builder');

set local request.jwt.claim.sub = 'b3000000-0000-0000-0000-0000000000b3';
select is(claim_assistant_turn('b1000000-0000-0000-0000-00000000000b'), false, 'outsiders cannot use another business''s assistant');

reset role;
insert into public.ai_usage (business_id, user_id, kind)
  select 'b1000000-0000-0000-0000-00000000000b', 'b1000000-0000-0000-0000-0000000000b1', 'assistant_turn' from generate_series(1, 99);
set local role authenticated;
set local request.jwt.claim.sub = 'b1000000-0000-0000-0000-0000000000b1';
select is(claim_assistant_turn('b1000000-0000-0000-0000-00000000000b'), false, 'the 101st message in a day is refused');

select * from finish();
rollback;
