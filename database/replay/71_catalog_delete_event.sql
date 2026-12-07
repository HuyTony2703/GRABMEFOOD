-- LOCAL ONLY: intentionally crosses transactions to test event dedup timestamps.
begin;
insert into auth.users(id) values
 ('97100000-0000-0000-0000-000000000001'),('97100000-0000-0000-0000-000000000002');
insert into public.account_states(user_id,is_admin) values ('97100000-0000-0000-0000-000000000001',true);
insert into public.restaurants(id,slug,name_vi,name_en,address,is_public,published_at) values
 ('97100000-0000-0000-0000-000000000003','event-operation-local','Test','Test','Test',true,now());
insert into public.collections(id,owner_id,kind,name) values
 ('97100000-0000-0000-0000-000000000004','97100000-0000-0000-0000-000000000002','restaurant','Saved');
insert into public.saved_items(collection_id,target_kind,target_id) values
 ('97100000-0000-0000-0000-000000000004','restaurant','97100000-0000-0000-0000-000000000003');
select set_config('request.jwt.claim.sub','97100000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.begin_catalog_operation('97100000-0000-0000-0000-000000000005','restaurant',
 '97100000-0000-0000-0000-000000000003','delete',null,null);
commit;
select pg_sleep(0.01);
begin;
select set_config('test.catalog_token',(public.claim_catalog_operation(
 '97100000-0000-0000-0000-000000000005')->>'execution_token'),true);
select public.apply_catalog_operation('97100000-0000-0000-0000-000000000005',current_setting('test.catalog_token')::uuid);
select public.finish_catalog_operation('97100000-0000-0000-0000-000000000005',current_setting('test.catalog_token')::uuid);
do $$
begin
 if (select count(*) from public.notifications where recipient_id='97100000-0000-0000-0000-000000000002'
   and target_id='97100000-0000-0000-0000-000000000003' and kind='saved_target_unavailable')<>1 then
   raise exception 'Reservation hide and physical delete duplicated the event across transactions';
 end if;
end $$;
rollback;
select 'local catalog delete-event checks passed' as result;
