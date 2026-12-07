-- GRAB-9 DRAFT. Local replay only until owner approves Cloud application.
-- Auth hard deletion must not make a stale JWT "active" when account_states
-- cascades away. Existing users without application state remain active.
-- No grants, signatures, tables or policies are changed.
create or replace function public.is_active(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null
     and exists (
       select 1 from auth.users u where u.id = p_user_id
     )
     and not exists (
       select 1 from public.account_states s
        where s.user_id = p_user_id and s.is_locked
     );
$$;
