-- Website Studio v2: drafts, publishing, version history, restore, preview links and photo clean-up.
-- All people, businesses and photo addresses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email, raw_user_meta_data) values
  ('b5100000-0000-0000-0000-000000000001', 'site-owner@test.invalid', '{"full_name":"Site Owner"}'),
  ('b5100000-0000-0000-0000-000000000002', 'site-admin@test.invalid', '{"full_name":"Site Admin"}'),
  ('b5100000-0000-0000-0000-000000000003', 'site-staff@test.invalid', '{"full_name":"Site Staff"}'),
  ('b5100000-0000-0000-0000-000000000004', 'site-other@test.invalid', '{"full_name":"Other Owner"}'),
  ('b5100000-0000-0000-0000-000000000005', 'site-outsider@test.invalid', '{"full_name":"Outsider"}');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('b5200000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000001', 'Test Site School', 'test-site-school', 'School'),
  ('b5200000-0000-0000-0000-000000000002', 'b5100000-0000-0000-0000-000000000004', 'Test Other Shop', 'test-other-shop', 'cafe');
insert into public.memberships (business_id, user_id, role) values
  ('b5200000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000002', 'admin'),
  ('b5200000-0000-0000-0000-000000000001', 'b5100000-0000-0000-0000-000000000003', 'staff');
insert into public.products (business_id, name, price, is_available) values
  ('b5200000-0000-0000-0000-000000000001', 'Test Uniform', 1200, true),
  ('b5200000-0000-0000-0000-000000000001', 'Test Old Item', 100, false);

-- Values kept between steps (link codes, version ids, freed photos).
create temp table kept (k text, v text);
grant select, insert on kept to anon, authenticated;

-- Four fake website versions. Photo A is in one, B in two, C only ever in a draft.
create temp table cfg (k text primary key, v jsonb);
grant select on cfg to anon, authenticated;
insert into cfg values
  ('one', '{"brand":{"name":"Version one","logoUrl":"https://x.test/storage/v1/object/public/business-media/b52/a.jpg"},"sections":[]}'),
  ('two', '{"brand":{"name":"Version two"},"sections":[{"type":"gallery","images":[{"url":"https://x.test/storage/v1/object/public/business-media/b52/b.jpg"}]}]}'),
  ('three', '{"brand":{"name":"Draft three"},"sections":[{"type":"hero","imageUrl":"https://x.test/storage/v1/object/public/business-media/b52/c.jpg"}]}'),
  ('four', '{"brand":{"name":"Draft four"},"sections":[]}');

-- The owner makes the website. It is not live yet.
set local role authenticated;
set local request.jwt.claim.sub = 'b5100000-0000-0000-0000-000000000001';
select is(public.save_website_draft('b5200000-0000-0000-0000-000000000001', (select v from cfg where k = 'one')) ->> 'has_draft', 'false',
  'the first save makes the website');
select is((select config from public.websites where business_id = 'b5200000-0000-0000-0000-000000000001'), (select v from cfg where k = 'one'),
  'with that content');
set local role anon;
select is(public.get_public_site('test-site-school'), null, 'visitors cannot see it before it is published');

set local role authenticated;
insert into kept select 'v1', public.publish_website('b5200000-0000-0000-0000-000000000001') ->> 'version_id';
select isnt((select v from kept where k = 'v1'), null, 'publishing keeps a version');
set local role anon;
select is(public.get_public_site('test-site-school'), (select v from cfg where k = 'one'), 'visitors see the published website');

-- A draft stays private until it is published.
set local role authenticated;
select is(public.save_website_draft('b5200000-0000-0000-0000-000000000001', (select v from cfg where k = 'two')),
  '{"has_draft": true, "website_id": null, "freed_images": []}'::jsonb || jsonb_build_object('website_id',
    (select id from public.websites where business_id = 'b5200000-0000-0000-0000-000000000001')),
  'saving changes makes a draft and frees no photo the live website still shows');
set local role anon;
select is(public.get_public_site('test-site-school'), (select v from cfg where k = 'one'), 'visitors do not see the draft');
set local role authenticated;
select is(public.save_website_draft('b5200000-0000-0000-0000-000000000001', (select v from cfg where k = 'one')) ->> 'has_draft', 'false',
  'a draft changed back to the live website is no draft');
select is((select draft_config from public.websites where business_id = 'b5200000-0000-0000-0000-000000000001'), null, 'and is cleared');
select is(public.save_website_draft('b5200000-0000-0000-0000-000000000001', (select v from cfg where k = 'two')) ->> 'has_draft', 'true',
  'the owner saves version two as a draft');

-- Preview links show the draft to anyone with the link.
insert into kept select 'link1', public.set_preview_link('b5200000-0000-0000-0000-000000000001', true);
select matches((select v from kept where k = 'link1'), '^[0-9a-f]{64}$', 'a preview link has a long random code');
set local role anon;
select is(public.get_preview_site((select v from kept where k = 'link1')) -> 'site', (select v from cfg where k = 'two'),
  'the preview link shows the draft');
select is(jsonb_array_length(public.get_preview_site((select v from kept where k = 'link1')) -> 'products'), 1,
  'and only the items on sale');
select is(public.get_preview_site(repeat('0', 64)), null, 'a made-up code shows nothing');
select is(public.get_preview_site(upper((select v from kept where k = 'link1'))), null, 'nor a changed one');
select is(public.get_preview_site(null), null, 'nor no code');
set local role authenticated;
insert into kept select 'link2', public.set_preview_link('b5200000-0000-0000-0000-000000000001', true);
select isnt((select v from kept where k = 'link2'), (select v from kept where k = 'link1'), 'a new link gets a new code');
set local role anon;
select is(public.get_preview_site((select v from kept where k = 'link1')), null, 'and the old link stops working');
select isnt(public.get_preview_site((select v from kept where k = 'link2')), null, 'while the new one works');

-- Publishing the draft.
set local role authenticated;
select is(public.publish_website('b5200000-0000-0000-0000-000000000001') -> 'freed_images', '[]'::jsonb,
  'publishing version two frees no photo, because version one still uses it');
insert into kept select 'v2', (select id::text from public.website_versions order by created_at desc limit 1);
select is((select draft_config from public.websites where business_id = 'b5200000-0000-0000-0000-000000000001'), null, 'the draft is cleared');
select is((select count(*)::int from public.website_versions), 2, 'the owner sees two versions');
select is((select published_by_name from public.website_versions where id::text = (select v from kept where k = 'v2')), 'Site Owner',
  'each version says who published it');
select is(public.publish_website('b5200000-0000-0000-0000-000000000001') ->> 'version_id', (select v from kept where k = 'v2'),
  'publishing again without changes keeps no extra copy');
set local role anon;
select is(public.get_public_site('test-site-school'), (select v from cfg where k = 'two'), 'visitors see version two');

-- Going back to version one.
set local role authenticated;
select is(public.restore_website_version((select v from kept where k = 'v1')::uuid) - 'version_id',
  '{"is_published": true, "freed_images": []}'::jsonb, 'the owner restores version one, and version two''s photo is kept');
set local role anon;
select is(public.get_public_site('test-site-school'), (select v from cfg where k = 'one'), 'visitors see version one again');
set local role authenticated;
select is((select count(*)::int from public.website_versions), 3, 'restoring adds a version');
select isnt((select restored_from_at from public.website_versions order by created_at desc limit 1), null, 'marked as restored');
select is((select config from public.websites where business_id = 'b5200000-0000-0000-0000-000000000001'), (select v from cfg where k = 'one'),
  'and the editor shows version one too');

-- Photos only a draft used are freed when the draft no longer uses them.
select is(public.save_website_draft('b5200000-0000-0000-0000-000000000001', (select v from cfg where k = 'three')) -> 'freed_images', '[]'::jsonb,
  'a draft with a new photo');
select is(public.save_website_draft('b5200000-0000-0000-0000-000000000001', (select v from cfg where k = 'four')) -> 'freed_images',
  '["https://x.test/storage/v1/object/public/business-media/b52/c.jpg"]'::jsonb, 'removing it frees that photo');

-- An admin can publish too.
set local request.jwt.claim.sub = 'b5100000-0000-0000-0000-000000000002';
select isnt(public.publish_website('b5200000-0000-0000-0000-000000000001') ->> 'version_id', null, 'an admin publishes');
select is((select published_by_name from public.website_versions order by created_at desc limit 1), 'Site Admin', 'under their own name');
select is((select count(*)::int from public.website_versions), 4, 'admins see the history');

-- Staff, other businesses and outsiders.
set local request.jwt.claim.sub = 'b5100000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.website_versions), 0, 'staff do not see the history');
select throws_ok($$select public.save_website_draft('b5200000-0000-0000-0000-000000000001', '{"brand":{}}')$$, '42501', null, 'staff cannot change the website');
select throws_ok($$select public.publish_website('b5200000-0000-0000-0000-000000000001')$$, '42501', null, 'or publish it');
select throws_ok(format('select public.restore_website_version(%L)', (select v from kept where k = 'v1')), '42501', null, 'or restore it');
select throws_ok($$select public.set_preview_link('b5200000-0000-0000-0000-000000000001', true)$$, '42501', null, 'or share a preview');
set local request.jwt.claim.sub = 'b5100000-0000-0000-0000-000000000004';
select is((select count(*)::int from public.website_versions), 0, 'another business sees none of it');
select throws_ok($$select public.publish_website('b5200000-0000-0000-0000-000000000001')$$, '42501', null, 'cannot publish it');
select throws_ok(format('select public.restore_website_version(%L)', (select v from kept where k = 'v1')), '42501', null, 'cannot restore it');
select throws_ok($$select public.save_website_draft('b5200000-0000-0000-0000-000000000001', '{"brand":{}}')$$, '42501', null, 'cannot change it');
select throws_ok($$select public.set_preview_link('b5200000-0000-0000-0000-000000000001', false)$$, '42501', null, 'cannot switch its preview off');
select throws_ok($$select public.publish_website('b5200000-0000-0000-0000-000000000002')$$, '22023', 'Make your website first.',
  'publishing without a website asks to make one');
select throws_ok($$select public.set_preview_link('b5200000-0000-0000-0000-000000000002', true)$$, '22023', null, 'so does sharing a preview');
set local request.jwt.claim.sub = 'b5100000-0000-0000-0000-000000000005';
select throws_ok($$select public.publish_website('b5200000-0000-0000-0000-000000000001')$$, '42501', null, 'an outsider cannot publish');
select throws_ok($$select public.restore_website_version('b5300000-0000-0000-0000-000000000009')$$, '42501', null,
  'an unknown version is refused like a forbidden one');

set local role anon;
select throws_ok($$select public.save_website_draft('b5200000-0000-0000-0000-000000000001', '{}')$$, '42501', null, 'visitors cannot save');
select throws_ok($$select public.publish_website('b5200000-0000-0000-0000-000000000001')$$, '42501', null, 'or publish');
select throws_ok($$select public.set_preview_link('b5200000-0000-0000-0000-000000000001', true)$$, '42501', null, 'or make links');
select throws_ok($$select count(*) from public.website_versions$$, '42501', null, 'or read the history');

-- Only the functions write the history, and the helpers are not for calling directly.
set local role authenticated;
set local request.jwt.claim.sub = 'b5100000-0000-0000-0000-000000000001';
select throws_ok($$insert into public.website_versions (website_id, business_id, config)
  select id, business_id, '{}' from public.websites where business_id = 'b5200000-0000-0000-0000-000000000001'$$, '42501', null,
  'the owner cannot write a version directly');
select throws_ok($$update public.website_versions set config = '{}'$$, '42501', null, 'or change one');
select throws_ok($$delete from public.website_versions$$, '42501', null, 'or delete one');
select throws_ok($$select public.prune_website_versions(id) from public.websites$$, '42501', null, 'pruning is internal');
select throws_ok($$select public.unused_site_images(id, '{}') from public.websites$$, '42501', null, 'so is the photo check');
select throws_ok($$select public.site_image_urls('{}')$$, '42501', null, 'and the photo finder');

-- Bad content is refused.
select throws_ok($$select public.save_website_draft('b5200000-0000-0000-0000-000000000001', '[]')$$, '22023', null, 'a list is not a website');
select throws_ok($$select public.save_website_draft('b5200000-0000-0000-0000-000000000001', null)$$, '22023', null, 'nor is nothing');
select throws_ok(format('select public.save_website_draft(%L, %L)', 'b5200000-0000-0000-0000-000000000001',
  jsonb_build_object('brand', jsonb_build_object('name', repeat('x', 600001)))), '22023', null, 'a huge website is refused');

-- A website taken offline stays offline when an older version is restored.
update public.websites set is_published = false, published_at = null where business_id = 'b5200000-0000-0000-0000-000000000001';
select is(public.restore_website_version((select v from kept where k = 'v2')::uuid) ->> 'is_published', 'false',
  'restoring keeps an offline website offline');
set local role anon;
select is(public.get_public_site('test-site-school'), null, 'so visitors still see nothing');
set local role authenticated;
select is(public.publish_website('b5200000-0000-0000-0000-000000000001') ->> 'version_id',
  (select id::text from public.website_versions order by created_at desc limit 1), 'publishing brings it back without a new copy');
set local role anon;
select is(public.get_public_site('test-site-school'), (select v from cfg where k = 'two'), 'showing the restored version');

-- An older copy of the app writes the website directly. Visitors still see its changes.
set local role authenticated;
update public.websites set config = (select v from cfg where k = 'four') where business_id = 'b5200000-0000-0000-0000-000000000001';
set local role anon;
select is(public.get_public_site('test-site-school'), (select v from cfg where k = 'four'), 'the older app keeps working');

-- Only the newest 30 versions are kept. Photos used only by removed versions are freed.
set local role authenticated;
do $$
declare i int;
begin
  for i in 1..32 loop
    perform public.save_website_draft('b5200000-0000-0000-0000-000000000001', jsonb_build_object('n', i));
    insert into kept select 'freed', jsonb_array_elements_text(public.publish_website('b5200000-0000-0000-0000-000000000001') -> 'freed_images');
  end loop;
end $$;
select is((select count(*)::int from public.website_versions), 30, 'thirty versions are kept');
select is((select min((config ->> 'n')::int) from public.website_versions), 3, 'the newest ones');
select is((select array_agg(v order by v) from kept where k = 'freed'),
  '{https://x.test/storage/v1/object/public/business-media/b52/a.jpg,https://x.test/storage/v1/object/public/business-media/b52/b.jpg}'::text[],
  'photos A and B are freed once no kept version uses them');

-- Deleting the business deletes its history.
reset role;
delete from public.businesses where id = 'b5200000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.website_versions where business_id = 'b5200000-0000-0000-0000-000000000001'), 0,
  'deleting the business deletes its versions');

select * from finish();
rollback;
