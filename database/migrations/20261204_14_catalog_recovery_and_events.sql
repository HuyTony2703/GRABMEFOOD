-- GRAB-9 local DRAFT: reviewed failure recovery and parent-hide fan-out.
-- No automatic release/cancellation of any Auth execution claim.
alter table public.catalog_operations drop constraint catalog_operations_status_check;
alter table public.catalog_operations add constraint catalog_operations_status_check
 check(status in ('pending','partial','complete','cancelled'));
alter table public.catalog_operations add column cancel_requested boolean not null default false;
alter table public.catalog_operations add column cancelled_at timestamptz;
alter table public.catalog_operations add constraint catalog_cancelled_timestamp
 check((status='cancelled')=(cancelled_at is not null));
drop index public.catalog_operation_pending_target;
create unique index catalog_operation_pending_target on public.catalog_operations(kind,target_id)
 where status not in ('complete','cancelled');

create or replace function public.catalog_is_frozen(p_kind text,p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.catalog_operations o where o.action='delete' and o.status<>'cancelled'
   and o.targets @> jsonb_build_array(jsonb_build_object('kind',p_kind,'id',p_id)));
$$;

alter function public.apply_catalog_operation(uuid,uuid) rename to apply_catalog_operation_internal;
alter function public.claim_catalog_operation(uuid) rename to claim_catalog_operation_internal;
revoke all on function public.apply_catalog_operation_internal(uuid,uuid),
 public.claim_catalog_operation_internal(uuid) from public,anon,authenticated,service_role;

create function public.apply_catalog_operation(p_request_id uuid,p_execution_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 perform public.lock_catalog_lifecycle();
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.cancel_requested then raise exception 'CANCELLATION_IN_PROGRESS' using errcode='55006'; end if;
 return public.apply_catalog_operation_internal(p_request_id,p_execution_token);
end $$;
create function public.claim_catalog_operation(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
 if o.status='cancelled' then return to_jsonb(o); end if;
 if o.cancel_requested then raise exception 'CANCELLATION_IN_PROGRESS' using errcode='55006'; end if;
 return public.claim_catalog_operation_internal(p_request_id);
end $$;
create or replace function public.fail_catalog_operation(p_request_id uuid,p_execution_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.status not in ('complete','cancelled') then
   update public.catalog_operations set status='partial' where id=o.id returning * into o;
 end if;
 return public.catalog_operation_view(o);
end $$;

-- Freeze cancellation atomically BEFORE any Storage removal. If an apply has
-- already committed, cancellation refuses to delete its now-attached image.
create function public.prepare_catalog_cancellation(p_request_id uuid,p_execution_token uuid,
 p_executor_quiescent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 if p_executor_quiescent is not true then raise exception 'EXECUTOR_QUIESCENCE_REQUIRED' using errcode='42501'; end if;
 perform public.lock_catalog_lifecycle();
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.db_applied or o.status='complete' then raise exception 'APPLIED_OPERATION_CANNOT_CANCEL' using errcode='23514'; end if;
 if o.asset_id is not null and (public.catalog_asset_referenced(o.asset_key) or not exists(
   select 1 from public.catalog_assets where id=o.asset_id and state in ('reserved','deleting','deleted'))) then
   raise exception 'ASSET_NOT_CANCELLABLE' using errcode='23514'; end if;
 update public.catalog_operations set cancel_requested=true where id=o.id returning * into o;
 update public.catalog_assets set state='deleting' where id=o.asset_id and state='reserved';
 return to_jsonb(o)||jsonb_build_object('cancel_cleanup_keys',
   case when o.asset_key is null then '[]'::jsonb else jsonb_build_array(o.asset_key) end);
end $$;
create function public.finish_catalog_cancellation(p_request_id uuid,p_execution_token uuid,
 p_executor_quiescent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 if p_executor_quiescent is not true then raise exception 'EXECUTOR_QUIESCENCE_REQUIRED' using errcode='42501'; end if;
 perform public.lock_catalog_lifecycle();
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.status='cancelled' then return public.catalog_operation_view(o); end if;
 if o.db_applied or not o.cancel_requested
   or (o.asset_key is not null and public.catalog_asset_referenced(o.asset_key))
   or exists(select 1 from storage.objects where bucket_id='gmf-public' and name=o.asset_key)
   or (o.upload_id is not null and exists(select 1 from storage.objects where bucket_id='gmf-staging'
     and name=o.actor_id||'/'||o.upload_id||'.'||o.extension)) then
   raise exception 'CANCELLATION_CLEANUP_NOT_CONFIRMED' using errcode='23514'; end if;
 update public.catalog_assets set state='deleted' where id=o.asset_id;
 update public.catalog_operations set status='cancelled',cancelled_at=now(),reconciled_at=now() where id=o.id returning * into o;
 -- Original visibility is NOT restored automatically, and cancellation is NOT success.
 return public.catalog_operation_view(o);
end $$;

create or replace function public.notify_saved_target_unavailable() returns trigger
language plpgsql security definer set search_path='' as $$
declare root_kind text:=tg_argv[0]; root_id uuid; base_event timestamptz:=now();
 affected jsonb; item jsonb; item_kind text; item_id uuid; event_time timestamptz; recipients uuid[];
begin
 if tg_op='DELETE' then root_id:=old.id;
 else
   root_id:=new.id;
   if not(old.is_public and not new.is_public) then return new; end if;
   base_event:=new.updated_at;
 end if;
 affected:=jsonb_build_array(jsonb_build_object('kind',root_kind,'id',root_id));
 if root_kind='restaurant' and tg_op='UPDATE' then
   -- Only dishes previously available through this parent become unavailable.
   -- Keep their publication flags intact for BR-LIFE-06.
   select affected||coalesce(jsonb_agg(jsonb_build_object('kind','dish','id',id)),'[]'::jsonb)
     into affected from public.dishes where restaurant_id=root_id and is_public;
 end if;
 for item in select value from jsonb_array_elements(affected) loop
   item_kind:=item->>'kind'; item_id:=(item->>'id')::uuid;
   select coalesce((select created_at from public.catalog_operations where action='delete' and status<>'cancelled'
     and targets @> jsonb_build_array(jsonb_build_object('kind',item_kind,'id',item_id))
     order by created_at limit 1),base_event) into event_time;
   select array_agg(distinct c.owner_id) into recipients from public.saved_items si
    join public.collections c on c.id=si.collection_id where si.target_kind=item_kind and si.target_id=item_id;
   if recipients is not null then
     insert into public.notifications(recipient_id,kind,message_vi,message_en,target_kind,target_id,dedup_key)
     select r.owner_id,'saved_target_unavailable','Mục bạn đã lưu không còn khả dụng.',
      'An item you saved is no longer available.',item_kind,item_id,
      'saved_target_unavailable:'||item_kind||':'||item_id||':'||event_time
     from unnest(recipients) r(owner_id) where public.is_active(r.owner_id) and exists(
      select 1 from public.saved_items si join public.collections c on c.id=si.collection_id
      where c.owner_id=r.owner_id and si.target_kind=item_kind and si.target_id=item_id)
     on conflict(recipient_id,dedup_key) do nothing;
   end if;
 end loop;
 return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function public.prepare_catalog_cancellation(uuid,uuid,boolean),
 public.finish_catalog_cancellation(uuid,uuid,boolean),public.apply_catalog_operation(uuid,uuid),
 public.claim_catalog_operation(uuid) from public,anon,authenticated,service_role;
grant execute on function public.prepare_catalog_cancellation(uuid,uuid,boolean),
 public.finish_catalog_cancellation(uuid,uuid,boolean),public.apply_catalog_operation(uuid,uuid),
 public.claim_catalog_operation(uuid) to service_role;
