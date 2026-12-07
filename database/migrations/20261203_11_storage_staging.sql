-- GRAB-9 DRAFT, not approved for Cloud application.
-- Assumes platform storage.objects.owner_id is text and platform grants/RLS
-- are already enabled. Inspect actual schema/policies before Cloud approval.
-- Bucket names are proposed identifiers; this file creates NO bucket/object.
-- Browser writes private staging with user JWT, never signed upload tokens.
create policy gmf_staging_admin_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id='gmf-staging' and owner_id=auth.uid()::text
    and public.is_active() and public.is_admin()
    and name ~ ('^'||auth.uid()::text||'/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](png|jpg|jpeg)$')
  );

create policy gmf_staging_admin_read on storage.objects
  for select to authenticated
  using (
    bucket_id='gmf-staging' and owner_id=auth.uid()::text
    and public.is_active() and public.is_admin()
    and name ~ ('^'||auth.uid()::text||'/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](png|jpg|jpeg)$')
  );

create policy gmf_staging_admin_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id='gmf-staging' and owner_id=auth.uid()::text
    and public.is_active() and public.is_admin()
    and name ~ ('^'||auth.uid()::text||'/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}[.](png|jpg|jpeg)$')
  );
-- No UPDATE/upsert policy, anon metadata read, or authenticated public write.
-- Publication must be server-controlled and validate the actual bytes.
