-- LOCAL ONLY: simulated JWT claims, not Supabase Auth Admin evidence.
begin;
insert into auth.users(id) values
 ('95000000-0000-0000-0000-000000000001'),
 ('95000000-0000-0000-0000-000000000002'),
 ('95000000-0000-0000-0000-000000000003');
insert into public.account_states(user_id,is_admin) values
 ('95000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claim.sub','95000000-0000-0000-0000-000000000001',true);
set local role authenticated;
do $$
declare op public.account_operation_view;
begin
  if has_function_privilege('authenticated','public.admin_set_account_state(uuid,boolean,boolean)','execute') then
    raise exception 'Old state RPC is still callable by authenticated';
  end if;
  if has_function_privilege('authenticated','public.complete_account_operation(uuid,uuid)','execute') then
    raise exception 'Client can finalize account operation';
  end if;
  if has_function_privilege('authenticated','public.fail_account_operation(uuid,uuid)','execute')
     or has_function_privilege('authenticated','public.claim_account_operation(uuid)','execute')
     or has_function_privilege('authenticated','public.purge_completed_account_operations()','execute')
     or has_function_privilege('anon','public.begin_account_operation(uuid,uuid,text)','execute')
     or has_table_privilege('authenticated','public.account_operations','select') then
    raise exception 'Receipt grants are too broad';
  end if;
  begin
    perform public.begin_account_operation('95000000-0000-0000-0000-000000000010',
      '95000000-0000-0000-0000-000000000001','lock');
    raise exception 'Self lock accepted';
  exception when insufficient_privilege then null;
  end;
  select * into op from public.begin_account_operation('95000000-0000-0000-0000-000000000011',
      '95000000-0000-0000-0000-000000000002','delete');
  if op.status <> 'pending' then raise exception 'Reservation incorrectly complete'; end if;
  select * into op from public.get_account_operation('95000000-0000-0000-0000-000000000011');
  if op.actor_id <> auth.uid() then raise exception 'Receipt actor is not the real caller'; end if;
  if to_jsonb(op) ? 'execution_token' then raise exception 'Public receipt exposes server execution token'; end if;
  if public.is_active('95000000-0000-0000-0000-000000000002') then
    raise exception 'Reservation did not block target';
  end if;
  -- Same request is retry-safe; changing its meaning must be rejected.
  perform public.begin_account_operation('95000000-0000-0000-0000-000000000011',
      '95000000-0000-0000-0000-000000000002','delete');
  begin
    perform public.begin_account_operation('95000000-0000-0000-0000-000000000011',
      '95000000-0000-0000-0000-000000000003','delete');
    raise exception 'Idempotency key changed target';
  exception when unique_violation then null;
  end;
end;
$$;
reset role;
set local role service_role;
do $$
begin
  perform set_config('test.execution_token',
    (public.claim_account_operation('95000000-0000-0000-0000-000000000011')).execution_token::text,true);
  begin
    perform public.complete_account_operation('95000000-0000-0000-0000-000000000011',
      '00000000-0000-0000-0000-000000000000');
    raise exception 'Wrong executor token could finalize';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.claim_account_operation('95000000-0000-0000-0000-000000000011');
    raise exception 'Concurrent retry obtained an already claimed execution';
  exception when lock_not_available then null;
  end;
  begin
    perform public.complete_account_operation('95000000-0000-0000-0000-000000000011',current_setting('test.execution_token')::uuid);
    raise exception 'Delete reported complete while Auth user still exists';
  exception when check_violation then null;
  end;
  perform public.fail_account_operation('95000000-0000-0000-0000-000000000011',current_setting('test.execution_token')::uuid);
  begin
    perform public.claim_account_operation('95000000-0000-0000-0000-000000000011');
    raise exception 'Uncertain Auth outcome automatically released execution';
  exception when lock_not_available then null;
  end;
end;
$$;
reset role;
do $$
begin
  if not exists (select 1 from public.account_operations
    where id='95000000-0000-0000-0000-000000000011' and status='partial') then
    raise exception 'Failure did not preserve partial receipt';
  end if;
end;
$$;
delete from auth.users where id='95000000-0000-0000-0000-000000000002';
set local role service_role;
select (public.complete_account_operation('95000000-0000-0000-0000-000000000011',current_setting('test.execution_token')::uuid)).status;
select (public.complete_account_operation('95000000-0000-0000-0000-000000000011',current_setting('test.execution_token')::uuid)).status;
reset role;
do $$
begin
  if not exists (select 1 from public.account_operations
    where id='95000000-0000-0000-0000-000000000011' and status='complete' and completed_at is not null) then
    raise exception 'Receipt did not survive Auth delete';
  end if;
end;
$$;
set local role authenticated;
select public.begin_account_operation('95000000-0000-0000-0000-000000000013',
  '95000000-0000-0000-0000-000000000003','lock');
reset role;
set local role service_role;
do $$
begin
  perform set_config('test.execution_token',
    (public.claim_account_operation('95000000-0000-0000-0000-000000000013')).execution_token::text,true);
  begin
    perform public.complete_account_operation('95000000-0000-0000-0000-000000000013',current_setting('test.execution_token')::uuid);
    raise exception 'Lock completed before Auth ban';
  exception when check_violation then null;
  end;
end;
$$;
reset role;
update auth.users set banned_until=now()+interval '1 day'
  where id='95000000-0000-0000-0000-000000000003';
set local role service_role;
select (public.complete_account_operation('95000000-0000-0000-0000-000000000013',current_setting('test.execution_token')::uuid)).status;
reset role;
set local role authenticated;
select public.begin_account_operation('95000000-0000-0000-0000-000000000014',
  '95000000-0000-0000-0000-000000000003','unlock');
reset role;
set local role service_role;
do $$
begin
  perform set_config('test.execution_token',
    (public.claim_account_operation('95000000-0000-0000-0000-000000000014')).execution_token::text,true);
  begin
    perform public.complete_account_operation('95000000-0000-0000-0000-000000000014',current_setting('test.execution_token')::uuid);
    raise exception 'Unlock completed before Auth unban';
  exception when check_violation then null;
  end;
end;
$$;
reset role;
do $$
begin
  if public.is_active('95000000-0000-0000-0000-000000000003') then
    raise exception 'Unconfirmed unlock made user active';
  end if;
end;
$$;
update auth.users set banned_until=null where id='95000000-0000-0000-0000-000000000003';
set local role service_role;
select (public.complete_account_operation('95000000-0000-0000-0000-000000000014',current_setting('test.execution_token')::uuid)).status;
reset role;
do $$
begin
  if not public.is_active('95000000-0000-0000-0000-000000000003') then
    raise exception 'Confirmed unban did not unlock account';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub','95000000-0000-0000-0000-000000000003',true);
set local role authenticated;
do $$
begin
  begin
    perform public.begin_account_operation('95000000-0000-0000-0000-000000000012',
      '95000000-0000-0000-0000-000000000001','lock');
    raise exception 'Non-admin reserved operation';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
insert into public.account_operations(id,actor_id,target_id,action,status,completed_at) values
 ('95000000-0000-0000-0000-000000000020','95000000-0000-0000-0000-000000000001',
  '95000000-0000-0000-0000-000000000002','delete','complete',now()-interval '31 days'),
 ('95000000-0000-0000-0000-000000000021','95000000-0000-0000-0000-000000000001',
  '95000000-0000-0000-0000-000000000002','delete','complete',now()-interval '29 days');
set local role service_role;
do $$
begin
  if public.purge_completed_account_operations() <> 1 then
    raise exception 'Receipt retention did not remove exactly the old completed receipt';
  end if;
end;
$$;
reset role;
rollback;
select 'local account-operation checks passed' as result;
