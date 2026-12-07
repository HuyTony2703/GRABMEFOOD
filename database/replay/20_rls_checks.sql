-- LOCAL REPLAY RLS CHECKS ONLY. Runs in the disposable PostgreSQL harness with
-- the stub auth.uid() reading request.jwt.claim.sub. This proves the policy
-- expressions behave as designed for simulated callers; it does NOT prove
-- Supabase Cloud Auth/PostgREST behaviour or token handling.

\set ON_ERROR_STOP on

-- Seed: two restaurants (one hidden), dishes, collections, comments, notices.
-- Reset fixtures from earlier local suites so this file can run after them.
delete from public.notifications;
delete from public.comments;
delete from public.saved_items;
delete from public.collections;
delete from public.dishes;
delete from public.restaurants;
delete from public.account_states where not is_admin;

insert into auth.users (id) values
  ('aaaaaaaa-0000-0000-0000-000000000001'),
  ('bbbbbbbb-0000-0000-0000-000000000002'),
  ('cccccccc-0000-0000-0000-000000000003'),
  ('dddddddd-0000-0000-0000-000000000004');

insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values
  ('11111111-1111-1111-1111-1111111111a1', 'quan-public', 'QuÃ¡n cÃ´ng khai', 'Public place',
   'Äá»‹a chá»‰ 1', true, now()),
  ('11111111-1111-1111-1111-1111111111a2', 'quan-an', 'QuÃ¡n bá»‹ áº©n', 'Hidden place',
   'Äá»‹a chá»‰ 2', false, null);

insert into public.dishes (id, restaurant_id, name_vi, name_en, is_public, published_at)
values
  ('22222222-2222-2222-2222-2222222222b1', '11111111-1111-1111-1111-1111111111a1',
   'MÃ³n public', 'Public dish', true, now()),
  ('22222222-2222-2222-2222-2222222222b2', '11111111-1111-1111-1111-1111111111a2',
   'MÃ³n thuá»™c quÃ¡n áº©n', 'Dish under hidden place', true, now()),
  ('22222222-2222-2222-2222-2222222222b3', '11111111-1111-1111-1111-1111111111a1',
   'MÃ³n bá»‹ áº©n', 'Hidden dish', false, null);

insert into public.collections (id, owner_id, kind, name)
values
  ('33333333-3333-3333-3333-3333333333c1', 'aaaaaaaa-0000-0000-0000-000000000001',
   'restaurant', 'Bá»™ cá»§a A'),
  ('33333333-3333-3333-3333-3333333333c2', 'bbbbbbbb-0000-0000-0000-000000000002',
   'restaurant', 'Bá»™ cá»§a B');

insert into public.saved_items (collection_id, target_kind, target_id)
values ('33333333-3333-3333-3333-3333333333c2', 'restaurant',
        '11111111-1111-1111-1111-1111111111a1');

insert into public.comments (id, author_id, target_kind, target_id, body)
values
  ('44444444-4444-4444-4444-4444444444d1', 'bbbbbbbb-0000-0000-0000-000000000002',
   'restaurant', '11111111-1111-1111-1111-1111111111a1', 'B bÃ¬nh luáº­n quÃ¡n public'),
  ('44444444-4444-4444-4444-4444444444d2', 'bbbbbbbb-0000-0000-0000-000000000002',
   'restaurant', '11111111-1111-1111-1111-1111111111a2', 'B bÃ¬nh luáº­n quÃ¡n áº©n');

insert into public.notifications (id, recipient_id, kind, message_vi, message_en, dedup_key)
values
  ('66666666-6666-6666-6666-6666666666e1', 'aaaaaaaa-0000-0000-0000-000000000001',
   'comment_reply', 'A cÃ³ tráº£ lá»i', 'A has a reply', 'reply:1'),
  ('66666666-6666-6666-6666-6666666666e2', 'bbbbbbbb-0000-0000-0000-000000000002',
   'comment_reply', 'B cÃ³ tráº£ lá»i', 'B has a reply', 'reply:1'),
  ('66666666-6666-6666-6666-6666666666e3', 'cccccccc-0000-0000-0000-000000000003',
   'comment_reply', 'C cÃ³ tráº£ lá»i', 'C has a reply', 'reply:1');

insert into public.account_states (user_id, is_admin, is_locked, locked_at)
values
  ('dddddddd-0000-0000-0000-000000000004', true, false, null),
  ('cccccccc-0000-0000-0000-000000000003', false, true, now());

-- Anonymous: public rows only.
set role anon;
do $$
declare n integer;
begin
  select count(*) into n from public.restaurants;
  if n <> 1 then raise exception 'anon saw % restaurants, expected 1', n; end if;

  select count(*) into n from public.dishes;
  if n <> 1 then raise exception 'anon saw % dishes, expected 1', n; end if;

  select count(*) into n from public.comments;
  if n <> 1 then raise exception 'anon saw % comments, expected 1', n; end if;

  begin
    perform 1 from public.collections limit 1;
    raise exception 'anon could read collections';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;

-- User A: own collection only, cannot touch B, cannot save hidden targets.
set role authenticated;
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.collections;
  if n <> 1 then raise exception 'A saw % collections, expected 1', n; end if;

  select count(*) into n from public.saved_items;
  if n <> 0 then raise exception 'A saw % saved items, expected 0', n; end if;

  select count(*) into n from public.notifications;
  if n <> 1 then raise exception 'A saw % notifications, expected 1', n; end if;

  update public.notifications set read_at = now()
   where id = '66666666-6666-6666-6666-6666666666e1';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'A could not mark own notification read'; end if;

  update public.notifications set read_at = now()
   where id = '66666666-6666-6666-6666-6666666666e2';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'A changed B notification'; end if;

  update public.collections set name = 'hijack'
   where id = '33333333-3333-3333-3333-3333333333c2';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'A updated B collection'; end if;

  delete from public.collections
   where id = '33333333-3333-3333-3333-3333333333c2';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'A deleted B collection'; end if;

  begin
    insert into public.collections (owner_id, kind, name)
    values ('bbbbbbbb-0000-0000-0000-000000000002', 'restaurant', 'Giáº£ máº¡o');
    raise exception 'A created a collection owned by B';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.saved_items (collection_id, target_kind, target_id)
    values ('33333333-3333-3333-3333-3333333333c2', 'restaurant',
            '11111111-1111-1111-1111-1111111111a1');
    raise exception 'A inserted into B collection';
  exception when insufficient_privilege then null;
  end;

  insert into public.saved_items (collection_id, target_kind, target_id)
  values ('33333333-3333-3333-3333-3333333333c1', 'restaurant',
          '11111111-1111-1111-1111-1111111111a1');

  begin
    insert into public.saved_items (collection_id, target_kind, target_id)
    values ('33333333-3333-3333-3333-3333333333c1', 'restaurant',
            '11111111-1111-1111-1111-1111111111a2');
    raise exception 'A saved a hidden restaurant';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.comments (author_id, target_kind, target_id, body)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'restaurant',
            '11111111-1111-1111-1111-1111111111a2', 'BÃ¬nh luáº­n vÃ o quÃ¡n áº©n');
    raise exception 'A commented on a hidden target';
  exception when insufficient_privilege then null;
  end;

  insert into public.comments (author_id, target_kind, target_id, body)
  values ('aaaaaaaa-0000-0000-0000-000000000001', 'restaurant',
          '11111111-1111-1111-1111-1111111111a1', 'A bÃ¬nh luáº­n');

  update public.comments set body = 'sá»­a lá»i ngÆ°á»i khÃ¡c'
   where id = '44444444-4444-4444-4444-4444444444d1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'A edited B comment'; end if;

  delete from public.comments
   where id = '44444444-4444-4444-4444-4444444444d1';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'A deleted B comment'; end if;

  update public.comments set body = 'A tá»± sá»­a'
   where author_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'A could not edit own comment'; end if;

  select count(*) into n from public.comments;
  if n <> 2 then raise exception 'A saw % comments, expected 2', n; end if;
end;
$$;

-- User B: sees B collection and own comment even on a hidden target.
set request.jwt.claim.sub = 'bbbbbbbb-0000-0000-0000-000000000002';
do $$
declare n integer;
begin
  select count(*) into n from public.collections;
  if n <> 1 then raise exception 'B saw % collections, expected 1', n; end if;

  select count(*) into n from public.saved_items;
  if n <> 1 then raise exception 'B saw % saved items, expected 1', n; end if;

  select count(*) into n from public.comments;
  if n <> 3 then raise exception 'B saw % comments, expected 3', n; end if;

  delete from public.comments
   where author_id = 'aaaaaaaa-0000-0000-0000-000000000001';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'B deleted A comment'; end if;
end;
$$;

-- Locked user C: public read still works; private/comment writes do not.
set request.jwt.claim.sub = 'cccccccc-0000-0000-0000-000000000003';
do $$
declare n integer;
begin
  select count(*) into n from public.restaurants;
  if n <> 1 then raise exception 'locked C saw % restaurants, expected 1', n; end if;

  select count(*) into n from public.notifications;
  if n <> 0 then raise exception 'locked C saw notifications'; end if;

  begin
    insert into public.collections (owner_id, kind, name)
    values ('cccccccc-0000-0000-0000-000000000003', 'restaurant', 'Bá»™ C');
    raise exception 'locked C created a collection';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.comments (author_id, target_kind, target_id, body)
    values ('cccccccc-0000-0000-0000-000000000003', 'restaurant',
            '11111111-1111-1111-1111-1111111111a1', 'C bÃ¬nh luáº­n');
    raise exception 'locked C commented';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Admin D: hidden reads, admin delete, no direct account_state writes, no self-lock.
set request.jwt.claim.sub = 'dddddddd-0000-0000-0000-000000000004';
do $$
declare n integer;
begin
  select count(*) into n from public.restaurants;
  if n <> 2 then raise exception 'admin saw % restaurants, expected 2', n; end if;

  delete from public.comments
   where id = '44444444-4444-4444-4444-4444444444d1';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'admin could not delete another user comment'; end if;

  begin
    update public.account_states set is_admin = false
     where user_id = 'dddddddd-0000-0000-0000-000000000004';
    raise exception 'admin wrote account_states directly';
  exception when insufficient_privilege then null;
  end;

  begin
    perform public.begin_account_operation(
      '96000000-0000-0000-0000-000000000001',
      'dddddddd-0000-0000-0000-000000000004', 'lock');
    raise exception 'admin locked own account';
  exception when insufficient_privilege then null;
  end;

  perform public.begin_account_operation(
    '96000000-0000-0000-0000-000000000002',
    'aaaaaaaa-0000-0000-0000-000000000001', 'lock');
end;
$$;

-- A is now locked: cannot write, still reads public content.
set request.jwt.claim.sub = 'aaaaaaaa-0000-0000-0000-000000000001';
do $$
declare n integer;
begin
  select count(*) into n from public.restaurants;
  if n <> 1 then raise exception 'locked A lost public read'; end if;

  begin
    insert into public.collections (owner_id, kind, name)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'restaurant', 'Bá»™ má»›i');
    raise exception 'locked A created a collection';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into public.notifications (recipient_id, kind, message_vi, message_en, dedup_key)
    values ('aaaaaaaa-0000-0000-0000-000000000001', 'admin_broadcast',
            'tá»± gá»­i', 'self', 'self:1');
    raise exception 'user inserted a notification';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
reset request.jwt.claim.sub;

select 'local rls checks passed' as result;
