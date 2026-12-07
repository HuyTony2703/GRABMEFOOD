-- LOCAL ONLY: notify every saved target made unavailable; keep dish flags.
begin;
insert into auth.users(id) values
 ('98600000-0000-0000-0000-000000000001'),('98600000-0000-0000-0000-000000000002'),
 ('98600000-0000-0000-0000-000000000003');
insert into public.account_states(user_id,is_admin) values('98600000-0000-0000-0000-000000000001',true);
insert into public.restaurants(id,slug,name_vi,name_en,address,is_public,published_at) values
 ('98600000-0000-0000-0000-000000000010','parent-hide-local','Test','Test','Test',true,now());
insert into public.dishes(id,restaurant_id,name_vi,name_en,is_public,published_at) values
 ('98600000-0000-0000-0000-000000000011','98600000-0000-0000-0000-000000000010','Test','Test',true,now());
insert into public.collections(id,owner_id,kind,name) values
 ('98600000-0000-0000-0000-000000000020','98600000-0000-0000-0000-000000000002','dish','D'),
 ('98600000-0000-0000-0000-000000000021','98600000-0000-0000-0000-000000000003','dish','D1'),
 ('98600000-0000-0000-0000-000000000022','98600000-0000-0000-0000-000000000003','dish','D2'),
 ('98600000-0000-0000-0000-000000000023','98600000-0000-0000-0000-000000000003','restaurant','R');
insert into public.saved_items(collection_id,target_kind,target_id) values
 ('98600000-0000-0000-0000-000000000020','dish','98600000-0000-0000-0000-000000000011'),
 ('98600000-0000-0000-0000-000000000021','dish','98600000-0000-0000-0000-000000000011'),
 ('98600000-0000-0000-0000-000000000022','dish','98600000-0000-0000-0000-000000000011'),
 ('98600000-0000-0000-0000-000000000023','restaurant','98600000-0000-0000-0000-000000000010');
select set_config('request.jwt.claim.sub','98600000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.begin_catalog_operation('98600000-0000-0000-0000-000000000030','restaurant',
 '98600000-0000-0000-0000-000000000010','delete',null,null);
reset role;
do $$
begin
 if (select count(*) from public.notifications where kind='saved_target_unavailable'
   and target_id='98600000-0000-0000-0000-000000000011')<>2 then
   raise exception 'Parent hide did not notify dish-only savers exactly once each'; end if;
 if not (select is_public from public.dishes where id='98600000-0000-0000-0000-000000000011') then
   raise exception 'Fan-out modified dish publication flag'; end if;
end $$;
select set_config('test.fanout_token',(public.claim_catalog_operation(
 '98600000-0000-0000-0000-000000000030')->>'execution_token'),true);
select public.apply_catalog_operation('98600000-0000-0000-0000-000000000030',current_setting('test.fanout_token')::uuid);
do $$
begin
 if (select count(*) from public.notifications where kind='saved_target_unavailable'
   and target_id='98600000-0000-0000-0000-000000000011')<>2 then
   raise exception 'Physical child delete duplicated reservation fan-out'; end if;
end $$;
rollback;
select 'local parent-hide notification checks passed' as result;
