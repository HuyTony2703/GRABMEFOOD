-- GrabMeFood GRAB-8 — notification event generation and admin send.
-- DRAFT: not applied to Supabase Cloud until the owner approves the specific
-- diff (execution grants, RLS bypass, trigger points) in docs/DATABASE.md.
--
-- Why a migration instead of Spring/Data API orchestration: one Data API call
-- is one HTTP transaction, so a comment reply and its notification cannot be
-- committed atomically from Spring. These narrow triggers/RPC run inside the
-- same transaction as the event. Every function is security definer only
-- because `authenticated` has no insert grant on public.notifications; each one
-- derives the actor from auth.uid() and never accepts recipient/actor from the
-- caller body as proof of permission.
--
-- Catalog event points (restaurant/dish hidden or deleted, dish published) fire
-- from the Catalog write path owned by GRAB-9. Until that path is approved and
-- wired, only the DB behaviour is verifiable on the local replay harness.

-- Insert is granted to nobody directly; only these definer functions write.

-- BR-NOT-07: a reply notifies the parent author, never the replier. Dedup key
-- is the created reply id, so a retried trigger cannot double-send.
create function public.notify_comment_reply()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_author uuid;
begin
  if new.parent_id is null then
    return new;
  end if;

  select c.author_id
    into v_parent_author
    from public.comments c
   where c.id = new.parent_id;

  if v_parent_author is null or v_parent_author = new.author_id then
    return new;
  end if;

  insert into public.notifications
    (recipient_id, kind, message_vi, message_en, target_kind, target_id, dedup_key)
  values
    (v_parent_author, 'comment_reply',
     'Có người vừa trả lời bình luận của bạn.',
     'Someone replied to your comment.',
     'comment', new.id, 'comment_reply:' || new.id)
  on conflict (recipient_id, dedup_key) do nothing;

  return new;
end;
$$;

create trigger comments_notify_reply
  after insert on public.comments
  for each row execute function public.notify_comment_reply();

-- Only an active admin deleting someone else's comment triggers this, and only
-- for a direct delete: when the target row itself is being deleted the comment
-- is a cascade and the saved-target event owns that notification.
create function public.notify_comment_removed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_target_exists boolean;
begin
  if v_actor is null or v_actor = old.author_id or not public.is_admin(v_actor) then
    return old;
  end if;

  v_target_exists := case old.target_kind
    when 'restaurant' then exists (
      select 1 from public.restaurants r where r.id = old.target_id)
    when 'dish' then exists (
      select 1 from public.dishes d where d.id = old.target_id)
    else false
  end;

  if not v_target_exists then
    return old;
  end if;

  insert into public.notifications
    (recipient_id, kind, message_vi, message_en, target_kind, target_id, dedup_key)
  values
    (old.author_id, 'comment_removed_by_admin',
     'Bình luận của bạn đã bị quản trị viên xóa.',
     'An administrator removed your comment.',
     'comment', old.id, 'comment_removed_by_admin:' || old.id)
  on conflict (recipient_id, dedup_key) do nothing;

  return old;
end;
$$;

create trigger comments_notify_removed
  after delete on public.comments
  for each row execute function public.notify_comment_removed();

-- BR-NOT-08/11: two snapshots. The first statement captures who had saved the
-- target at event time; the second re-checks that each still saves it and is
-- active before insert. Distinct owner per event via the unique dedup key.
create function public.notify_saved_target_unavailable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := tg_argv[0];
  v_target uuid;
  v_event timestamptz := now();
  v_recipients uuid[];
begin
  if tg_op = 'DELETE' then
    v_target := old.id;
  else
    v_target := new.id;
    if not (old.is_public and not new.is_public) then
      return new;
    end if;
    v_event := new.updated_at;
  end if;

  select array_agg(distinct c.owner_id)
    into v_recipients
    from public.saved_items si
    join public.collections c on c.id = si.collection_id
   where si.target_kind = v_kind
     and si.target_id = v_target;

  if v_recipients is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;

  insert into public.notifications
    (recipient_id, kind, message_vi, message_en, target_kind, target_id, dedup_key)
  select r.owner_id, 'saved_target_unavailable',
         'Mục bạn đã lưu không còn khả dụng.',
         'An item you saved is no longer available.',
         v_kind, v_target,
         'saved_target_unavailable:' || v_kind || ':' || v_target || ':' || v_event
    from unnest(v_recipients) as r(owner_id)
   where public.is_active(r.owner_id)
     and exists (
       select 1
         from public.saved_items si
         join public.collections c on c.id = si.collection_id
        where c.owner_id = r.owner_id
          and si.target_kind = v_kind
          and si.target_id = v_target)
  on conflict (recipient_id, dedup_key) do nothing;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger restaurants_notify_unavailable
  after update of is_public or delete on public.restaurants
  for each row execute function public.notify_saved_target_unavailable('restaurant');

create trigger dishes_notify_unavailable
  after update of is_public or delete on public.dishes
  for each row execute function public.notify_saved_target_unavailable('dish');

-- BR-NOT-09: only a public dish on a public restaurant notifies savers of that
-- restaurant. Dedup key is the dish id (one event per dish).
create function public.notify_restaurant_new_dish()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipients uuid[];
begin
  if not new.is_public then
    return new;
  end if;
  if not exists (
    select 1 from public.restaurants r
     where r.id = new.restaurant_id and r.is_public
  ) then
    return new;
  end if;

  select array_agg(distinct c.owner_id)
    into v_recipients
    from public.saved_items si
    join public.collections c on c.id = si.collection_id
   where si.target_kind = 'restaurant'
     and si.target_id = new.restaurant_id;

  if v_recipients is null then
    return new;
  end if;

  insert into public.notifications
    (recipient_id, kind, message_vi, message_en, target_kind, target_id, dedup_key)
  select r.owner_id, 'restaurant_new_dish',
         'Quán bạn đã lưu vừa có món mới.',
         'A restaurant you saved has a new dish.',
         'dish', new.id, 'restaurant_new_dish:' || new.id
    from unnest(v_recipients) as r(owner_id)
   where public.is_active(r.owner_id)
     and exists (
       select 1
         from public.saved_items si
         join public.collections c on c.id = si.collection_id
        where c.owner_id = r.owner_id
          and si.target_kind = 'restaurant'
          and si.target_id = new.restaurant_id)
  on conflict (recipient_id, dedup_key) do nothing;

  return new;
end;
$$;

create trigger dishes_notify_new
  after insert on public.dishes
  for each row execute function public.notify_restaurant_new_dish();

-- Admin actions. Actor is auth.uid(); the recipient is explicit for a single
-- send but both entry points verify is_admin() in the database. Messages are
-- the only caller-supplied text and stay within the table's 1..500 bound.
create function public.admin_send_notification(
  p_recipient_user uuid,
  p_message_vi text,
  p_message_en text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_count integer;
begin
  if v_actor is null or not public.is_admin(v_actor) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;
  if p_recipient_user is null then
    raise exception 'RECIPIENT_REQUIRED' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_recipient_user) then
    raise exception 'RECIPIENT_NOT_FOUND' using errcode = '23503';
  end if;

  insert into public.notifications
    (recipient_id, kind, message_vi, message_en, target_kind, target_id, dedup_key)
  values
    (p_recipient_user, 'admin_broadcast', btrim(p_message_vi), btrim(p_message_en),
     null, null, 'admin_send:' || gen_random_uuid());

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create function public.admin_send_broadcast(
  p_message_vi text,
  p_message_en text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_event uuid := gen_random_uuid();
  v_count integer;
begin
  if v_actor is null or not public.is_admin(v_actor) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;

  insert into public.notifications
    (recipient_id, kind, message_vi, message_en, target_kind, target_id, dedup_key)
  select u.id, 'admin_broadcast', btrim(p_message_vi), btrim(p_message_en),
         null, null, 'admin_broadcast:' || v_event
    from auth.users u
   where public.is_active(u.id)
  on conflict (recipient_id, dedup_key) do nothing;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Trigger functions run for the trigger owner; no caller may execute them
-- directly. Admin RPCs are reachable but re-check the actor inside.
revoke all on function public.notify_comment_reply()
  from public, anon, authenticated;
revoke all on function public.notify_comment_removed()
  from public, anon, authenticated;
revoke all on function public.notify_saved_target_unavailable()
  from public, anon, authenticated;
revoke all on function public.notify_restaurant_new_dish()
  from public, anon, authenticated;
revoke all on function public.admin_send_notification(uuid, text, text)
  from public, anon;
revoke all on function public.admin_send_broadcast(text, text)
  from public, anon;

-- Only signed-in users reach the admin RPCs; the body then checks is_admin().
grant execute on function public.admin_send_notification(uuid, text, text)
  to authenticated;
grant execute on function public.admin_send_broadcast(text, text)
  to authenticated;
