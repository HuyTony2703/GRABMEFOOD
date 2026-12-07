-- LOCAL ONLY: active admin may moderate hidden comments; others gain no access.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values
 ('99000000-0000-0000-0000-000000000001'),
 ('99000000-0000-0000-0000-000000000002'),
 ('99000000-0000-0000-0000-000000000003'),
 ('99000000-0000-0000-0000-000000000004');
insert into public.account_states(user_id,is_admin,is_locked,locked_at) values
 ('99000000-0000-0000-0000-000000000002',true,false,null),
 ('99000000-0000-0000-0000-000000000004',true,true,now());
insert into public.restaurants(id,slug,name_vi,name_en,address,is_public,published_at)
 values('99000000-0000-0000-0000-000000000010','hidden-comment-test','Test','Test','Fixture',true,now());
insert into public.comments(id,author_id,target_kind,target_id,body)
 values('99000000-0000-0000-0000-000000000020','99000000-0000-0000-0000-000000000001',
 'restaurant','99000000-0000-0000-0000-000000000010','Hidden moderation fixture');
update public.restaurants set is_public=false where id='99000000-0000-0000-0000-000000000010';
set local role authenticated;
set local request.jwt.claim.sub='99000000-0000-0000-0000-000000000003';
do $$begin
 if exists(select 1 from public.comments where id='99000000-0000-0000-0000-000000000020') then
  raise exception 'Non-admin gained hidden comment access'; end if;
end $$;
set local request.jwt.claim.sub='99000000-0000-0000-0000-000000000004';
do $$begin
 if exists(select 1 from public.comments where id='99000000-0000-0000-0000-000000000020') then
  raise exception 'Locked admin gained hidden comment access'; end if;
end $$;
set local request.jwt.claim.sub='99000000-0000-0000-0000-000000000002';
do $$declare n integer; begin
 if not exists(select 1 from public.comments where id='99000000-0000-0000-0000-000000000020') then
  raise exception 'Active admin cannot read hidden comment'; end if;
 delete from public.comments where id='99000000-0000-0000-0000-000000000020';
 get diagnostics n=row_count;
 if n<>1 then raise exception 'Active admin cannot delete hidden comment'; end if;
end $$;
rollback;
select 'local hidden-comment moderation checks passed' as result;
