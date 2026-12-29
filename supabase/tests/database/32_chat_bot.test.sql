-- The website chat bot (0037): off until the owner wants it, only public facts, and limits that hold.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);
create temp table ids (k text primary key, id uuid not null default gen_random_uuid());
insert into ids (k) select unnest(array['owner','shop','rival','school']);
create function pg_temp.i(p text) returns uuid language sql stable as $$ select id from ids where k = p $$;
create function pg_temp.ask(p_slug text, p_ip text, a int default 30, b int default 300, c int default 100000) returns text language sql as $$
  select public.bot_context(p_slug, p_ip, a, b, c) ->> 'verdict' $$;
grant select on ids to authenticated;
insert into auth.users (id, email) values (pg_temp.i('owner'), 'owner@bot.test');
insert into public.businesses (id, owner_id, name, slug, business_type) values
  (pg_temp.i('shop'), pg_temp.i('owner'), 'Momo House', 'bot-shop', 'restaurant'), (pg_temp.i('rival'), pg_temp.i('owner'), 'Rival', 'bot-rival', 'restaurant'),
  (pg_temp.i('school'), pg_temp.i('owner'), 'School', 'bot-school', 'school');
insert into public.websites (business_id, config, is_published)
  select id, '{"contact":{"address":"Butwal","phone":"9800000000"},"sections":[{"type":"hours","rows":[]}]}'::jsonb, true from ids where k <> 'owner'
  on conflict (business_id) do update set config = excluded.config, is_published = true;
insert into public.products (business_id, name, price, is_available) values
  (pg_temp.i('shop'), 'Chicken momo', 180, true), (pg_temp.i('shop'), 'Hidden thing', 5, false), (pg_temp.i('rival'), 'Rival momo', 99, true);

select is(pg_temp.ask('bot-shop', '1.1.1.1'), 'off', 'the bot is off at the start');
select is(public.payment_options('bot-shop') ->> 'bot', 'false', 'and the website is told so');
select is(public.payment_options('bot-shop') ->> 'orders', 'true', 'ordering is unchanged');

select set_config('request.jwt.claims', json_build_object('sub', pg_temp.i('owner'), 'role', 'authenticated')::text, true);
set local role authenticated;
select lives_ok($$ select public.set_module((select id from ids where k = 'shop'), 'commerce.bot', true) $$, 'the owner switches it on');
select throws_ok($$ select public.set_module((select id from ids where k = 'school'), 'commerce.bot', true) $$, '22023', null, 'a school has no order bot');
select lives_ok($$ select public.set_module((select id from ids where k = 'shop'), 'commerce.orders', false) $$, 'orders can go off under a running bot');
select is(public.payment_options('bot-shop') ->> 'orders', 'false', 'and then nobody can order');
select throws_ok($$ select public.bot_context('bot-shop', '', 1, 1, 1) $$, '42501', null, 'an app user cannot call it');
select throws_ok($$ select * from public.bot_usage $$, '42501', null, 'or read the counts');
reset role;
set local role anon;
select throws_ok($$ select public.bot_context('bot-shop', '', 1, 1, 1) $$, '42501', null, 'nor can a visitor');
reset role;

select is(pg_temp.ask('bot-shop', '1.1.1.1'), 'off', 'without orders or bookings the bot has nothing to do');
delete from public.business_modules where business_id = pg_temp.i('shop') and module_id = 'commerce.orders';
select is(public.payment_options('bot-shop') ->> 'bot', 'true', 'now the website shows it');
select is(pg_temp.ask('bot-rival', '1.1.1.1'), 'off', 'another business of the same owner stays off');
select is(pg_temp.ask('nobody', '1.1.1.1'), 'off', 'an unknown address is just off');
select is(jsonb_path_query_array(public.bot_context('bot-shop', '1.1.1.1', 30, 300, 100000), '$.products[*].name'), '["Chicken momo"]'::jsonb, 'it knows only its own visible items');
select is(public.bot_context('bot-shop', '1.1.1.1', 30, 300, 100000) #>> '{contact,address}', 'Butwal', 'and the public address');
select is(pg_temp.ask('bot-shop', '1.1.1.1', 2), 'visitor', 'one visitor is stopped at the limit');
select is(pg_temp.ask('bot-shop', '2.2.2.2', 2), 'ok', 'another visitor is not');
select is(pg_temp.ask('bot-shop', '3.3.3.3', 30, 3), 'busy', 'a shop has a limit for the day');
select is(pg_temp.ask('bot-shop', 'not an address'), 'ok', 'an unreadable address is counted, not refused');
select ok(not exists (select 1 from public.bot_usage where visitor like '%1.1.1.1%'), 'the internet address is stored scrambled');
update public.websites set is_published = false where business_id = pg_temp.i('shop');
select is(pg_temp.ask('bot-shop', '4.4.4.4'), 'off', 'an unpublished website has no bot');

-- A salon without online orders.
insert into public.businesses (id, owner_id, name, slug, business_type) values (gen_random_uuid(), pg_temp.i('owner'), 'Salon', 'bot-salon', 'beauty salon');
insert into ids select 'salon', id from public.businesses where slug = 'bot-salon';
insert into public.websites (business_id, config, is_published) values (pg_temp.i('salon'), '{}', true) on conflict (business_id) do update set is_published = true;
insert into public.business_modules (business_id, module_id, is_on) values (pg_temp.i('salon'), 'commerce.bot', true), (pg_temp.i('salon'), 'commerce.orders', false);
insert into public.booking_services (business_id, name, minutes, price, is_active) values (pg_temp.i('salon'), 'Haircut', 30, 500, true), (pg_temp.i('salon'), 'Secret', 30, 1, false);
select is(pg_temp.ask('bot-salon', '5.5.5.5'), 'off', 'services stay unknown while booking is closed');
insert into public.booking_settings (business_id, is_open, hours) values (pg_temp.i('salon'), true, '[null,{"open":"10:00","close":"18:00"},null,null,null,null,null]') on conflict (business_id) do update set is_open = true;
select is(pg_temp.ask('bot-salon', '5.5.5.5'), 'ok', 'with booking open the bot works without orders');
select is(public.bot_context('bot-salon', '5.5.5.5', 30, 300, 100000) -> 'orders', 'false'::jsonb, 'it is told that nobody can order');
select is(jsonb_path_query_array(public.bot_context('bot-salon', '5.5.5.5', 30, 300, 100000), '$.services[*].name'), '["Haircut"]'::jsonb, 'it knows only the services visitors can see');
select is(public.bot_context('bot-rival', '5.5.5.5', 30, 300, 100000) -> 'services', null, 'and no other business gives anything away');
select * from finish();
rollback;
