-- GRAB-9 local-approved DRAFT. NOT approved/applied on Cloud.
-- Storage names match the policy draft; Cloud naming/config needs its own gate.
create table public.catalog_assets (
 id uuid primary key,
 object_key text not null unique check (object_key ~ '^catalog/[0-9a-f-]{36}\.(png|jpg)$'),
 content_type text not null check (content_type in ('image/png','image/jpeg')),
 state text not null default 'reserved' check (state in ('reserved','ready','deleting','deleted')),
 created_at timestamptz not null default now()
);
create table public.catalog_operations (
 id uuid primary key, actor_id uuid not null, kind text not null
   check(kind in ('restaurant','dish','article','editorial_selection')),
 target_id uuid not null, action text not null check(action in ('publish','delete')),
 upload_id uuid, extension text, asset_id uuid references public.catalog_assets(id),
 asset_key text, targets jsonb not null, cleanup_keys text[] not null default '{}',
 status text not null default 'pending' check(status in ('pending','partial','complete')),
 db_applied boolean not null default false, execution_token uuid,
 created_at timestamptz not null default now(), completed_at timestamptz,
 check ((status='complete') = (completed_at is not null)),
 check ((action='publish' and upload_id is not null and extension in ('png','jpg','jpeg') and asset_id is not null)
     or (action='delete' and upload_id is null and extension is null and asset_id is null))
);
create unique index catalog_operation_pending_target on public.catalog_operations(kind,target_id) where status<>'complete';
create unique index catalog_operation_upload on public.catalog_operations(actor_id,upload_id) where action='publish';
create index catalog_operation_targets on public.catalog_operations using gin(targets);
alter table public.catalog_assets enable row level security;
alter table public.catalog_operations enable row level security;
revoke all on public.catalog_assets,public.catalog_operations from public,anon,authenticated,service_role;
revoke delete on public.restaurants,public.dishes,public.articles,public.editorial_selections from authenticated;

-- Advisory locks alone do not refresh REPEATABLE READ snapshots. Touch a common
-- row so a stale overlapping transaction serialization-fails before reservation.
create table public.catalog_lifecycle_mutex (
 singleton boolean primary key default true check(singleton),
 revision bigint not null default 0
);
insert into public.catalog_lifecycle_mutex(singleton) values(true);
alter table public.catalog_lifecycle_mutex enable row level security;
revoke all on public.catalog_lifecycle_mutex from public,anon,authenticated,service_role;
create function public.lock_catalog_lifecycle() returns void
language plpgsql security definer set search_path='' as $$
begin
 if coalesce(current_setting('role',true),'none') not in ('none','service_role')
   and not coalesce(public.is_admin(),false) then raise exception 'NOT_ADMIN' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtext('public.catalog.lifecycle'));
 update public.catalog_lifecycle_mutex set revision=revision+1 where singleton;
end $$;
revoke all on function public.lock_catalog_lifecycle() from public,anon,authenticated,service_role;
grant execute on function public.lock_catalog_lifecycle() to authenticated,service_role;

create function public.catalog_table(p_kind text) returns text
language plpgsql immutable set search_path='' as $$
begin
 case p_kind when 'restaurant' then return 'restaurants'; when 'dish' then return 'dishes';
 when 'article' then return 'articles'; when 'editorial_selection' then return 'editorial_selections';
 else raise exception 'INVALID_KIND' using errcode='22023'; end case;
end $$;

create function public.catalog_operation_view(p public.catalog_operations) returns jsonb
language sql immutable set search_path='' as $$
 select to_jsonb(p) - 'execution_token' - 'cleanup_keys' - 'targets'
   - case when p.status='complete' then 'unused_private_field' else 'asset_key' end;
$$;

create function public.catalog_is_frozen(p_kind text,p_id uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.catalog_operations o where o.action='delete'
   and o.targets @> jsonb_build_array(jsonb_build_object('kind',p_kind,'id',p_id)));
$$;

create function public.guard_catalog_lifecycle() returns trigger
language plpgsql set search_path='' as $$
declare v_id uuid; v_owner text; v_image_changed boolean;
begin
 perform public.lock_catalog_lifecycle();
 select pg_get_userbyid(c.relowner) into v_owner from pg_class c where c.oid=tg_relid;
 if current_user<>v_owner then
   v_id := case when tg_op='DELETE' then old.id else new.id end;
   if public.catalog_is_frozen(tg_argv[0],v_id) then
     raise exception 'CATALOG_DELETING' using errcode='55006'; end if;
   if tg_op='DELETE' then raise exception 'USE_CATALOG_OPERATION' using errcode='42501'; end if;
   if tg_argv[0]='dish' then
     if public.catalog_is_frozen('restaurant',new.restaurant_id)
       or (tg_op='UPDATE' and public.catalog_is_frozen('restaurant',old.restaurant_id)) then
       raise exception 'PARENT_DELETING' using errcode='55006'; end if;
   end if;
   v_image_changed := tg_op='INSERT' or new.image_key is distinct from old.image_key;
   if v_image_changed and (coalesce(new.image_key,'') like 'catalog/%'
       or (tg_op='UPDATE' and coalesce(old.image_key,'') like 'catalog/%')) then
     raise exception 'USE_VALIDATED_IMAGE_OPERATION' using errcode='42501'; end if;
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;

create function public.guard_catalog_relation() returns trigger
language plpgsql set search_path='' as $$
declare r jsonb; v_owner text;
begin
 perform public.lock_catalog_lifecycle();
 select pg_get_userbyid(c.relowner) into v_owner from pg_class c where c.oid=tg_relid;
 if current_user<>v_owner then
   for r in select x from unnest(array[to_jsonb(old),to_jsonb(new)]) x where x is not null loop
     if (r ? 'restaurant_id' and public.catalog_is_frozen('restaurant',(r->>'restaurant_id')::uuid))
       or (r ? 'selection_id' and public.catalog_is_frozen('editorial_selection',(r->>'selection_id')::uuid))
       or (r ? 'item_id' and public.catalog_is_frozen(r->>'item_kind',(r->>'item_id')::uuid)) then
       raise exception 'CATALOG_DELETING' using errcode='55006'; end if;
   end loop;
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;

do $$
declare k text; t text;
begin
 foreach k in array array['restaurant','dish','article','editorial_selection'] loop
   t:=public.catalog_table(k);
   execute format('alter table public.%I drop constraint %I',t,t||'_image_key_check');
   execute format('alter table public.%I add constraint %I check (image_key is null or image_key in (''pho'',''rice'') or image_key ~ ''^catalog/[0-9a-f-]{36}\.(png|jpg)$'')',t,t||'_image_key_check');
   execute format('create trigger %I before insert or update or delete on public.%I for each row execute function public.guard_catalog_lifecycle(%L)',t||'_lifecycle_guard',t,k);
 end loop;
end $$;
create trigger restaurant_areas_lifecycle_guard before insert or update or delete on public.restaurant_areas
 for each row execute function public.guard_catalog_relation();
create trigger selection_items_lifecycle_guard before insert or update or delete on public.selection_items
 for each row execute function public.guard_catalog_relation();

create function public.catalog_asset_referenced(p_key text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.restaurants where image_key=p_key
   union all select 1 from public.dishes where image_key=p_key
   union all select 1 from public.articles where image_key=p_key
   union all select 1 from public.editorial_selections where image_key=p_key);
$$;

create function public.begin_catalog_operation(p_request_id uuid,p_kind text,p_target uuid,p_action text,
 p_upload_id uuid default null,p_extension text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations; actor uuid:=auth.uid(); t text; old_key text; a uuid;
 snapshot jsonb; keys text[]:='{}'; parent uuid; n integer;
begin
 perform public.lock_catalog_lifecycle();
 perform 1 from public.account_states where user_id=actor for update;
 if actor is null or not public.is_admin(actor) then raise exception 'NOT_ADMIN' using errcode='42501'; end if;
 t:=public.catalog_table(p_kind);
 if p_request_id is null or p_target is null or p_action is null or p_action not in ('publish','delete')
   or (p_action='publish' and (p_upload_id is null or p_extension is null or p_extension not in ('png','jpg','jpeg')))
   or (p_action='delete' and (p_upload_id is not null or p_extension is not null)) then
   raise exception 'INVALID_OPERATION' using errcode='22023'; end if;
 select * into o from public.catalog_operations where id=p_request_id;
 if found then
   if o.actor_id<>actor or o.kind<>p_kind or o.target_id<>p_target or o.action<>p_action
      or o.upload_id is distinct from p_upload_id or o.extension is distinct from p_extension then
     raise exception 'REQUEST_ID_CONFLICT' using errcode='23505'; end if;
   return public.catalog_operation_view(o);
 end if;
 if public.catalog_is_frozen(p_kind,p_target) then raise exception 'CATALOG_DELETING' using errcode='55006'; end if;
 execute format('select image_key from public.%I where id=$1 for update',t) into old_key using p_target;
 get diagnostics n=row_count;
 if n<>1 then raise exception 'TARGET_NOT_FOUND' using errcode='P0002'; end if;
 snapshot:=jsonb_build_array(jsonb_build_object('kind',p_kind,'id',p_target));
 if p_kind='dish' then
   select restaurant_id into parent from public.dishes where id=p_target;
   if public.catalog_is_frozen('restaurant',parent) then raise exception 'PARENT_DELETING' using errcode='55006'; end if;
 end if;
 if p_action='delete' and p_kind='restaurant' then
   select snapshot||coalesce(jsonb_agg(jsonb_build_object('kind','dish','id',id)),'[]'::jsonb),
     coalesce(array_agg(image_key) filter(where image_key like 'catalog/%'),'{}'::text[])
     into snapshot,keys from public.dishes where restaurant_id=p_target;
 end if;
 if old_key like 'catalog/%' then keys:=array_append(keys,old_key); end if;
 if exists(select 1 from public.catalog_operations x where x.status not in ('complete','cancelled')
   and exists(select 1 from jsonb_array_elements(snapshot) v where x.targets @> jsonb_build_array(v))) then
   raise exception 'TARGET_BUSY' using errcode='23505'; end if;
 if p_action='publish' then
   a:=gen_random_uuid();
   insert into public.catalog_assets(id,object_key,content_type)
    values(a,'catalog/'||a||case when p_extension='png' then '.png' else '.jpg' end,
      case when p_extension='png' then 'image/png' else 'image/jpeg' end);
 end if;
 insert into public.catalog_operations(id,actor_id,kind,target_id,action,upload_id,extension,asset_id,asset_key,targets,cleanup_keys)
 values(p_request_id,actor,p_kind,p_target,p_action,p_upload_id,p_extension,a,
   (select object_key from public.catalog_assets where id=a),snapshot,keys) returning * into o;
 if p_action='delete' then
   execute format('update public.%I set is_public=false where id=$1',t) using p_target;
 end if;
 return public.catalog_operation_view(o);
end $$;

create function public.get_catalog_operation(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 if not public.is_admin() then raise exception 'NOT_ADMIN' using errcode='42501'; end if;
 select * into o from public.catalog_operations where id=p_request_id and actor_id=auth.uid();
 if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
 return public.catalog_operation_view(o);
end $$;

create function public.claim_catalog_operation(p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
 if o.status='complete' then return to_jsonb(o); end if;
 if o.execution_token is not null then raise exception 'EXECUTION_UNCONFIRMED' using errcode='55P03'; end if;
 update public.catalog_operations set execution_token=gen_random_uuid() where id=p_request_id returning * into o;
 return to_jsonb(o);
end $$;

create function public.apply_catalog_operation(p_request_id uuid,p_execution_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations; t text; keys text[]; key text; n integer;
begin
 perform public.lock_catalog_lifecycle();
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.db_applied then return to_jsonb(o); end if;
 perform 1 from public.account_states where user_id=o.actor_id for update;
 if not public.is_admin(o.actor_id) then raise exception 'ACTOR_NO_LONGER_ADMIN' using errcode='42501'; end if;
 t:=public.catalog_table(o.kind);
 if o.action='publish' then
   if public.catalog_is_frozen(o.kind,o.target_id) then raise exception 'CATALOG_DELETING' using errcode='55006'; end if;
   if not exists(select 1 from storage.objects s join public.catalog_assets a on a.id=o.asset_id
     where s.bucket_id='gmf-public' and s.name=a.object_key
     and s.metadata->>'mimetype'=a.content_type and (s.metadata->>'size')::bigint between 1 and 5242880) then
     raise exception 'UPLOAD_NOT_CONFIRMED' using errcode='23514'; end if;
   execute format('update public.%I set image_key=$1 where id=$2',t) using o.asset_key,o.target_id;
   get diagnostics n=row_count;
   if n<>1 then raise exception 'TARGET_NOT_FOUND' using errcode='P0002'; end if;
   update public.catalog_assets set state='ready' where id=o.asset_id;
 else
   delete from public.selection_items si where exists(select 1 from jsonb_array_elements(o.targets) v
     where v->>'kind'=si.item_kind and (v->>'id')::uuid=si.item_id);
   execute format('delete from public.%I where id=$1',t) using o.target_id;
 end if;
 select coalesce(array_agg(distinct candidate),'{}') into keys from unnest(o.cleanup_keys) candidate
  where not public.catalog_asset_referenced(candidate)
    and exists(select 1 from public.catalog_assets where object_key=candidate and state='ready');
 foreach key in array keys loop
   update public.catalog_assets set state='deleting' where object_key=key;
 end loop;
 update public.catalog_operations set db_applied=true,cleanup_keys=keys where id=o.id returning * into o;
 return to_jsonb(o);
end $$;

create function public.finish_catalog_operation(p_request_id uuid,p_execution_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 perform public.lock_catalog_lifecycle();
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.status='complete' then return public.catalog_operation_view(o); end if;
 if not o.db_applied or exists(select 1 from storage.objects where bucket_id='gmf-public' and name=any(o.cleanup_keys))
   or (o.action='publish' and exists(select 1 from storage.objects where bucket_id='gmf-staging'
     and name=o.actor_id||'/'||o.upload_id||'.'||o.extension)) then
   raise exception 'CLEANUP_NOT_CONFIRMED' using errcode='23514'; end if;
 update public.catalog_assets set state='deleted' where object_key=any(o.cleanup_keys);
 update public.catalog_operations set status='complete',completed_at=now() where id=o.id returning * into o;
 return public.catalog_operation_view(o);
end $$;

create function public.fail_catalog_operation(p_request_id uuid,p_execution_token uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare o public.catalog_operations;
begin
 select * into o from public.catalog_operations where id=p_request_id for update;
 if not found or o.execution_token is null or o.execution_token is distinct from p_execution_token then
   raise exception 'EXECUTOR_REQUIRED' using errcode='42501'; end if;
 if o.status<>'complete' then
   update public.catalog_operations set status='partial' where id=o.id returning * into o;
 end if;
 return public.catalog_operation_view(o);
end $$;

-- Reserve hide and later delete are one unavailable event, even across transactions.
create or replace function public.notify_saved_target_unavailable() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_kind text:=tg_argv[0]; v_target uuid; v_event timestamptz:=now(); v_recipients uuid[];
begin
 if tg_op='DELETE' then v_target:=old.id;
 else
   v_target:=new.id;
   if not(old.is_public and not new.is_public) then return new; end if;
   v_event:=new.updated_at;
 end if;
 select coalesce((select created_at from public.catalog_operations where action='delete'
   and targets @> jsonb_build_array(jsonb_build_object('kind',v_kind,'id',v_target))
   order by created_at limit 1),v_event) into v_event;
 select array_agg(distinct c.owner_id) into v_recipients from public.saved_items si
 join public.collections c on c.id=si.collection_id where si.target_kind=v_kind and si.target_id=v_target;
 if v_recipients is not null then
   insert into public.notifications(recipient_id,kind,message_vi,message_en,target_kind,target_id,dedup_key)
   select r.owner_id,'saved_target_unavailable','Mục bạn đã lưu không còn khả dụng.',
    'An item you saved is no longer available.',v_kind,v_target,
    'saved_target_unavailable:'||v_kind||':'||v_target||':'||v_event
   from unnest(v_recipients) r(owner_id) where public.is_active(r.owner_id) and exists(
    select 1 from public.saved_items si join public.collections c on c.id=si.collection_id
    where c.owner_id=r.owner_id and si.target_kind=v_kind and si.target_id=v_target)
   on conflict(recipient_id,dedup_key) do nothing;
 end if;
 return case when tg_op='DELETE' then old else new end;
end $$;

revoke all on function public.catalog_table(text),public.catalog_operation_view(public.catalog_operations),
 public.catalog_asset_referenced(text),public.catalog_is_frozen(text,uuid),
 public.guard_catalog_lifecycle(),public.guard_catalog_relation(),
 public.begin_catalog_operation(uuid,text,uuid,text,uuid,text),public.get_catalog_operation(uuid),
 public.claim_catalog_operation(uuid),public.apply_catalog_operation(uuid,uuid),
 public.finish_catalog_operation(uuid,uuid),public.fail_catalog_operation(uuid,uuid)
 from public,anon,authenticated,service_role;
grant execute on function public.catalog_is_frozen(text,uuid) to authenticated;
grant execute on function public.begin_catalog_operation(uuid,text,uuid,text,uuid,text),
 public.get_catalog_operation(uuid) to authenticated;
grant execute on function public.claim_catalog_operation(uuid),public.apply_catalog_operation(uuid,uuid),
 public.finish_catalog_operation(uuid,uuid),public.fail_catalog_operation(uuid,uuid) to service_role;
