-- GrabMeFood GRAB-5 — account administration.
-- DRAFT: not applied to Supabase Cloud until the owner approves the gate in
-- docs/DATABASE.md.
-- auth.users stays the identity source; this table only adds application state.

create table public.account_states (
  user_id uuid primary key references auth.users (id) on delete cascade,
  is_admin boolean not null default false,
  is_locked boolean not null default false,
  locked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint account_states_locked_at_consistent
    check ((is_locked and locked_at is not null) or (not is_locked and locked_at is null))
);

create trigger account_states_touch_updated_at
  before update on public.account_states
  for each row execute function public.touch_updated_at();

-- A user without a row is active and not an admin. A locked session keeps a
-- valid JWT, so every write policy also checks is_active() (BR-ACC-02).
create function public.is_active(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null
     and not exists (
       select 1
         from public.account_states s
        where s.user_id = p_user_id
          and s.is_locked
     );
$$;

create function public.is_admin(p_user_id uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user_id is not null
     and exists (
       select 1
         from public.account_states s
        where s.user_id = p_user_id
          and s.is_admin
          and not s.is_locked
     );
$$;

-- Defense in depth for direct service-role updates/deletes: an active admin
-- cannot disappear if it is the last one (BR-ACC-08). The advisory lock
-- serializes concurrent demotions.
create function public.protect_last_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  remaining integer;
begin
  if tg_op = 'DELETE' then
    if not (old.is_admin and not old.is_locked) then
      return old;
    end if;
  else
    if not (old.is_admin and not old.is_locked) then
      return new;
    end if;
    if new.is_admin and not new.is_locked then
      return new;
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('public.account_states.admin_guard'));

  select count(*)
    into remaining
    from public.account_states s
   where s.is_admin
     and not s.is_locked
     and s.user_id <> old.user_id;

  if remaining = 0 then
    raise exception 'LAST_ACTIVE_ADMIN' using errcode = '23514';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger account_states_protect_last_admin
  before update or delete on public.account_states
  for each row execute function public.protect_last_admin();

-- The only supported application path to change admin/lock state. It verifies
-- the caller from the JWT, forbids self-lock/self-demotion and enforces the
-- last-active-admin rule under a lock (BR-ACC-07/08/09).
create function public.admin_set_account_state(
  p_target_user uuid,
  p_make_locked boolean,
  p_make_admin boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_remaining integer;
begin
  if v_actor is null or not public.is_admin(v_actor) then
    raise exception 'NOT_ADMIN' using errcode = '42501';
  end if;

  if p_target_user = v_actor and (p_make_locked or not p_make_admin) then
    raise exception 'CANNOT_CHANGE_OWN_ADMIN_STATE' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('public.account_states.admin_guard'));

  insert into public.account_states (user_id, is_admin, is_locked, locked_at)
  values (
    p_target_user,
    p_make_admin,
    p_make_locked,
    case when p_make_locked then now() else null end
  )
  on conflict (user_id) do update
    set is_admin = excluded.is_admin,
        is_locked = excluded.is_locked,
        locked_at = excluded.locked_at;

  select count(*)
    into v_remaining
    from public.account_states s
   where s.is_admin
     and not s.is_locked;

  if v_remaining = 0 then
    raise exception 'LAST_ACTIVE_ADMIN' using errcode = '23514';
  end if;
end;
$$;

revoke all on function public.is_active(uuid) from public, anon;
revoke all on function public.is_admin(uuid) from public, anon;
revoke all on function public.protect_last_admin()
  from public, anon, authenticated;
revoke all on function public.admin_set_account_state(uuid, boolean, boolean)
  from public, anon;

grant execute on function public.is_active(uuid) to authenticated;
grant execute on function public.is_admin(uuid) to authenticated;
grant execute on function public.admin_set_account_state(uuid, boolean, boolean)
  to authenticated;
