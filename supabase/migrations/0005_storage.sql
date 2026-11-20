-- NIRMAAN step 5: image storage bucket + upload rules.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-media', 'business-media', true, 2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "business_media_select" on storage.objects;
drop policy if exists "business_media_insert" on storage.objects;
drop policy if exists "business_media_update" on storage.objects;
drop policy if exists "business_media_delete" on storage.objects;

-- Files live in a folder named after the business id: <business_id>/<file>.
-- Only owners/admins of that business can add, change, list or remove files in it.
-- (Anyone can VIEW a file if they have its link, because the bucket is public.)
create policy "business_media_select" on storage.objects for select to authenticated
using (
  bucket_id = 'business-media'
  and case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
       then public.is_admin(((storage.foldername(name))[1])::uuid) else false end
);

create policy "business_media_insert" on storage.objects for insert to authenticated
with check (
  bucket_id = 'business-media'
  and case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
       then public.is_admin(((storage.foldername(name))[1])::uuid) else false end
);

create policy "business_media_update" on storage.objects for update to authenticated
using (
  bucket_id = 'business-media'
  and case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
       then public.is_admin(((storage.foldername(name))[1])::uuid) else false end
);

create policy "business_media_delete" on storage.objects for delete to authenticated
using (
  bucket_id = 'business-media'
  and case when (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
       then public.is_admin(((storage.foldername(name))[1])::uuid) else false end
);