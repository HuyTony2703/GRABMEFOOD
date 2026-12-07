-- GRAB-9: owner approved active-admin moderation of hidden content, 2026-12-06.
-- No anonymous/non-admin grant. is_admin() also requires an active identity.
create policy comments_admin_read on public.comments
  for select to authenticated
  using (public.is_admin());
