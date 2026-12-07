-- GRAB-9 DRAFT. Owner approved local design/rights; NOT approved for Cloud.
-- No Auth mutation is performed by these functions. Spring must execute Auth
-- Admin and Storage cleanup before requesting completion.
create table public.account_operations (
  id uuid primary key,
  actor_id uuid not null,
  target_id uuid not null,
  action text not null check (action in ('lock','unlock','delete')),
  status text not null default 'pending' check (status in ('pending','partial','complete')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  execution_token uuid,
  check ((status = 'complete') = (completed_at is not null))
);
create unique index account_operations_pending_target
  on public.account_operations(target_id) where status <> 'complete';
create index account_operations_retention
  on public.account_operations(completed_at) where status = 'complete';
alter table public.account_operations enable row level security;
revoke all on public.account_operations from public, anon, authenticated, service_role;

-- Public RPCs must not disclose the server execution capability.
create type public.account_operation_view as (
  id uuid, actor_id uuid, target_id uuid, action text, status text,
  created_at timestamptz, completed_at timestamptz
);

-- A browser can reserve an authorized command but cannot unfreeze a user.
revoke all on function public.admin_set_account_state(uuid,boolean,boolean)
  from authenticated;

create function public.begin_account_operation(p_request_id uuid, p_target uuid, p_action text)
returns public.account_operation_view
language plpgsql security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  receipt public.account_operations;
begin
  perform pg_advisory_xact_lock(hashtext('public.account_states.admin_guard'));
  -- Lock the caller's state too: under REPEATABLE READ a concurrently frozen
  -- caller must serialize-fail rather than authorize from an old snapshot.
  perform 1 from public.account_states where user_id=actor for update;
  if actor is null or not public.is_active(actor) or not public.is_admin(actor) then
    raise exception 'NOT_ADMIN' using errcode='42501';
  end if;
  if p_request_id is null or p_target is null or p_action is null
     or p_action not in ('lock','unlock','delete') then
    raise exception 'INVALID_OPERATION' using errcode='22023';
  end if;
  if actor = p_target then
    raise exception 'CANNOT_CHANGE_OWN_ACCOUNT_STATE' using errcode='42501';
  end if;
  select * into receipt from public.account_operations where id=p_request_id;
  if found then
    if receipt.actor_id <> actor or receipt.target_id <> p_target or receipt.action <> p_action then
      raise exception 'REQUEST_ID_CONFLICT' using errcode='23505';
    end if;
    return (receipt.id,receipt.actor_id,receipt.target_id,receipt.action,receipt.status,
      receipt.created_at,receipt.completed_at)::public.account_operation_view;
  end if;
  if not exists (select 1 from auth.users where id=p_target) then
    raise exception 'TARGET_NOT_FOUND' using errcode='P0002';
  end if;
  -- The existing protect_last_admin trigger uses this same advisory lock.
  -- Even unlock stays frozen until Auth unban has been confirmed.
  insert into public.account_states(user_id,is_locked,locked_at)
    values(p_target,true,now())
    on conflict(user_id) do update
      set is_locked=true,locked_at=coalesce(public.account_states.locked_at,now());
  insert into public.account_operations(id,actor_id,target_id,action)
    values(p_request_id,actor,p_target,p_action) returning * into receipt;
  return (receipt.id,receipt.actor_id,receipt.target_id,receipt.action,receipt.status,
    receipt.created_at,receipt.completed_at)::public.account_operation_view;
end;
$$;

create function public.claim_account_operation(p_request_id uuid)
returns public.account_operations
language plpgsql security definer set search_path = ''
as $$
declare receipt public.account_operations;
begin
  select * into receipt from public.account_operations where id=p_request_id for update;
  if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
  if receipt.status='complete' then return receipt; end if;
  if receipt.execution_token is not null then
    raise exception 'OPERATION_EXECUTION_UNCONFIRMED' using errcode='55P03';
  end if;
  update public.account_operations set execution_token=gen_random_uuid()
    where id=p_request_id returning * into receipt;
  return receipt;
end;
$$;

create function public.complete_account_operation(p_request_id uuid, p_execution_token uuid)
returns public.account_operations
language plpgsql security definer set search_path = ''
as $$
declare receipt public.account_operations;
begin
  perform pg_advisory_xact_lock(hashtext('public.account_states.admin_guard'));
  select * into receipt from public.account_operations where id=p_request_id for update;
  if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
  if receipt.status='complete' then return receipt; end if;
  if p_execution_token is null or receipt.execution_token is distinct from p_execution_token then
    raise exception 'INVALID_EXECUTION_TOKEN' using errcode='42501';
  end if;
  if receipt.action='delete' then
    if exists(select 1 from auth.users where id=receipt.target_id)
       or exists(select 1 from public.collections where owner_id=receipt.target_id)
       or exists(select 1 from public.comments where author_id=receipt.target_id)
       or exists(select 1 from public.notifications where recipient_id=receipt.target_id) then
      raise exception 'DELETE_NOT_CONFIRMED' using errcode='23514';
    end if;
  elsif receipt.action='lock' then
    if not exists(select 1 from auth.users where id=receipt.target_id and banned_until > now()) then
      raise exception 'AUTH_BAN_NOT_CONFIRMED' using errcode='23514';
    end if;
  else
    if not exists(select 1 from auth.users where id=receipt.target_id
        and (banned_until is null or banned_until <= now())) then
      raise exception 'AUTH_UNBAN_NOT_CONFIRMED' using errcode='23514';
    end if;
    update public.account_states set is_locked=false,locked_at=null
      where user_id=receipt.target_id;
    if not found then raise exception 'STATE_NOT_FOUND' using errcode='23514'; end if;
  end if;
  update public.account_operations set status='complete',completed_at=now()
    where id=p_request_id returning * into receipt;
  return receipt;
end;
$$;

create function public.fail_account_operation(p_request_id uuid, p_execution_token uuid)
returns public.account_operations
language plpgsql security definer set search_path = ''
as $$
declare receipt public.account_operations;
begin
  select * into receipt from public.account_operations where id=p_request_id for update;
  if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
  if receipt.status='complete' then return receipt; end if;
  if receipt.execution_token is distinct from p_execution_token then
    raise exception 'INVALID_EXECUTION_TOKEN' using errcode='42501';
  end if;
  update public.account_operations set status='partial'
    where id=p_request_id and status <> 'complete' returning * into receipt;
  if not found then
    select * into receipt from public.account_operations where id=p_request_id;
    if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
  end if;
  return receipt;
end;
$$;

create function public.get_account_operation(p_request_id uuid)
returns public.account_operation_view
language plpgsql security definer set search_path = ''
as $$
declare receipt public.account_operations;
begin
  if not public.is_active() or not public.is_admin() then
    raise exception 'NOT_ADMIN' using errcode='42501';
  end if;
  select * into receipt from public.account_operations
    where id=p_request_id and actor_id=auth.uid();
  if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
  return (receipt.id,receipt.actor_id,receipt.target_id,receipt.action,receipt.status,
    receipt.created_at,receipt.completed_at)::public.account_operation_view;
end;
$$;

create function public.purge_completed_account_operations()
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare removed bigint;
begin
  delete from public.account_operations
    where status='complete' and completed_at < now()-interval '30 days';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.begin_account_operation(uuid,uuid,text) from public,anon,authenticated,service_role;
revoke all on function public.get_account_operation(uuid) from public,anon,authenticated,service_role;
revoke all on function public.claim_account_operation(uuid) from public,anon,authenticated,service_role;
revoke all on function public.complete_account_operation(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.fail_account_operation(uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.purge_completed_account_operations() from public,anon,authenticated,service_role;
grant execute on function public.begin_account_operation(uuid,uuid,text) to authenticated;
grant execute on function public.get_account_operation(uuid) to authenticated;
grant execute on function public.claim_account_operation(uuid) to service_role;
grant execute on function public.complete_account_operation(uuid,uuid) to service_role;
grant execute on function public.fail_account_operation(uuid,uuid) to service_role;
grant execute on function public.purge_completed_account_operations() to service_role;
