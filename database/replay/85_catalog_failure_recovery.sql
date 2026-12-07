-- LOCAL ONLY: cancellation must not reclaim Auth claims or delete attached assets.
begin;
insert into auth.users(id) values('98500000-0000-0000-0000-000000000001');
insert into public.account_states(user_id,is_admin) values('98500000-0000-0000-0000-000000000001',true);
insert into public.restaurants(id,slug,name_vi,name_en,address) values
 ('98500000-0000-0000-0000-000000000002','invalid-image-recovery-local','Test','Test','Test');
select set_config('request.jwt.claim.sub','98500000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.begin_catalog_operation('98500000-0000-0000-0000-000000000003','restaurant',
 '98500000-0000-0000-0000-000000000002','publish','98500000-0000-0000-0000-000000000004','png');
reset role;
select set_config('test.cancel_token',(public.claim_catalog_operation(
 '98500000-0000-0000-0000-000000000003')->>'execution_token'),true);
select public.fail_catalog_operation('98500000-0000-0000-0000-000000000003',current_setting('test.cancel_token')::uuid);
do $$
begin
 begin
  perform public.prepare_catalog_cancellation('98500000-0000-0000-0000-000000000003',current_setting('test.cancel_token')::uuid,false);
  raise exception 'Cancelled without quiescence';
 exception when insufficient_privilege then null; end;
 if has_function_privilege('authenticated','public.prepare_catalog_cancellation(uuid,uuid,boolean)','execute') then
  raise exception 'Client can cancel lifecycle'; end if;
end $$;
select public.prepare_catalog_cancellation('98500000-0000-0000-0000-000000000003',current_setting('test.cancel_token')::uuid,true);
do $$
begin
 begin
  perform public.apply_catalog_operation('98500000-0000-0000-0000-000000000003',current_setting('test.cancel_token')::uuid);
  raise exception 'Cancellation raced with attachment';
 exception when object_in_use then null; end;
end $$;
select public.finish_catalog_cancellation('98500000-0000-0000-0000-000000000003',current_setting('test.cancel_token')::uuid,true);
select public.fail_catalog_operation('98500000-0000-0000-0000-000000000003',current_setting('test.cancel_token')::uuid);
do $$
begin
 if not exists(select 1 from public.catalog_operations where id='98500000-0000-0000-0000-000000000003'
   and status='cancelled' and completed_at is null and cancelled_at is not null) then
   raise exception 'Cancellation resurrected or reported success'; end if;
end $$;
set local role authenticated;
-- Failed image no longer poisons the target: a new authorized delete can reserve.
select public.begin_catalog_operation('98500000-0000-0000-0000-000000000005','restaurant',
 '98500000-0000-0000-0000-000000000002','delete',null,null);
reset role;
rollback;
select 'local catalog failure-recovery checks passed' as result;
