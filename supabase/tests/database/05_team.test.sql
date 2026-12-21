-- Team invites and roles: only owners and admins invite, codes work once, roles limit who can
-- change whom, and nobody can touch another business's team.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('a1000000-0000-0000-0000-0000000000a1', 'team-owner@test.invalid'),
  ('a2000000-0000-0000-0000-0000000000a2', 'team-admin@test.invalid'),
  ('a3000000-0000-0000-0000-0000000000a3', 'team-staff@test.invalid'),
  ('a4000000-0000-0000-0000-0000000000a4', 'team-outsider@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('a1000000-0000-0000-0000-00000000000b', 'a1000000-0000-0000-0000-0000000000a1', 'Team School', 'team-school', 'school'),
  ('a4000000-0000-0000-0000-00000000000b', 'a4000000-0000-0000-0000-0000000000a4', 'Other Salon', 'team-other', 'beauty salon');

create temporary table codes (who text, code text, id uuid) on commit drop;
grant insert, select on codes to anon, authenticated;

-- ---------- Visitors ----------
set local role anon;
select throws_ok($$select * from public.business_invites$$, '42501', null, 'visitors cannot read invites');
select throws_ok($$select accept_invite('ABCDEFGHJK')$$, '42501', null, 'visitors cannot accept invites');
select throws_ok($$select * from list_team('a1000000-0000-0000-0000-00000000000b')$$, '42501', null, 'visitors cannot list a team');

-- ---------- The owner ----------
set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-0000-0000-0000000000a1';
insert into codes select 'admin', code, id from create_invite('a1000000-0000-0000-0000-00000000000b', 'admin', 'Vice principal');
insert into codes select 'staff', code, id from create_invite('a1000000-0000-0000-0000-00000000000b', 'staff', '');
insert into codes select 'cancel', code, id from create_invite('a1000000-0000-0000-0000-00000000000b', 'staff', 'Cancelled one');
select matches((select code from codes where who = 'admin'), '^[A-HJ-NP-Z2-9]{10}$', 'codes are 10 easy-to-read letters and digits');
select throws_ok($$select create_invite('a1000000-0000-0000-0000-00000000000b', 'owner', '')$$, '22023', null, 'nobody can invite a second owner');
select throws_ok($$select create_invite('a4000000-0000-0000-0000-00000000000b', 'staff', '')$$, '42501', null, 'the owner cannot invite into another business');
select lives_ok($$select revoke_invite((select id from codes where who = 'cancel'))$$, 'the owner can cancel an invite');
select is((select count(*)::int from public.business_invites), 3, 'the owner sees their invites');
select throws_ok($$insert into public.business_invites (business_id, code, role, created_by)
  values ('a1000000-0000-0000-0000-00000000000b', 'ABCDEFGHJK', 'admin', 'a1000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'invites cannot be written directly');
select throws_ok($$update public.memberships set role = 'owner'$$, '42501', null, 'memberships cannot be changed directly');

-- ---------- Someone joining ----------
set local request.jwt.claim.sub = 'a2000000-0000-0000-0000-0000000000a2';
select is((select status from peek_invite((select lower(code) from codes where who = 'admin'))), 'open', 'a code can be checked before joining, in any letter case');
select is((select business_name from peek_invite((select code from codes where who = 'admin'))), 'Team School', 'the check shows which business');
select is(accept_invite((select code from codes where who = 'admin')), 'a1000000-0000-0000-0000-00000000000b'::uuid, 'joining with a code works');
select is(my_role('a1000000-0000-0000-0000-00000000000b'), 'admin', 'they get the role in the invite');
select is(accept_invite((select code from codes where who = 'admin')), 'a1000000-0000-0000-0000-00000000000b'::uuid, 'opening the link again is harmless');

set local request.jwt.claim.sub = 'a4000000-0000-0000-0000-0000000000a4';
select is((select status from peek_invite((select code from codes where who = 'admin'))), 'used', 'a used code shows as used');
select throws_ok($$select accept_invite((select code from codes where who = 'admin'))$$, '22023', null, 'a code works only once');
select throws_ok($$select accept_invite((select code from codes where who = 'cancel'))$$, '22023', null, 'a cancelled code does not work');
select throws_ok($$select accept_invite('ZZZZZZZZZZ')$$, 'P0002', null, 'a made-up code does not work');
select is((select status from peek_invite('ZZZZZZZZZZ')), 'not_found', 'a made-up code shows nothing about any business');
select throws_ok($$select * from list_team('a1000000-0000-0000-0000-00000000000b')$$, '42501', null, 'outsiders cannot see the team');
select is((select count(*)::int from public.business_invites where business_id = 'a1000000-0000-0000-0000-00000000000b'), 0, 'outsiders cannot see its invites');

-- ---------- The admin ----------
set local request.jwt.claim.sub = 'a2000000-0000-0000-0000-0000000000a2';
select throws_ok($$select create_invite('a1000000-0000-0000-0000-00000000000b', 'admin', '')$$, '42501', null, 'admins cannot invite admins');
insert into codes select 'staff2', code, id from create_invite('a1000000-0000-0000-0000-00000000000b', 'staff', 'Teacher');
select throws_ok($$select set_member_role('a1000000-0000-0000-0000-00000000000b', 'a2000000-0000-0000-0000-0000000000a2', 'admin')$$, '42501', null, 'admins cannot change roles');

-- ---------- Staff ----------
set local request.jwt.claim.sub = 'a3000000-0000-0000-0000-0000000000a3';
select lives_ok($$select accept_invite((select code from codes where who = 'staff'))$$, 'staff join with their code');
select is(my_role('a1000000-0000-0000-0000-00000000000b'), 'staff', 'they are staff');
select throws_ok($$select create_invite('a1000000-0000-0000-0000-00000000000b', 'staff', '')$$, '42501', null, 'staff cannot invite');
select is((select count(*)::int from public.business_invites), 0, 'staff cannot see invite codes');
select is((select count(*)::int from list_team('a1000000-0000-0000-0000-00000000000b')), 3, 'staff can see who is in the team');
select is((select count(*)::int from list_team('a1000000-0000-0000-0000-00000000000b') where email <> '' and not is_me), 0, 'staff do not see other people''s emails');
select throws_ok($$select remove_member('a1000000-0000-0000-0000-00000000000b', 'a2000000-0000-0000-0000-0000000000a2')$$, '42501', null, 'staff cannot remove an admin');
update public.businesses set name = 'Hacked' where id = 'a1000000-0000-0000-0000-00000000000b';

-- ---------- The admin removes staff; the owner manages admins ----------
set local request.jwt.claim.sub = 'a2000000-0000-0000-0000-0000000000a2';
select is((select count(*)::int from list_team('a1000000-0000-0000-0000-00000000000b') where email <> ''), 3, 'admins see the team''s emails');
select throws_ok($$select remove_member('a1000000-0000-0000-0000-00000000000b', 'a1000000-0000-0000-0000-0000000000a1')$$, '42501', null, 'nobody can remove the owner');
select lives_ok($$select remove_member('a1000000-0000-0000-0000-00000000000b', 'a3000000-0000-0000-0000-0000000000a3')$$, 'an admin can remove staff');

set local request.jwt.claim.sub = 'a1000000-0000-0000-0000-0000000000a1';
select lives_ok($$select set_member_role('a1000000-0000-0000-0000-00000000000b', 'a2000000-0000-0000-0000-0000000000a2', 'staff')$$, 'the owner can change an admin to staff');
select throws_ok($$select set_member_role('a1000000-0000-0000-0000-00000000000b', 'a1000000-0000-0000-0000-0000000000a1', 'staff')$$, 'P0002', null, 'the owner''s own role cannot be changed');
select is((select name from public.businesses where id = 'a1000000-0000-0000-0000-00000000000b'), 'Team School', 'the business was not renamed by staff');
select is((select count(*)::int from list_team('a1000000-0000-0000-0000-00000000000b')), 2, 'the removed person is gone from the team');

-- ---------- Leaving ----------
set local request.jwt.claim.sub = 'a2000000-0000-0000-0000-0000000000a2';
select lives_ok($$select remove_member('a1000000-0000-0000-0000-00000000000b', 'a2000000-0000-0000-0000-0000000000a2')$$, 'anyone but the owner can leave');
select is(my_role('a1000000-0000-0000-0000-00000000000b'), null, 'after leaving they have no role');

select * from finish();
rollback;
