-- LOCAL ONLY. Minimal metadata fixture, not Supabase Storage/API.
create schema storage;
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text not null,
  name text not null,
  owner_id text,
  metadata jsonb not null default '{}',
  unique(bucket_id,name)
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon,authenticated,service_role;
grant select on storage.objects to anon;
grant select,insert,update,delete on storage.objects to authenticated,service_role;
