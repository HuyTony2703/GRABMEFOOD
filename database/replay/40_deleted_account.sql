-- LOCAL ONLY: regression for old JWT claims after Auth user deletion.
begin;
insert into auth.users(id) values ('94000000-0000-0000-0000-000000000001');
select set_config('request.jwt.claim.sub', '94000000-0000-0000-0000-000000000001', true);
set local role authenticated;
do $$
begin
  if not public.is_active() then raise exception 'Existing user without state must be active'; end if;
end;
$$;
reset role;

-- Simulates Auth hard delete; keep the JWT claim unchanged.
delete from auth.users where id = '94000000-0000-0000-0000-000000000001';
set local role authenticated;
do $$
begin
  if public.is_active() then raise exception 'Deleted Auth user is still active with old JWT claim'; end if;
  if public.is_active(null) then raise exception 'Null user must not be active'; end if;
  begin
    insert into public.collections(owner_id, kind, name)
    values (auth.uid(), 'restaurant', 'GRAB-9 stale claim');
    raise exception 'Deleted Auth user wrote private data';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
rollback;
select 'local deleted-account checks passed' as result;
