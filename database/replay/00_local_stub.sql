-- LOCAL REPLAY ONLY. Never run against Supabase Cloud or any real project.
-- Provides the minimum roles/auth objects that Supabase normally supplies so
-- docs/migrations can be replayed from an empty PostgreSQL database.
-- auth.uid() mimics the real GUC lookup so local RLS checks can switch users;
-- this is still a harness, not proof of Cloud Auth/RLS.

create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;

create table auth.users (
  id uuid primary key,
  banned_until timestamptz
);

-- Supabase Cloud creates this publication by default; the local harness needs
-- it so the Realtime migration can be replayed and checked.
create publication supabase_realtime;

create function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
