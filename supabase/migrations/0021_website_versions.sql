-- Website Studio v2: drafts, published versions, restore, and private preview links.
--
-- websites.config stays what visitors see (while is_published). websites.draft_config holds saved changes that are not
-- published yet (null: none). publish_website() puts the draft live and keeps a copy in website_versions (the newest 30
-- per website), so an owner can go back. A preview link (/preview/<code>) shows the draft to anyone who has the link.
-- Older copies of the app keep working while this rolls out: they read and write config exactly as before.

alter table public.websites add column if not exists draft_config jsonb;
alter table public.websites add column if not exists preview_token text;
create unique index if not exists websites_preview_token_idx on public.websites(preview_token) where preview_token is not null;

create table if not exists public.website_versions (
  id uuid primary key default gen_random_uuid(),
  website_id uuid not null references public.websites(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  config jsonb not null,
  published_by uuid references auth.users(id) on delete set null,
  published_by_name text not null default '' check (char_length(published_by_name) <= 100),
  restored_from_at timestamptz,
  -- clock_timestamp(), not now(): two publishes in one transaction still get different times, so "newest" is clear.
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists website_versions_website_idx on public.website_versions(website_id, created_at desc);

-- Websites already live: what visitors see now becomes the first version, so there is always something to go back to.
insert into public.website_versions (website_id, business_id, config, created_at)
  select w.id, w.business_id, w.config, coalesce(w.published_at, w.updated_at)
  from public.websites w
  where w.is_published and not exists (select 1 from public.website_versions v where v.website_id = w.id);

-- Owners and admins read the history. Only the functions below write it.
alter table public.website_versions enable row level security;
drop policy if exists website_versions_select on public.website_versions;
create policy website_versions_select on public.website_versions for select to authenticated using (public.is_admin(business_id));
revoke all on public.website_versions from public, anon, authenticated;
grant select on public.website_versions to authenticated;

-- Every uploaded photo a website uses: any text in it that points into the business-media bucket.
create or replace function public.site_image_urls(p_config jsonb)
returns setof text language sql immutable set search_path = public as $$
  select distinct v #>> '{}'
  from jsonb_path_query(coalesce(p_config, 'null'::jsonb), 'strict $.**') v
  where jsonb_typeof(v) = 'string' and (v #>> '{}') like '%/storage/v1/object/public/business-media/%';
$$;

-- Of the given photos, the ones nothing uses any more: not the live website, not the draft, not a kept version.
-- The app deletes only these files, so going back to an older version never shows a missing photo.
create or replace function public.unused_site_images(p_website_id uuid, p_candidates text[])
returns text[] language sql stable security definer set search_path = public as $$
  with used as (
    select u from public.websites w, lateral public.site_image_urls(w.config) u where w.id = p_website_id
    union
    select u from public.websites w, lateral public.site_image_urls(w.draft_config) u where w.id = p_website_id
    union
    select u from public.website_versions v, lateral public.site_image_urls(v.config) u where v.website_id = p_website_id
  )
  select coalesce(array_agg(distinct c), '{}')
  from unnest(coalesce(p_candidates, '{}'::text[])) c
  where c is not null and not exists (select 1 from used where used.u = c);
$$;

-- Keeps the newest 30 versions. Returns the photos only the removed versions used.
create or replace function public.prune_website_versions(p_website_id uuid)
returns text[] language plpgsql security definer set search_path = public as $$
declare
  v_urls text[];
begin
  with gone as (
    delete from public.website_versions v
    where v.website_id = p_website_id
      and v.id not in (select x.id from public.website_versions x where x.website_id = p_website_id
                       order by x.created_at desc, x.id desc limit 30)
    returning v.config
  )
  select coalesce(array_agg(distinct u), '{}') into v_urls from gone, lateral public.site_image_urls(gone.config) u;
  return public.unused_site_images(p_website_id, v_urls);
end; $$;

-- Adds a version unless the newest one is already the same. Returns its id and the photos that pruning freed.
create or replace function public.record_website_version(p_website_id uuid, p_business_id uuid, p_config jsonb, p_restored_from timestamptz)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_last public.website_versions;
  v_id uuid;
begin
  select * into v_last from public.website_versions v where v.website_id = p_website_id order by v.created_at desc, v.id desc limit 1;
  if v_last.id is not null and v_last.config = p_config then
    return jsonb_build_object('id', v_last.id, 'freed', '[]'::jsonb);
  end if;
  insert into public.website_versions (website_id, business_id, config, published_by, published_by_name, restored_from_at)
    values (p_website_id, p_business_id, p_config, auth.uid(),
            coalesce((select left(btrim(u.raw_user_meta_data ->> 'full_name'), 100) from auth.users u where u.id = auth.uid()), ''),
            p_restored_from)
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'freed', to_jsonb(public.prune_website_versions(p_website_id)));
end; $$;

create or replace function public.check_site_config(p_config jsonb)
returns void language plpgsql immutable set search_path = public as $$
begin
  if p_config is null or jsonb_typeof(p_config) <> 'object' then
    raise exception 'This website could not be read. Please reload the page and try again.' using errcode = '22023';
  end if;
  if octet_length(p_config::text) > 600000 then
    raise exception 'This website is too big to save. Remove some sections or photos.' using errcode = '22023';
  end if;
end; $$;

-- Saves changes without putting them live. Makes the website (not published) when there is none yet.
create or replace function public.save_website_draft(p_business_id uuid, p_config jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  w public.websites;
  v_before text[];
begin
  if p_business_id is null or not public.is_admin(p_business_id) then
    raise exception 'Only the owner or an admin can change the website.' using errcode = '42501';
  end if;
  perform public.check_site_config(p_config);
  select * into w from public.websites x where x.business_id = p_business_id for update;
  if w.id is null then
    insert into public.websites (business_id, config) values (p_business_id, p_config) returning * into w;
    return jsonb_build_object('website_id', w.id, 'has_draft', false, 'freed_images', '[]'::jsonb);
  end if;
  v_before := array(select public.site_image_urls(coalesce(w.draft_config, w.config)));
  -- A draft that matches the live website again is no draft.
  update public.websites x set draft_config = case when p_config = x.config then null else p_config end, updated_at = now()
   where x.id = w.id
   returning * into w;
  return jsonb_build_object('website_id', w.id, 'has_draft', w.draft_config is not null,
                            'freed_images', to_jsonb(public.unused_site_images(w.id, v_before)));
end; $$;

-- Puts the draft live (or the website back online) and keeps a copy in the history.
create or replace function public.publish_website(p_business_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  w public.websites;
  v_before text[];
  v_rec jsonb;
begin
  if p_business_id is null or not public.is_admin(p_business_id) then
    raise exception 'Only the owner or an admin can publish the website.' using errcode = '42501';
  end if;
  select * into w from public.websites x where x.business_id = p_business_id for update;
  if w.id is null then
    raise exception 'Make your website first.' using errcode = '22023';
  end if;
  v_before := array(select public.site_image_urls(w.config));
  update public.websites x
     set config = coalesce(x.draft_config, x.config), draft_config = null, is_published = true, published_at = now(), updated_at = now()
   where x.id = w.id
   returning * into w;
  v_rec := public.record_website_version(w.id, p_business_id, w.config, null);
  return jsonb_build_object('version_id', v_rec ->> 'id',
    'freed_images', to_jsonb(array(select distinct x from unnest(
        array(select jsonb_array_elements_text(v_rec -> 'freed')) || public.unused_site_images(w.id, v_before)) x)));
end; $$;

-- Puts an earlier version back, in the editor and on the website. Unpublished changes are replaced.
-- A website that was taken offline stays offline: it shows this version when it is published again.
create or replace function public.restore_website_version(p_version_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v public.website_versions;
  w public.websites;
  v_before text[];
  v_rec jsonb;
begin
  select * into v from public.website_versions x where x.id = p_version_id;
  if v.id is null or not public.is_admin(v.business_id) then
    raise exception 'Only the owner or an admin can restore the website.' using errcode = '42501';
  end if;
  select * into w from public.websites x where x.id = v.website_id for update;
  v_before := array(select public.site_image_urls(w.config)) || array(select public.site_image_urls(w.draft_config));
  update public.websites x
     set config = v.config, draft_config = null, updated_at = now(),
         published_at = case when x.is_published then now() else x.published_at end
   where x.id = w.id
   returning * into w;
  v_rec := public.record_website_version(w.id, v.business_id, v.config, v.created_at);
  return jsonb_build_object('version_id', v_rec ->> 'id', 'is_published', w.is_published,
    'freed_images', to_jsonb(array(select distinct x from unnest(
        array(select jsonb_array_elements_text(v_rec -> 'freed')) || public.unused_site_images(w.id, v_before)) x)));
end; $$;

-- Turns the private preview link on (always a new link, so any older link stops working) or off.
-- Returns the link's code, or null when it is off.
create or replace function public.set_preview_link(p_business_id uuid, p_on boolean)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_token text;
begin
  if p_business_id is null or not public.is_admin(p_business_id) then
    raise exception 'Only the owner or an admin can share a preview.' using errcode = '42501';
  end if;
  update public.websites
     set preview_token = case when coalesce(p_on, false) then replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') end
   where business_id = p_business_id
   returning preview_token into v_token;
  if not found then
    raise exception 'Make your website first.' using errcode = '22023';
  end if;
  return v_token;
end; $$;

-- What a preview link shows: the draft (or the website when there is no draft) and the items on sale.
-- Null for an unknown or switched-off link.
create or replace function public.get_preview_site(p_token text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'site', coalesce(w.draft_config, w.config),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'description', p.description, 'price', p.price,
                                          'category', p.category, 'image_url', p.image_url) order by p.sort_order, p.created_at)
      from public.products p where p.business_id = w.business_id and p.is_available = true), '[]'::jsonb))
  from public.websites w
  where coalesce(p_token, '') ~ '^[0-9a-f]{64}$' and w.preview_token = p_token
  limit 1;
$$;

do $$
declare f text;
begin
  foreach f in array array['save_website_draft(uuid, jsonb)', 'publish_website(uuid)', 'restore_website_version(uuid)',
                           'set_preview_link(uuid, boolean)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  -- Helpers the functions above use. Nobody calls them directly.
  foreach f in array array['site_image_urls(jsonb)', 'unused_site_images(uuid, text[])', 'prune_website_versions(uuid)',
                           'record_website_version(uuid, uuid, jsonb, timestamptz)', 'check_site_config(jsonb)'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  execute 'revoke execute on function public.get_preview_site(text) from public';
  execute 'grant execute on function public.get_preview_site(text) to anon, authenticated';
end $$;
