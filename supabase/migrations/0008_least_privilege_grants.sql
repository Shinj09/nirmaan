-- NIRMAAN step 8: least-privilege table permissions.
--
-- Why: Supabase gives the browser roles (anon = not logged in, authenticated = logged in)
-- EVERY permission on every new table by default, including UPDATE, DELETE and TRUNCATE.
-- The narrower GRANT lines in earlier migrations therefore had no effect, and Row Level
-- Security was the only protection. One real consequence, found by
-- supabase/tests/database/01_tenant_isolation.test.sql: any staff member could change an
-- order's total, phone number or address, although the app only ever changes its status.
--
-- What this does: take everything away from the browser roles, then give back exactly
-- what the app uses today. RLS policies are unchanged and still apply on top of this.
-- Safe to run more than once.

-- 1) Remove all table permissions from the browser roles.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- 2) New tables made by future migrations start with NO browser permissions.
--    Each migration must grant what it needs (this is already the habit in this repo).
alter default privileges for role postgres in schema public revoke all on tables    from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;

-- 3) Give back only what the app needs. Visitors (anon) get NO table access at all:
--    public websites use the get_public_site / get_public_products / place_order functions.

-- profiles: a user reads and renames only themself (RLS: id = auth.uid()).
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

-- businesses: create (RLS: owner_id = you) and edit the profile fields.
-- owner_id and slug cannot be changed from the browser, so an admin cannot
-- hand the business to someone else or break its public link.
grant select, insert on public.businesses to authenticated;
grant update (name, business_type, description, location, phone, updated_at) on public.businesses to authenticated;

-- memberships: read only. Rows are created by the on_business_created trigger.
grant select on public.memberships to authenticated;

-- websites: owners/admins create and edit (RLS: is_admin). The editor uses upsert,
-- which needs INSERT and UPDATE together.
grant select, insert, update on public.websites to authenticated;

-- products: owners/admins manage the menu (RLS: is_admin).
grant select, insert, update, delete on public.products to authenticated;

-- orders: members read and change ONLY the status. Money and customer details are
-- written only by place_order().
grant select on public.orders to authenticated;
grant update (status, updated_at) on public.orders to authenticated;

grant select on public.order_items to authenticated;

-- ai_usage: read only. Rows are added by claim_ai_generation / claim_ai_usage.
grant select on public.ai_usage to authenticated;

-- public_chat_usage: nothing (server-only, see 0007).
