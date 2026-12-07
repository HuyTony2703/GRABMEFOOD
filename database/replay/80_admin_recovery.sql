-- LOCAL ONLY: no actual Auth Admin or Storage service.
begin;
insert into auth.users(id) values
 ('99000000-0000-0000-0000-000000000001'),('99000000-0000-0000-0000-000000000002');
insert into public.account_states(user_id,is_admin) values('99000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claim.sub','99000000-0000-0000-0000-000000000001',true);
set local role authenticated;
select public.begin_account_operation('99000000-0000-0000-0000-000000000003','99000000-0000-0000-0000-000000000002','lock');
reset role;
select set_config('test.recovery_token',(public.claim_account_operation('99000000-0000-0000-0000-000000000003')).execution_token::text,true);
update auth.users set banned_until=now()+interval '1 day' where id='99000000-0000-0000-0000-000000000002';
set local role service_role;
do $$
declare inspected jsonb;
begin
 if has_function_privilege('authenticated','public.inspect_admin_operation(text,uuid)','execute')
   or has_function_privilege('authenticated','public.recover_admin_operation(text,uuid,uuid,boolean)','execute')
   or has_function_privilege('anon','public.inspect_admin_operation(text,uuid)','execute') then
   raise exception 'Recovery exposed to clients'; end if;
 inspected:=public.inspect_admin_operation('account','99000000-0000-0000-0000-000000000003');
 if inspected->>'execution_token' is null or inspected->>'status'<>'pending' then
   raise exception 'Server inspection cannot reconcile receipt'; end if;
 begin
   perform public.recover_admin_operation('account','99000000-0000-0000-0000-000000000003',
     current_setting('test.recovery_token')::uuid,false);
   raise exception 'Recovery accepted without quiescence confirmation';
 exception when insufficient_privilege then null; end;
 perform public.recover_admin_operation('account','99000000-0000-0000-0000-000000000003',
   current_setting('test.recovery_token')::uuid,true);
end $$;
reset role;
do $$
begin
 if not exists(select 1 from public.account_operations where id='99000000-0000-0000-0000-000000000003'
   and status='complete' and reconciled_at is not null) then
   raise exception 'Recovery did not finalize the confirmed original outcome'; end if;
end $$;
rollback;
select 'local admin-recovery checks passed' as result;
