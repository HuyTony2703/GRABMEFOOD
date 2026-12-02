-- LOCAL REPLAY CHECKS ONLY. Runs after the stub and all migrations in a
-- disposable PostgreSQL. Proves DDL, grants and DB triggers; does NOT prove
-- Auth/RLS for real users (auth.uid() is null in this harness).

\set ON_ERROR_STOP on

do $$
begin
  if has_table_privilege('anon', 'public.account_states', 'select') then
    raise exception 'anon must not read account_states';
  end if;
  if has_table_privilege('anon', 'public.collections', 'select') then
    raise exception 'anon must not read collections';
  end if;
  if has_table_privilege('anon', 'public.notifications', 'select') then
    raise exception 'anon must not read notifications';
  end if;
  if not has_table_privilege('anon', 'public.restaurants', 'select') then
    raise exception 'anon must read public catalog surface';
  end if;
  if has_table_privilege('authenticated', 'public.account_states', 'update') then
    raise exception 'authenticated must not update account_states directly';
  end if;
  if has_column_privilege('authenticated', 'public.comments', 'author_id', 'update') then
    raise exception 'authenticated must not update comment author_id';
  end if;
  if has_column_privilege('authenticated', 'public.comments', 'target_id', 'update') then
    raise exception 'authenticated must not update comment target';
  end if;
  if not has_column_privilege('authenticated', 'public.comments', 'body', 'update') then
    raise exception 'authenticated must be able to edit own comment body';
  end if;
  if has_column_privilege('authenticated', 'public.notifications', 'message_vi', 'update') then
    raise exception 'authenticated must only update read_at on notifications';
  end if;
  if has_function_privilege('anon', 'public.is_admin(uuid)', 'execute') then
    raise exception 'anon must not execute is_admin';
  end if;
  if has_function_privilege('anon', 'public.admin_set_account_state(uuid,boolean,boolean)', 'execute') then
    raise exception 'anon must not execute admin RPC';
  end if;
  if not has_function_privilege('authenticated', 'public.content_is_available(text,uuid)', 'execute') then
    raise exception 'authenticated must execute content_is_available';
  end if;
end;
$$;

-- One public restaurant, one dish, and a marker that must survive deletion.
insert into auth.users (id) values
  ('00000000-0000-0000-0000-00000000000a'),
  ('00000000-0000-0000-0000-00000000000b'),
  ('00000000-0000-0000-0000-00000000000c');

insert into public.restaurants (id, slug, name_vi, name_en, address, is_public, published_at)
values ('11111111-1111-1111-1111-111111111111', 'quan-a', 'Quán A', 'Place A', 'Địa chỉ A', true, now());

insert into public.dishes (id, restaurant_id, name_vi, name_en, is_public, published_at)
values ('22222222-2222-2222-2222-222222222222',
        '11111111-1111-1111-1111-111111111111', 'Món A', 'Dish A', true, now());

insert into public.collections (id, owner_id, kind, name)
values ('33333333-3333-3333-3333-333333333333',
        '00000000-0000-0000-0000-00000000000a', 'dish', 'Món đã lưu');

insert into public.saved_items (collection_id, target_kind, target_id)
values ('33333333-3333-3333-3333-333333333333', 'dish',
        '22222222-2222-2222-2222-222222222222');

-- Replies are one level only.
insert into public.comments (id, author_id, target_kind, target_id, body)
values ('44444444-4444-4444-4444-444444444444',
        '00000000-0000-0000-0000-00000000000b',
        'restaurant', '11111111-1111-1111-1111-111111111111', 'Bình luận gốc');

insert into public.comments (id, author_id, target_kind, target_id, parent_id, body)
values ('55555555-5555-5555-5555-555555555555',
        '00000000-0000-0000-0000-00000000000c',
        'restaurant', '11111111-1111-1111-1111-111111111111',
        '44444444-4444-4444-4444-444444444444', 'Trả lời');

do $$
begin
  begin
    insert into public.comments (author_id, target_kind, target_id, parent_id, body)
    values ('00000000-0000-0000-0000-00000000000b',
            'restaurant', '11111111-1111-1111-1111-111111111111',
            '55555555-5555-5555-5555-555555555555', 'Trả lời lồng cấp hai');
    raise exception 'nested reply was accepted';
  exception
    when check_violation then null;
  end;
end;
$$;

-- Last active admin cannot be demoted or deleted.
insert into public.account_states (user_id, is_admin, is_locked, locked_at)
values ('00000000-0000-0000-0000-00000000000a', true, false, null);

do $$
begin
  begin
    update public.account_states
       set is_admin = false
     where user_id = '00000000-0000-0000-0000-00000000000a';
    raise exception 'last admin was demoted';
  exception
    when check_violation then null;
  end;

  begin
    delete from public.account_states
     where user_id = '00000000-0000-0000-0000-00000000000a';
    raise exception 'last admin was deleted';
  exception
    when check_violation then null;
  end;
end;
$$;

-- A second active admin allows the first to be demoted.
insert into public.account_states (user_id, is_admin, is_locked, locked_at)
values ('00000000-0000-0000-0000-00000000000b', true, false, null);

update public.account_states
   set is_admin = false
 where user_id = '00000000-0000-0000-0000-00000000000a';

do $$
begin
  if exists (
    select 1 from public.account_states
     where user_id = '00000000-0000-0000-0000-00000000000a' and is_admin
  ) then
    raise exception 'admin demotion with a remaining admin did not apply';
  end if;
end;
$$;

-- No caller in this stub: the admin RPC refuses.
do $$
begin
  begin
    perform public.admin_set_account_state(
      '00000000-0000-0000-0000-00000000000c', true, false);
    raise exception 'admin RPC accepted an anonymous caller';
  exception
    when insufficient_privilege then null;
  end;
end;
$$;

-- Deleting the dish deletes its comments but keeps the private marker.
insert into public.comments (author_id, target_kind, target_id, body)
values ('00000000-0000-0000-0000-00000000000a', 'dish',
        '22222222-2222-2222-2222-222222222222', 'Bình luận món');

delete from public.dishes where id = '22222222-2222-2222-2222-222222222222';

do $$
begin
  if exists (
    select 1 from public.comments
     where target_kind = 'dish'
       and target_id = '22222222-2222-2222-2222-222222222222'
  ) then
    raise exception 'dish comments survived deletion';
  end if;
  if not exists (
    select 1 from public.saved_items
     where collection_id = '33333333-3333-3333-3333-333333333333'
       and target_id = '22222222-2222-2222-2222-222222222222'
  ) then
    raise exception 'saved marker was lost when the dish was deleted';
  end if;
end;
$$;

select 'local replay checks passed' as result;
