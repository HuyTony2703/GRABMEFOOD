-- GRAB-9 local-approved DRAFT; no Cloud application or automatic job.
alter table public.account_operations add column reconciled_at timestamptz;
alter table public.catalog_operations add column reconciled_at timestamptz;

-- Internal evidence only. It includes a capability: NEVER forward this response
-- to a browser, application log or report. The CLI renders a whitelisted preview.
create function public.inspect_admin_operation(p_domain text,p_request_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_domain='account' then
   select to_jsonb(o) into result from public.account_operations o where id=p_request_id;
 elsif p_domain='catalog' then
   select to_jsonb(o) into result from public.catalog_operations o where id=p_request_id;
 else raise exception 'INVALID_DOMAIN' using errcode='22023';
 end if;
 if result is null then raise exception 'OPERATION_NOT_FOUND' using errcode='P0002'; end if;
 return result;
end $$;

-- p_executor_quiescent is an OPERATOR ATTESTATION, not an automatic proof.
-- Only after stopping/draining old workers and resolving in-flight provider
-- requests may the operator assert it. An expired lease/one Auth read is not
-- sufficient. No Auth command is sent here and no execution claim is released.
create function public.recover_admin_operation(p_domain text,p_request_id uuid,
 p_execution_token uuid,p_executor_quiescent boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if p_executor_quiescent is not true then
   raise exception 'EXECUTOR_QUIESCENCE_REQUIRED' using errcode='42501'; end if;
 if p_domain='account' then
   result:=to_jsonb(public.complete_account_operation(p_request_id,p_execution_token));
   update public.account_operations set reconciled_at=coalesce(reconciled_at,now()) where id=p_request_id;
 elsif p_domain='catalog' then
   result:=public.finish_catalog_operation(p_request_id,p_execution_token);
   update public.catalog_operations set reconciled_at=coalesce(reconciled_at,now()) where id=p_request_id;
 else raise exception 'INVALID_DOMAIN' using errcode='22023';
 end if;
 return result;
end $$;
revoke all on function public.inspect_admin_operation(text,uuid),
 public.recover_admin_operation(text,uuid,uuid,boolean) from public,anon,authenticated,service_role;
grant execute on function public.inspect_admin_operation(text,uuid),
 public.recover_admin_operation(text,uuid,uuid,boolean) to service_role;
