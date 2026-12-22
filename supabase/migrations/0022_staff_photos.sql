-- Staff photos move to their own private bucket. Until now they were saved in the public 'business-media'
-- bucket with the website's pictures, where anyone who had a photo's exact link could open it.
--
-- Who can do what with the files in 'staff-photos':
--   team members (owner, admins, staff) : open the photos of their own business, through short-lived links.
--   owner/admins                        : upload, replace and delete them.
--   visitors, guardians, other businesses: nothing.
-- Files are stored as <business id>/<random id>.<jpg|webp>, and people.photo_path names the file.
--
-- Photos saved before this change keep their old link in people.photo_url, and it keeps working until the photo is
-- replaced. No new link can be saved there. The old files stay in 'business-media': nothing here deletes them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('staff-photos', 'staff-photos', false, 1048576, array['image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- The business a staff photo belongs to, or null if the file name is not one the app makes.
create or replace function public.staff_photo_business(p_name text)
returns uuid language sql immutable set search_path = public as $$
  select case
    when p_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|webp)$'
    then split_part(p_name, '/', 1)::uuid end;
$$;
-- Used inside the storage rules below, which run as the signed-in user.
revoke execute on function public.staff_photo_business(text) from public, anon;
grant execute on function public.staff_photo_business(text) to authenticated;

drop policy if exists staff_photos_select on storage.objects;
drop policy if exists staff_photos_insert on storage.objects;
drop policy if exists staff_photos_update on storage.objects;
drop policy if exists staff_photos_delete on storage.objects;
create policy staff_photos_select on storage.objects for select to authenticated
  using (bucket_id = 'staff-photos' and public.is_member(public.staff_photo_business(name)));
create policy staff_photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'staff-photos' and public.is_admin(public.staff_photo_business(name)));
-- Replacing a file in place (and moving it) stays inside the same business's folder.
create policy staff_photos_update on storage.objects for update to authenticated
  using (bucket_id = 'staff-photos' and public.is_admin(public.staff_photo_business(name)))
  with check (bucket_id = 'staff-photos' and public.is_admin(public.staff_photo_business(name)));
create policy staff_photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'staff-photos' and public.is_admin(public.staff_photo_business(name)));

-- Which private file is a staff member's photo. It must sit in the folder of the person's own business.
-- (coalesce: a file name the app does not make gives null, and a check that is null would pass.)
alter table public.people add column if not exists photo_path text;
alter table public.people drop constraint if exists people_photo_path_check;
alter table public.people add constraint people_photo_path_check
  check (photo_path is null or (kind = 'staff' and coalesce(public.staff_photo_business(photo_path) = business_id, false)));

-- The old public link can be kept or cleared, but never set again: new photos go to the private bucket.
create or replace function public.people_no_public_photo() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.photo_url is not null and (tg_op = 'INSERT' or new.photo_url is distinct from old.photo_url) then
    raise exception 'Staff photos are now stored privately. Please choose the photo again.' using errcode = '23514';
  end if;
  return new;
end; $$;
revoke all on function public.people_no_public_photo() from public, anon, authenticated;
drop trigger if exists people_no_public_photo on public.people;
create trigger people_no_public_photo before insert or update of photo_url on public.people
  for each row execute function public.people_no_public_photo();
