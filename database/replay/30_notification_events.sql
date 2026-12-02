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

reset role;
reset request.jwt.claim.sub;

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
