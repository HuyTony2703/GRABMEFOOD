-- GrabMeFood GRAB-5 — grants, RLS and policies.
-- DRAFT: not applied to Supabase Cloud until the owner approves the gate in
-- docs/DATABASE.md.
-- Default is deny: RLS is enabled on every table and only the surfaces below
-- are granted. Re-asserted revokes override Supabase's default privileges.

create function public.content_is_available(p_kind text, p_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select case p_kind
    when 'restaurant' then exists (
      select 1
        from public.restaurants r
       where r.id = p_id
         and r.is_public
    )
    when 'dish' then exists (
      select 1
        from public.dishes d
        join public.restaurants r on r.id = d.restaurant_id
       where d.id = p_id
         and d.is_public
         and r.is_public
    )
    else false
  end;
$$;

revoke all on function public.content_is_available(text, uuid) from public;
grant execute on function public.content_is_available(text, uuid)
  to anon, authenticated;

-- Tables are not readable/writable until the grants below say so.
revoke all on table
  public.areas,
  public.restaurants,
  public.dishes,
  public.restaurant_areas,
  public.articles,
  public.editorial_selections,
  public.selection_items,
  public.collections,
  public.saved_items,
  public.comments,
  public.notifications,
  public.account_states
from anon, authenticated;

-- Future tables/functions created by the migration role stay closed by default.
alter default privileges in schema public
  revoke all on tables from anon, authenticated;
alter default privileges in schema public
  revoke all on functions from anon, authenticated;

-- Anonymous visitor: read public catalog and comments on public targets only.
grant select on table
  public.areas,
  public.restaurants,
  public.dishes,
  public.restaurant_areas,
  public.articles,
  public.editorial_selections,
  public.selection_items,
  public.comments
to anon;

-- Signed-in user: public reads plus owner-scoped surfaces. RLS narrows rows.
grant select on table
  public.areas,
  public.restaurants,
  public.dishes,
  public.restaurant_areas,
  public.articles,
  public.editorial_selections,
  public.selection_items,
  public.comments,
  public.collections,
  public.saved_items,
  public.notifications
to authenticated;

-- Admin catalog writes still need an active admin via policy is_admin().
grant insert, update, delete on table
  public.areas,
  public.restaurants,
  public.dishes,
  public.restaurant_areas,
  public.articles,
  public.editorial_selections,
  public.selection_items
to authenticated;

grant insert (owner_id, kind, name) on public.collections to authenticated;
grant update (name) on public.collections to authenticated;
grant delete on public.collections to authenticated;

grant insert (collection_id, target_kind, target_id) on public.saved_items
  to authenticated;
grant delete on public.saved_items to authenticated;

grant insert (author_id, target_kind, target_id, parent_id, body)
  on public.comments to authenticated;
grant update (body) on public.comments to authenticated;
grant delete on public.comments to authenticated;

grant update (read_at) on public.notifications to authenticated;

alter table public.areas enable row level security;
alter table public.restaurants enable row level security;
alter table public.dishes enable row level security;
alter table public.restaurant_areas enable row level security;
alter table public.articles enable row level security;
alter table public.editorial_selections enable row level security;
alter table public.selection_items enable row level security;
alter table public.collections enable row level security;
alter table public.saved_items enable row level security;
alter table public.comments enable row level security;
alter table public.notifications enable row level security;
alter table public.account_states enable row level security;

-- Catalog: public read.
create policy areas_read on public.areas
  for select to anon, authenticated
  using (true);

create policy restaurants_read on public.restaurants
  for select to anon, authenticated
  using (is_public);

create policy dishes_read on public.dishes
  for select to anon, authenticated
  using (
    is_public
    and exists (
      select 1 from public.restaurants r
       where r.id = restaurant_id and r.is_public
    )
  );

create policy restaurant_areas_read on public.restaurant_areas
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.restaurants r
       where r.id = restaurant_id and r.is_public
    )
  );

create policy articles_read on public.articles
  for select to anon, authenticated
  using (is_public);

create policy editorial_selections_read on public.editorial_selections
  for select to anon, authenticated
  using (is_public);

create policy selection_items_read on public.selection_items
  for select to anon, authenticated
  using (
    exists (
      select 1 from public.editorial_selections s
       where s.id = selection_id and s.is_public
    )
    and public.content_is_available(item_kind, item_id)
  );

-- Catalog: admin writes (and admin read of hidden rows).
create policy areas_admin on public.areas
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy restaurants_admin on public.restaurants
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy dishes_admin on public.dishes
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy restaurant_areas_admin on public.restaurant_areas
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy articles_admin on public.articles
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy editorial_selections_admin on public.editorial_selections
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy selection_items_admin on public.selection_items
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Collection: strictly owner-scoped, locked users are denied.
create policy collections_owner on public.collections
  for all to authenticated
  using (owner_id = auth.uid() and public.is_active())
  with check (owner_id = auth.uid() and public.is_active());

create policy saved_items_owner_read on public.saved_items
  for select to authenticated
  using (
    exists (
      select 1 from public.collections c
       where c.id = collection_id
         and c.owner_id = auth.uid()
         and public.is_active()
    )
  );

create policy saved_items_owner_insert on public.saved_items
  for insert to authenticated
  with check (
    exists (
      select 1 from public.collections c
       where c.id = collection_id
         and c.owner_id = auth.uid()
         and public.is_active()
    )
    and public.content_is_available(target_kind, target_id)
  );

create policy saved_items_owner_delete on public.saved_items
  for delete to authenticated
  using (
    exists (
      select 1 from public.collections c
       where c.id = collection_id
         and c.owner_id = auth.uid()
         and public.is_active()
    )
  );

-- Comments: readable on public targets; authors can act only while active.
create policy comments_public_read on public.comments
  for select to anon, authenticated
  using (public.content_is_available(target_kind, target_id));

create policy comments_author_read on public.comments
  for select to authenticated
  using (author_id = auth.uid() and public.is_active());

create policy comments_author_insert on public.comments
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.is_active()
    and public.content_is_available(target_kind, target_id)
  );

create policy comments_author_update on public.comments
  for update to authenticated
  using (author_id = auth.uid() and public.is_active())
  with check (author_id = auth.uid() and public.is_active());

create policy comments_author_delete on public.comments
  for delete to authenticated
  using (author_id = auth.uid() and public.is_active());

create policy comments_admin_delete on public.comments
  for delete to authenticated
  using (public.is_admin());

-- Notification: recipient only; only read_at is writable.
create policy notifications_recipient_read on public.notifications
  for select to authenticated
  using (recipient_id = auth.uid() and public.is_active());

create policy notifications_recipient_update on public.notifications
  for update to authenticated
  using (recipient_id = auth.uid() and public.is_active())
  with check (recipient_id = auth.uid() and public.is_active());

-- account_states intentionally has RLS enabled and no policy: direct access is
-- denied to anon/authenticated. Admin changes go through
-- public.admin_set_account_state(); bootstrap is an approved ops action.
