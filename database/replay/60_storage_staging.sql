-- LOCAL ONLY: SQL policies, not real object bytes or Storage HTTP.
begin;
insert into auth.users(id) values
 ('98000000-0000-0000-0000-000000000001'),
 ('98000000-0000-0000-0000-000000000002'),
 ('98000000-0000-0000-0000-000000000003');
insert into public.account_states(user_id,is_admin) values
 ('98000000-0000-0000-0000-000000000001',true),
 ('98000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claim.sub','98000000-0000-0000-0000-000000000001',true);
set local role authenticated;
insert into storage.objects(bucket_id,name,owner_id)
 values('gmf-staging','98000000-0000-0000-0000-000000000001/98000000-0000-0000-0000-000000000010.png',
   '98000000-0000-0000-0000-000000000001');
do $$
begin
  begin
    insert into storage.objects(bucket_id,name,owner_id)
      values('gmf-public','unsafe.png',auth.uid()::text);
    raise exception 'Admin client can write public bucket directly';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name,owner_id)
      values('gmf-staging','98000000-0000-0000-0000-000000000002/98000000-0000-0000-0000-000000000010.png',
        '98000000-0000-0000-0000-000000000002');
    raise exception 'A can upload into B staging';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name,owner_id)
      values('gmf-staging',auth.uid()::text||'/../payload.svg',auth.uid()::text);
    raise exception 'Invalid staging path accepted';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into storage.objects(bucket_id,name,owner_id)
      values('gmf-staging','98000000-0000-0000-0000-000000000001/98000000-0000-0000-0000-000000000010.png',auth.uid()::text)
      on conflict(bucket_id,name) do update set metadata='{"replaced":true}';
    raise exception 'Staging object can be overwritten after validation';
  exception when insufficient_privilege then null;
  end;
end;
$$;
select set_config('request.jwt.claim.sub','98000000-0000-0000-0000-000000000002',true);
do $$
declare n integer;
begin
  select count(*) into n from storage.objects;
  if n<>0 then raise exception 'B can see A staging'; end if;
  delete from storage.objects;
  get diagnostics n=row_count;
  if n<>0 then raise exception 'B deleted A staging'; end if;
end;
$$;
select set_config('request.jwt.claim.sub','98000000-0000-0000-0000-000000000003',true);
do $$
begin
  begin
    insert into storage.objects(bucket_id,name,owner_id)
      values('gmf-staging',auth.uid()::text||'/98000000-0000-0000-0000-000000000011.jpg',auth.uid()::text);
    raise exception 'Non-admin can upload catalog media';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
update public.account_states set is_locked=true,locked_at=now()
  where user_id='98000000-0000-0000-0000-000000000001';
select set_config('request.jwt.claim.sub','98000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$
declare n integer;
begin
  select count(*) into n from storage.objects;
  if n<>0 then raise exception 'Locked old claim reads staging'; end if;
  begin
    insert into storage.objects(bucket_id,name,owner_id)
      values('gmf-staging',auth.uid()::text||'/98000000-0000-0000-0000-000000000012.jpeg',auth.uid()::text);
    raise exception 'Locked old claim writes staging';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
set local role anon;
do $$
begin
  if exists(select 1 from storage.objects) then raise exception 'Anon sees private staging metadata'; end if;
end;
$$;
reset role;
rollback;
select 'local storage staging checks passed' as result;
