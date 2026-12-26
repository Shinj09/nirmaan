-- Shop upgrade (0023): sold-out switch, was-price, brand, badge and up to 5 photos per item.
-- Hidden items stay off the website; sold-out items are listed but cannot be ordered; the database sets every price;
-- and a photo is only ever offered for deletion when nothing uses it.
-- All people and businesses below are FAKE development fixtures.
begin;
create extension if not exists pgtap with schema extensions;
select * from no_plan();

insert into auth.users (id, email) values
  ('e7100000-0000-0000-0000-000000000001', 'shop-owner@test.invalid'),
  ('e7100000-0000-0000-0000-000000000002', 'shop-staff@test.invalid'),
  ('e7100000-0000-0000-0000-000000000003', 'shop-other-owner@test.invalid');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  ('e7200000-0000-0000-0000-000000000001', 'e7100000-0000-0000-0000-000000000001', 'Test Up Shop', 'test-up-shop', 'shop'),
  ('e7200000-0000-0000-0000-000000000002', 'e7100000-0000-0000-0000-000000000003', 'Test Up Other', 'test-up-other', 'shop');
insert into public.memberships (business_id, user_id, role) values
  ('e7200000-0000-0000-0000-000000000001', 'e7100000-0000-0000-0000-000000000002', 'staff');

-- A photo link as the app makes it: <storage>/business-media/<business id>/<random id>.webp. Business 1 or 2.
create function pg_temp.photo(biz int, file int) returns text language sql as $$
  select format('https://test-project.supabase.co/storage/v1/object/public/business-media/e7200000-0000-0000-0000-%s/e7f00000-0000-0000-0000-%s.webp',
                lpad(biz::text, 12, '0'), lpad(file::text, 12, '0'))
$$;

-- The website uses photo 3 in its banner.
insert into public.websites (business_id, config, is_published, preview_token) values
  ('e7200000-0000-0000-0000-000000000001',
   jsonb_build_object('brand', jsonb_build_object('name', 'Up'), 'sections', jsonb_build_array(jsonb_build_object('type', 'hero', 'imageUrl', pg_temp.photo(1, 3)))),
   true, repeat('7', 64));

insert into public.products (id, business_id, name, price, compare_at_price, brand, badge, image_url, gallery, sort_order) values
  ('e7300000-0000-0000-0000-000000000001', 'e7200000-0000-0000-0000-000000000001', 'Up Momo', 150, 200, 'Test Brand', 'new',
   pg_temp.photo(1, 1), array[pg_temp.photo(1, 2)], 1);
insert into public.products (id, business_id, name, price, in_stock, sort_order) values
  ('e7300000-0000-0000-0000-000000000002', 'e7200000-0000-0000-0000-000000000001', 'Up Juice', 80, false, 2);
insert into public.products (id, business_id, name, price, is_available, sort_order) values
  ('e7300000-0000-0000-0000-000000000003', 'e7200000-0000-0000-0000-000000000001', 'Up Hidden', 60, false, 3);
-- Shares Up Momo's main photo, as two shades of one product do after "Add products from photos".
insert into public.products (id, business_id, name, price, image_url, sort_order) values
  ('e7300000-0000-0000-0000-000000000004', 'e7200000-0000-0000-0000-000000000001', 'Up Momo Large', 250, pg_temp.photo(1, 1), 4);

-- ---------- New columns and their checks ----------
insert into public.products (id, business_id, name, price) values
  ('e7300000-0000-0000-0000-000000000009', 'e7200000-0000-0000-0000-000000000002', 'Plain item', 10);
select is((select row(in_stock, brand, badge, gallery, compare_at_price)::text from public.products where id = 'e7300000-0000-0000-0000-000000000009'),
  row(true, '', '', '{}'::text[], null::numeric)::text, 'a new item is in stock, with no brand, badge, extra photos or was-price');

create function pg_temp.edit(p_sql text) returns void language plpgsql as $$
begin
  execute 'update public.products set ' || p_sql || ' where id = ''e7300000-0000-0000-0000-000000000009''';
end $$;
select throws_ok($$select pg_temp.edit('badge = ''cheap''')$$, '23514', null, 'a badge must come from the fixed list');
select lives_ok($$select pg_temp.edit('badge = ''bestseller''')$$, 'such as best seller');
select throws_ok($$select pg_temp.edit('brand = repeat(''b'', 61)')$$, '23514', null, 'a brand has at most 60 letters');
select throws_ok($$select pg_temp.edit('compare_at_price = -1')$$, '23514', null, 'a was-price cannot be below zero');
select lives_ok($$select pg_temp.edit('gallery = array[pg_temp.photo(2, 11), pg_temp.photo(2, 12), pg_temp.photo(2, 13), pg_temp.photo(2, 14)]')$$,
  'an item can have 4 extra photos, so 5 with the main one');
select throws_ok($$select pg_temp.edit('gallery = array[pg_temp.photo(2, 11), pg_temp.photo(2, 12), pg_temp.photo(2, 13), pg_temp.photo(2, 14), pg_temp.photo(2, 15)]')$$,
  '23514', null, 'but not 5 extra');
select throws_ok($$select pg_temp.edit('gallery = array[pg_temp.photo(1, 11)]')$$, '23514', null, 'an extra photo from another business''s folder is refused');
select throws_ok($$select pg_temp.edit('gallery = array[replace(pg_temp.photo(2, 11), ''https:'', ''http:'')]')$$, '23514', null, 'and one without https');
select throws_ok($$select pg_temp.edit('gallery = array[pg_temp.photo(2, 11) || ''?x=1'']')$$, '23514', null, 'and one with anything added');
select throws_ok($$select pg_temp.edit('gallery = array[null::text]')$$, '23514', null, 'and an empty one');
select throws_ok($$select pg_temp.edit('gallery = array[pg_temp.photo(2, 11), pg_temp.photo(2, 11)]')$$, '23514', null, 'and the same photo twice');
select throws_ok($$select pg_temp.edit('image_url = pg_temp.photo(1, 1)')$$, '23514', null, 'the main photo must be in the business''s own folder too');
select throws_ok($$select pg_temp.edit('image_url = ''https://example.com/a.webp''')$$, '23514', null, 'and in our own storage');
select lives_ok($$select pg_temp.edit('image_url = pg_temp.photo(2, 16)')$$, 'an own upload is a fine main photo');

-- ---------- What visitors see ----------
set local role anon;
select is(jsonb_array_length(get_public_products('test-up-shop')), 3, 'visitors see every item that is not hidden');
select is((select array_agg(x ->> 'name' order by x ->> 'name' collate "C") from jsonb_array_elements(get_public_products('test-up-shop')) x),
  array['Up Juice', 'Up Momo', 'Up Momo Large'], 'sold-out items are listed; hidden ones are not');
select is((select x ->> 'in_stock' from jsonb_array_elements(get_public_products('test-up-shop')) x where x ->> 'name' = 'Up Juice'), 'false',
  'and a sold-out item says so');
select is((select jsonb_build_object('brand', x -> 'brand', 'badge', x -> 'badge', 'was', x -> 'compare_at_price', 'photos', jsonb_array_length(x -> 'gallery'))
           from jsonb_array_elements(get_public_products('test-up-shop')) x where x ->> 'name' = 'Up Momo'),
  '{"brand": "Test Brand", "badge": "new", "was": 200.00, "photos": 1}'::jsonb, 'brand, badge, was-price and extra photos reach the website');
select is((select array_agg(k order by k collate "C") from jsonb_object_keys(get_public_products('test-up-shop') -> 0) k),
  array['badge', 'brand', 'category', 'compare_at_price', 'description', 'gallery', 'id', 'image_url', 'in_stock', 'name', 'options', 'price', 'size_chart'],
  'and nothing else about an item does');
select is(get_public_products('test-up-other'), '[]'::jsonb, 'a business without a published website lists nothing');
select is(jsonb_array_length(get_preview_site(repeat('7', 64)) -> 'products'), 3, 'a preview link shows the same items as the website');
select is(get_preview_site(repeat('7', 64)) -> 'products', get_public_products('test-up-shop'), 'in the same order and shape');

-- ---------- Orders ----------
select is(
  place_order('test-up-shop', 'Test Customer', '9800000071', 'Test Street', '',
    '[{"product_id":"e7300000-0000-0000-0000-000000000001","quantity":2,"price":1}]'::jsonb) ->> 'total',
  '300.00', 'an order pays the price (150 x 2), not the was-price and not a price the browser sends');
select throws_ok(
  $$select place_order('test-up-shop', 'Test Customer', '9800000071', 'Test Street', '',
      '[{"product_id":"e7300000-0000-0000-0000-000000000001","quantity":1},{"product_id":"e7300000-0000-0000-0000-000000000002","quantity":1}]'::jsonb)$$,
  'P0001', 'Up Juice is sold out. Please remove it from your cart.', 'a sold-out item cannot be ordered, and the message names it');
select throws_ok(
  $$select place_order('test-up-shop', 'Test Customer', '9800000071', 'Test Street', '',
      '[{"product_id":"e7300000-0000-0000-0000-000000000003","quantity":1}]'::jsonb)$$,
  'P0001', 'One of the items is no longer available.', 'nor a hidden one');
reset role;
select is((select count(*)::int from public.orders where business_id = 'e7200000-0000-0000-0000-000000000001'), 1,
  'a refused order leaves nothing behind');

-- ---------- Photos nothing uses ----------
select is(public.unused_site_images((select id from public.websites where business_id = 'e7200000-0000-0000-0000-000000000001'),
                                    array[pg_temp.photo(1, 1), pg_temp.photo(1, 2), pg_temp.photo(1, 4)]),
  array[pg_temp.photo(1, 4)], 'website cleanup never deletes an item''s photo');

set local role anon;
select throws_ok($$select public.unused_business_images('e7200000-0000-0000-0000-000000000001', array[pg_temp.photo(1, 4)])$$,
  '42501', null, 'visitors cannot ask which photos are unused');
set local role authenticated;
set local request.jwt.claim.sub = 'e7100000-0000-0000-0000-000000000002';
select throws_ok($$select public.unused_business_images('e7200000-0000-0000-0000-000000000001', array[pg_temp.photo(1, 4)])$$,
  '42501', 'Not allowed.', 'nor can staff, who do not manage items');
with u as (update public.products set in_stock = false where id = 'e7300000-0000-0000-0000-000000000001' returning 1)
select is((select count(*)::int from u), 0, 'staff cannot mark an item sold out');
set local request.jwt.claim.sub = 'e7100000-0000-0000-0000-000000000003';
select throws_ok($$select public.unused_business_images('e7200000-0000-0000-0000-000000000001', array[pg_temp.photo(1, 4)])$$,
  '42501', 'Not allowed.', 'nor the owner of another business');

set local request.jwt.claim.sub = 'e7100000-0000-0000-0000-000000000001';
select is(public.unused_business_images('e7200000-0000-0000-0000-000000000001',
            array[pg_temp.photo(1, 1), pg_temp.photo(1, 2), pg_temp.photo(1, 3), pg_temp.photo(1, 4), pg_temp.photo(1, 4),
                  pg_temp.photo(2, 5), 'https://example.com/x.webp', null]),
  array[pg_temp.photo(1, 4)],
  'the owner learns that only the unused photo is free: not one an item uses, not the website''s, nor another business''s');
select is(public.unused_business_images('e7200000-0000-0000-0000-000000000001', null), '{}'::text[], 'asking about nothing returns nothing');
with u as (update public.products set in_stock = false where id = 'e7300000-0000-0000-0000-000000000001' returning 1)
select is((select count(*)::int from u), 1, 'the owner can mark an item sold out');
delete from public.products where id = 'e7300000-0000-0000-0000-000000000001';
select is(public.unused_business_images('e7200000-0000-0000-0000-000000000001', array[pg_temp.photo(1, 1), pg_temp.photo(1, 2)]),
  array[pg_temp.photo(1, 2)], 'after deleting an item, its extra photo is free, but the main photo another item shares is not');
reset role;

select ok(not has_function_privilege('anon', 'public.public_product(public.products)', 'execute')
          and not has_function_privilege('authenticated', 'public.public_product(public.products)', 'execute'),
  'nobody calls the item shape directly');
select ok(has_function_privilege('authenticated', 'public.unused_business_images(uuid, text[])', 'execute')
          and not has_function_privilege('anon', 'public.unused_business_images(uuid, text[])', 'execute'),
  'only signed-in people can call the photo check (and then only for their own business)');

select * from finish();
rollback;
