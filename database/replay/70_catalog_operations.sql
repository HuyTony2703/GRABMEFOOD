-- LOCAL ONLY: claims and Storage metadata fixture, not HTTP/Cloud acceptance.
begin;
insert into auth.users(id) values
 ('97000000-0000-0000-0000-000000000001'),
 ('97000000-0000-0000-0000-000000000002');
insert into public.account_states(user_id,is_admin) values
 ('97000000-0000-0000-0000-000000000001',true);
insert into public.restaurants(id,slug,name_vi,name_en,address,is_public,published_at) values
 ('97000000-0000-0000-0000-000000000003','catalog-ops-local','Test','Test','Test',true,now());
insert into public.dishes(id,restaurant_id,name_vi,name_en,is_public,published_at) values
 ('97000000-0000-0000-0000-000000000004','97000000-0000-0000-0000-000000000003','Dish','Dish',true,now());
select set_config('request.jwt.claim.sub','97000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$
declare op jsonb;
begin
  op := public.begin_catalog_operation('97000000-0000-0000-0000-000000000010','restaurant',
    '97000000-0000-0000-0000-000000000003','publish','97000000-0000-0000-0000-000000000020','png');
  if op->>'status' <> 'pending' or op ? 'execution_token' or op ? 'cleanup_keys' then
    raise exception 'Incorrect public receipt';
  end if;
  if has_table_privilege('authenticated','public.catalog_assets','insert')
    or has_function_privilege('authenticated','public.apply_catalog_operation(uuid,uuid)','execute')
    or has_table_privilege('authenticated','public.restaurants','delete') then
    raise exception 'Client can bypass lifecycle';
  end if;
  perform public.begin_catalog_operation('97000000-0000-0000-0000-000000000010','restaurant',
    '97000000-0000-0000-0000-000000000003','publish','97000000-0000-0000-0000-000000000020','png');
  begin
    perform public.begin_catalog_operation('97000000-0000-0000-0000-000000000010','dish',
      '97000000-0000-0000-0000-000000000004','delete',null,null);
    raise exception 'Request binding changed';
  exception when unique_violation then null; end;
  begin
    update public.restaurants set image_key='catalog/97000000-0000-0000-0000-000000000099.png'
      where id='97000000-0000-0000-0000-000000000003';
    raise exception 'Client attached an unvalidated asset';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
select set_config('test.catalog_token',(public.claim_catalog_operation(
 '97000000-0000-0000-0000-000000000010')->>'execution_token'),true);
do $$
begin
  begin
    perform public.apply_catalog_operation('97000000-0000-0000-0000-000000000010',current_setting('test.catalog_token')::uuid);
    raise exception 'Missing Storage upload attached';
  exception when check_violation then null; end;
end $$;
insert into storage.objects(bucket_id,name,metadata)
 select 'gmf-public',asset_key,'{"mimetype":"image/png","size":100}'::jsonb from public.catalog_operations
 where id='97000000-0000-0000-0000-000000000010';
select public.apply_catalog_operation('97000000-0000-0000-0000-000000000010',current_setting('test.catalog_token')::uuid);
insert into storage.objects(bucket_id,name,owner_id) values
 ('gmf-staging','97000000-0000-0000-0000-000000000001/97000000-0000-0000-0000-000000000020.png',
  '97000000-0000-0000-0000-000000000001');
do $$
begin
 begin
  perform public.finish_catalog_operation('97000000-0000-0000-0000-000000000010',current_setting('test.catalog_token')::uuid);
  raise exception 'Publish complete before private staging cleanup';
 exception when check_violation then null; end;
 begin
  perform public.apply_catalog_operation('97000000-0000-0000-0000-000000000010','00000000-0000-0000-0000-000000000000');
  raise exception 'Wrong executor attached image';
 exception when insufficient_privilege then null; end;
end $$;
delete from storage.objects where bucket_id='gmf-staging'
 and name='97000000-0000-0000-0000-000000000001/97000000-0000-0000-0000-000000000020.png';
select public.finish_catalog_operation('97000000-0000-0000-0000-000000000010',current_setting('test.catalog_token')::uuid);
do $$
begin
 if not exists(select 1 from public.restaurants where id='97000000-0000-0000-0000-000000000003' and image_key like 'catalog/%')
 then raise exception 'Validated image did not attach'; end if;
end $$;
-- A shared image on a different Catalog record must not be cleaned with this dish.
insert into public.articles(id,slug,title_vi,title_en,image_key)
 select '97000000-0000-0000-0000-000000000040','shared-image-local','Test','Test',asset_key
 from public.catalog_operations where id='97000000-0000-0000-0000-000000000010';
insert into public.dishes(id,restaurant_id,name_vi,name_en,image_key)
 select '97000000-0000-0000-0000-000000000005','97000000-0000-0000-0000-000000000003','Shared','Shared',asset_key
 from public.catalog_operations where id='97000000-0000-0000-0000-000000000010';
set local role authenticated;
select public.begin_catalog_operation('97000000-0000-0000-0000-000000000012','dish',
 '97000000-0000-0000-0000-000000000005','delete',null,null);
reset role;
select set_config('test.shared_token',(public.claim_catalog_operation(
 '97000000-0000-0000-0000-000000000012')->>'execution_token'),true);
select public.apply_catalog_operation('97000000-0000-0000-0000-000000000012',current_setting('test.shared_token')::uuid);
do $$
begin
 if (select cardinality(cleanup_keys) from public.catalog_operations where id='97000000-0000-0000-0000-000000000012')<>0
 then raise exception 'Shared image was selected for deletion'; end if;
end $$;
select public.finish_catalog_operation('97000000-0000-0000-0000-000000000012',current_setting('test.shared_token')::uuid);
delete from public.articles where id='97000000-0000-0000-0000-000000000040';
-- Save both targets and add comments before reservation makes them unavailable.
insert into public.collections(id,owner_id,kind,name) values
 ('97000000-0000-0000-0000-000000000030','97000000-0000-0000-0000-000000000002','restaurant','Restaurants'),
 ('97000000-0000-0000-0000-000000000031','97000000-0000-0000-0000-000000000002','dish','Dishes');
insert into public.saved_items(collection_id,target_kind,target_id) values
 ('97000000-0000-0000-0000-000000000030','restaurant','97000000-0000-0000-0000-000000000003'),
 ('97000000-0000-0000-0000-000000000031','dish','97000000-0000-0000-0000-000000000004');
insert into public.comments(author_id,target_kind,target_id,body) values
 ('97000000-0000-0000-0000-000000000002','dish','97000000-0000-0000-0000-000000000004','Test');
set local role authenticated;
select public.begin_catalog_operation('97000000-0000-0000-0000-000000000011','restaurant',
 '97000000-0000-0000-0000-000000000003','delete',null,null);
do $$
begin
 begin
  update public.restaurants set is_public=true where id='97000000-0000-0000-0000-000000000003';
  raise exception 'Deleting restaurant republished';
 exception when object_in_use then null; end;
 begin
  update public.dishes set name_en='Changed' where id='97000000-0000-0000-0000-000000000004';
  raise exception 'Child of deleting restaurant changed';
 exception when object_in_use then null; end;
end $$;
reset role;
select set_config('test.catalog_token',(public.claim_catalog_operation(
 '97000000-0000-0000-0000-000000000011')->>'execution_token'),true);
select public.apply_catalog_operation('97000000-0000-0000-0000-000000000011',current_setting('test.catalog_token')::uuid);
do $$
begin
 if exists(select 1 from public.dishes where id='97000000-0000-0000-0000-000000000004')
   or exists(select 1 from public.comments where target_id='97000000-0000-0000-0000-000000000004')
   or (select count(*) from public.saved_items where target_id in
       ('97000000-0000-0000-0000-000000000003','97000000-0000-0000-0000-000000000004')) <> 2 then
   raise exception 'Cascade or saved markers incorrect'; end if;
 begin
  perform public.finish_catalog_operation('97000000-0000-0000-0000-000000000011',current_setting('test.catalog_token')::uuid);
  raise exception 'Reported complete before Storage cleanup';
 exception when check_violation then null; end;
 if (select count(*) from public.notifications where recipient_id='97000000-0000-0000-0000-000000000002'
   and kind='saved_target_unavailable' and target_id='97000000-0000-0000-0000-000000000003') <> 1 then
   raise exception 'Hide/delete duplicated restaurant notification'; end if;
end $$;
delete from storage.objects where bucket_id='gmf-public' and name in
 (select unnest(cleanup_keys) from public.catalog_operations where id='97000000-0000-0000-0000-000000000011');
select public.finish_catalog_operation('97000000-0000-0000-0000-000000000011',current_setting('test.catalog_token')::uuid);
select public.finish_catalog_operation('97000000-0000-0000-0000-000000000011',current_setting('test.catalog_token')::uuid);
rollback;
select 'local catalog-operation checks passed' as result;
