-- LOCAL REPLAY CHECKS ONLY for GRAB-8 notification events. Runs after the
-- migrations and the earlier RLS suite. Proves trigger/RPC behaviour with the
-- stub auth.uid(); it does NOT prove Supabase Cloud Auth/Realtime.
--
-- Fixtures are created here and the suite is disposable; nothing is applied to
-- a real project.

\set ON_ERROR_STOP on

delete from public.notifications;

insert into auth.users (id) values
  ('eeeeeeee-0000-0000-0000-000000000001'),
  ('ffffffff-0000-0000-0000-000000000002'),
  ('abababab-0000-0000-0000-000000000003')
on conflict (id) do nothing;

insert into public.account_states (user_id, is_admin, is_locked, locked_at)
values ('abababab-0000-0000-0000-000000000003', true, false, null)
on conflict (user_id) do update set is_admin = excluded.is_admin,
  is_locked = excluded.is_locked, locked_at = excluded.locked_at;

insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values ('77777777-7777-7777-7777-777777777777', 'quan-thong-bao',
        'Quán thông báo', 'Notice place', 'Địa chỉ', true, now());

insert into public.dishes (id, restaurant_id, name_vi, name_en, is_public, published_at)
values ('88888888-8888-8888-8888-888888888888',
        '77777777-7777-7777-7777-777777777777', 'Món cũ', 'Old dish', true, now());

insert into public.collections (id, owner_id, kind, name)
values ('99999999-9999-9999-9999-999999999991',
        'eeeeeeee-0000-0000-0000-000000000001', 'restaurant', 'Bộ E'),
       ('99999999-9999-9999-9999-999999999992',
        'eeeeeeee-0000-0000-0000-000000000001', 'restaurant', 'Bộ E 2');

insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999991', 'restaurant',
        '77777777-7777-7777-7777-777777777777');

insert into public.comments (id, author_id, target_kind, target_id, body)
values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1',
        'eeeeeeee-0000-0000-0000-000000000001', 'restaurant',
        '77777777-7777-7777-7777-777777777777', 'Bình luận gốc của E');

-- Second public restaurant saved by E and F, plus a locked owner (user C from
-- the RLS suite) whose saved item must never receive an event notification.
insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values ('77777777-7777-7777-7777-777777777778', 'quan-thong-bao-2',
        'Quán thông báo 2', 'Notice place 2', 'Địa chỉ', true, now()),
       ('77777777-7777-7777-7777-777777777779', 'quan-an-thong-bao',
        'Quán ẩn', 'Hidden place', 'Địa chỉ', false, null);

insert into public.account_states (user_id, is_admin, is_locked, locked_at)
values ('cccccccc-0000-0000-0000-000000000003', false, true, now())
on conflict (user_id) do update set is_admin = false, is_locked = true,
  locked_at = excluded.locked_at;

insert into public.collections (id, owner_id, kind, name)
values ('99999999-9999-9999-9999-999999999993',
        'ffffffff-0000-0000-0000-000000000002', 'restaurant', 'Bộ F'),
       ('99999999-9999-9999-9999-999999999994',
        'cccccccc-0000-0000-0000-000000000003', 'restaurant', 'Bộ C');

insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999991', 'restaurant',
        '77777777-7777-7777-7777-777777777778'),
       ('99999999-9999-9999-9999-999999999993', 'restaurant',
        '77777777-7777-7777-7777-777777777778'),
       ('99999999-9999-9999-9999-999999999994', 'restaurant',
        '77777777-7777-7777-7777-777777777778');

-- F replies to E: E is notified, F is not.
set role authenticated;
set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
insert into public.comments (author_id, target_kind, target_id, parent_id, body)
values ('ffffffff-0000-0000-0000-000000000002', 'restaurant',
        '77777777-7777-7777-7777-777777777777',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'F trả lời E');
do $$
declare n integer;
begin
  select count(*) into n from public.notifications;
  if n <> 0 then raise exception 'replier saw or received a notification'; end if;
end;
$$;

-- E replies to own comment: no self-notification.
set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
insert into public.comments (author_id, target_kind, target_id, parent_id, body)
values ('eeeeeeee-0000-0000-0000-000000000001', 'restaurant',
        '77777777-7777-7777-7777-777777777777',
        'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', 'E tự trả lời');
do $$
declare n integer;
begin
  select count(*) into n from public.notifications;
  if n <> 1 then raise exception 'expected one reply notice, saw %', n; end if;
  if not exists (
    select 1 from public.notifications
     where recipient_id = 'eeeeeeee-0000-0000-0000-000000000001'
       and kind = 'comment_reply'
       and target_kind = 'comment'
  ) then
    raise exception 'reply notice missing or malformed';
  end if;
end;
$$;

-- Admin hides the saved restaurant: E gets one saved-target notice.
set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
update public.restaurants set is_public = false
 where id = '77777777-7777-7777-7777-777777777777';
update public.restaurants set is_public = true, published_at = now()
 where id = '77777777-7777-7777-7777-777777777777';

-- E saved the restaurant again under a second collection before the next
-- event; the same event must still produce a single row.
set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999992', 'restaurant',
        '77777777-7777-7777-7777-777777777777');

-- New public dish notifies both savers once each.
set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
insert into public.dishes (id, restaurant_id, name_vi, name_en, is_public, published_at)
values ('88888888-8888-8888-8888-888888888889',
        '77777777-7777-7777-7777-777777777777', 'Món mới', 'New dish', true, now());

-- Hidden dish does not notify.
insert into public.dishes (id, restaurant_id, name_vi, name_en, is_public)
values ('88888888-8888-8888-8888-888888888890',
        '77777777-7777-7777-7777-777777777777', 'Món ẩn', 'Hidden dish', false);

set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable';
  if n <> 1 then raise exception 'expected 1 saved-target notice, saw %', n; end if;

  select count(*) into n from public.notifications
   where kind = 'restaurant_new_dish' and target_id = '88888888-8888-8888-8888-888888888889';
  if n <> 1 then raise exception 'expected 1 new-dish notice, saw %', n; end if;

  select count(*) into n from public.notifications
   where kind = 'restaurant_new_dish' and target_id = '88888888-8888-8888-8888-888888888890';
  if n <> 0 then raise exception 'hidden dish notified'; end if;
end;
$$;

-- A normal user cannot call the admin RPCs or trigger functions directly.
set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
begin
  begin
    perform public.admin_send_broadcast('x', 'y');
    raise exception 'non-admin broadcast was accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.admin_send_notification(
      'eeeeeeee-0000-0000-0000-000000000001', 'x', 'y');
    raise exception 'non-admin single send was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Admin broadcast reaches active users only; the locked user C from the RLS
-- suite (if present) stays untouched.
set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
do $$
declare v_inserted integer;
begin
  v_inserted := public.admin_send_broadcast('Thông báo hệ thống', 'System notice');
  if v_inserted < 1 then raise exception 'broadcast inserted nothing'; end if;
end;
$$;

set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications;
  if n <> 0 then raise exception 'locked user received a broadcast'; end if;
end;
$$;

set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications where kind = 'admin_broadcast';
  if n <> 1 then raise exception 'active user did not receive exactly one broadcast'; end if;
end;
$$;

-- New dish on the second restaurant notifies both active savers once each.
-- A public dish on a hidden restaurant notifies nobody.
set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
insert into public.dishes (id, restaurant_id, name_vi, name_en, is_public, published_at)
values ('88888888-8888-8888-8888-888888888891',
        '77777777-7777-7777-7777-777777777778', 'Món mới 2', 'New dish 2', true, now()),
       ('88888888-8888-8888-8888-888888888892',
        '77777777-7777-7777-7777-777777777779', 'Món quán ẩn', 'Hidden place dish', true, now());

set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'restaurant_new_dish'
     and target_id = '88888888-8888-8888-8888-888888888891';
  if n <> 1 then raise exception 'saved owner E saw % new-dish notices, expected 1', n; end if;
end;
$$;

set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'restaurant_new_dish'
     and target_id = '88888888-8888-8888-8888-888888888891';
  if n <> 1 then raise exception 'saved owner F saw % new-dish notices, expected 1', n; end if;
  select count(*) into n from public.notifications
   where kind = 'restaurant_new_dish'
     and target_id = '88888888-8888-8888-8888-888888888892';
  if n <> 0 then raise exception 'hidden restaurant dish notified'; end if;
end;
$$;

-- Hiding the second restaurant notifies both active savers exactly once and
-- skips the locked saver C, who still has her saved item.
set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
update public.restaurants set is_public = false
 where id = '77777777-7777-7777-7777-777777777778';

set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable'
     and target_id = '77777777-7777-7777-7777-777777777778';
  if n <> 1 then raise exception 'E saw % saved-target notices, expected 1', n; end if;
end;
$$;

set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable'
     and target_id = '77777777-7777-7777-7777-777777777778';
  if n <> 1 then raise exception 'F saw % saved-target notices, expected 1', n; end if;
end;
$$;

set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications;
  if n <> 0 then raise exception 'locked saver C received an event notification'; end if;
end;
$$;

-- Admin deleting someone else's comment notifies the author with the comment
-- target, while deleting their own comment does not.
set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
declare v_id uuid;
begin
  insert into public.comments (author_id, target_kind, target_id, body)
  values ('ffffffff-0000-0000-0000-000000000002', 'restaurant',
          '77777777-7777-7777-7777-777777777777', 'Bình luận của F')
  returning id into v_id;
  perform set_config('gmf.removed_comment', v_id::text, false);
end;
$$;

set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
delete from public.comments
 where id = current_setting('gmf.removed_comment')::uuid;
do $$
declare v_id uuid;
begin
  insert into public.comments (author_id, target_kind, target_id, body)
  values ('abababab-0000-0000-0000-000000000003', 'restaurant',
          '77777777-7777-7777-7777-777777777777', 'Bình luận của admin')
  returning id into v_id;
  perform set_config('gmf.admin_comment', v_id::text, false);
end;
$$;
delete from public.comments
 where id = current_setting('gmf.admin_comment')::uuid;

set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'comment_removed_by_admin'
     and target_id = current_setting('gmf.removed_comment')::uuid;
  if n <> 1 then raise exception 'F saw % admin-removal notices, expected 1', n; end if;
end;
$$;

set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'comment_removed_by_admin';
  if n <> 0 then raise exception 'admin was notified for deleting own comment'; end if;
end;
$$;

-- Admin single send reaches only the explicit recipient; an unknown recipient
-- is rejected by the database, not silently accepted.
do $$
declare v_inserted integer;
begin
  v_inserted := public.admin_send_notification(
    'ffffffff-0000-0000-0000-000000000002', 'Thông báo riêng', 'Direct notice');
  if v_inserted <> 1 then raise exception 'single send inserted % rows, expected 1', v_inserted; end if;
  begin
    perform public.admin_send_notification(
      '00000000-0000-0000-0000-0000000000ff', 'x', 'y');
    raise exception 'single send accepted an unknown recipient';
  exception when foreign_key_violation then null;
  end;
end;
$$;

set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications where kind = 'admin_broadcast';
  if n <> 2 then raise exception 'F saw % admin messages, expected broadcast plus one', n; end if;
end;
$$;

set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications where kind = 'admin_broadcast';
  if n <> 1 then raise exception 'E received another user''s direct message'; end if;
end;
$$;

-- Multi-collection dedup: one owner saving the same target in two collections
-- still receives a single notice for one event.
reset role;
insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values ('77777777-7777-7777-7777-77777777777a', 'quan-nhieu-bo',
        'Quán nhiều bộ', 'Multi-collection place', 'Địa chỉ', true, now());

set role authenticated;
set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999991', 'restaurant',
        '77777777-7777-7777-7777-77777777777a'),
       ('99999999-9999-9999-9999-999999999992', 'restaurant',
        '77777777-7777-7777-7777-77777777777a');

set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
update public.restaurants set is_public = false
 where id = '77777777-7777-7777-7777-77777777777a';

set request.jwt.claim.sub = 'eeeeeeee-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable'
     and target_id = '77777777-7777-7777-7777-77777777777a';
  if n <> 1 then raise exception 'multi-collection owner saw % notices, expected 1', n; end if;
end;
$$;

-- Unsaving before the event means no notice; re-saving before the event still
-- yields exactly one. Neither flow replays a past event.
reset role;
insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values ('77777777-7777-7777-7777-77777777777b', 'quan-bo-luu',
        'Quán bỏ lưu', 'Unsaved place', 'Địa chỉ', true, now()),
       ('77777777-7777-7777-7777-77777777777c', 'quan-luu-lai',
        'Quán lưu lại', 'Re-saved place', 'Địa chỉ', true, now());

set role authenticated;
set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999993', 'restaurant',
        '77777777-7777-7777-7777-77777777777b'),
       ('99999999-9999-9999-9999-999999999993', 'restaurant',
        '77777777-7777-7777-7777-77777777777c');
delete from public.saved_items
 where collection_id = '99999999-9999-9999-9999-999999999993'
   and target_kind = 'restaurant'
   and target_id = '77777777-7777-7777-7777-77777777777b';
delete from public.saved_items
 where collection_id = '99999999-9999-9999-9999-999999999993'
   and target_kind = 'restaurant'
   and target_id = '77777777-7777-7777-7777-77777777777c';
insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999993', 'restaurant',
        '77777777-7777-7777-7777-77777777777c');

set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
update public.restaurants set is_public = false
 where id in ('77777777-7777-7777-7777-77777777777b',
              '77777777-7777-7777-7777-77777777777c');

set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable'
     and target_id = '77777777-7777-7777-7777-77777777777b';
  if n <> 0 then raise exception 'unsaved owner was notified'; end if;
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable'
     and target_id = '77777777-7777-7777-7777-77777777777c';
  if n <> 1 then raise exception 're-saved owner saw % notices, expected 1', n; end if;
end;
$$;

-- A rejected reply leaves no notification behind: the trigger and the comment
-- share the same statement, so the failure rolls both back.
do $$
declare v_before integer;
begin
  select count(*) into v_before from public.notifications;
  begin
    insert into public.comments (author_id, target_kind, target_id, parent_id, body)
    values ('ffffffff-0000-0000-0000-000000000002', 'restaurant',
            '77777777-7777-7777-7777-777777777777',
            'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1', repeat('x', 2001));
    raise exception 'over-long reply was accepted';
  exception when check_violation then null;
  end;
  if (select count(*) from public.notifications) <> v_before then
    raise exception 'failed reply left a notification';
  end if;
end;
$$;

-- Deleting a restaurant removes its comments through the Catalog cleanup
-- trigger; the author must not get an admin-removal notice for that cascade,
-- only the saved-target notice. The actor is the admin to prove the guard.
reset role;
insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values ('77777777-7777-7777-7777-77777777777d', 'quan-bi-xoa',
        'Quán bị xóa', 'Deleted place', 'Địa chỉ', true, now());

set role authenticated;
set request.jwt.claim.sub = 'ffffffff-0000-0000-0000-000000000002';
insert into public.saved_items (collection_id, target_kind, target_id)
values ('99999999-9999-9999-9999-999999999993', 'restaurant',
        '77777777-7777-7777-7777-77777777777d');
do $$
declare v_id uuid;
begin
  insert into public.comments (author_id, target_kind, target_id, body)
  values ('ffffffff-0000-0000-0000-000000000002', 'restaurant',
          '77777777-7777-7777-7777-77777777777d', 'Bình luận trên quán bị xóa')
  returning id into v_id;
  perform set_config('gmf.deleted_target_comment', v_id::text, false);
end;
$$;

reset role;
set request.jwt.claim.sub = 'abababab-0000-0000-0000-000000000003';
delete from public.restaurants
 where id = '77777777-7777-7777-7777-77777777777d';

do $$
declare n integer;
begin
  select count(*) into n from public.notifications
   where kind = 'comment_removed_by_admin'
     and target_id = current_setting('gmf.deleted_target_comment')::uuid;
  if n <> 0 then raise exception 'target deletion sent an admin-removal notice'; end if;
  select count(*) into n from public.notifications
   where kind = 'saved_target_unavailable'
     and target_id = '77777777-7777-7777-7777-77777777777d';
  if n <> 1 then raise exception 'target deletion sent % saved-target notices, expected 1', n; end if;
end;
$$;

reset role;
reset request.jwt.claim.sub;

-- Realtime publication: the draft migration adds notifications; without it the
-- bell/inbox subscription receives no change signal.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime'
       and schemaname = 'public'
       and tablename = 'notifications'
  ) then
    raise exception 'notifications missing from supabase_realtime publication';
  end if;
end;
$$;

-- Grants: trigger functions are not callable; admin RPCs are granted but
-- re-check the actor inside.
do $$
begin
  if has_function_privilege('authenticated', 'public.notify_comment_reply()', 'execute') then
    raise exception 'authenticated can execute the reply trigger function';
  end if;
  if has_function_privilege('authenticated', 'public.notify_saved_target_unavailable()', 'execute') then
    raise exception 'authenticated can execute the saved-target trigger function';
  end if;
  if has_function_privilege('anon', 'public.admin_send_broadcast(text,text)', 'execute') then
    raise exception 'anon can execute broadcast';
  end if;
  if not has_function_privilege('authenticated', 'public.admin_send_broadcast(text,text)', 'execute') then
    raise exception 'authenticated is missing admin RPC execute';
  end if;
end;
$$;

select 'local notification event checks passed' as result;
