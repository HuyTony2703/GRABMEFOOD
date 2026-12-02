-- GrabMeFood GRAB-5 — notification inbox.
-- DRAFT: not applied to Supabase Cloud until the owner approves the gate in
-- docs/DATABASE.md.
-- Product notifications stay in-app only (no email/push). Notification
-- creation is a server path; users never insert. Owner-approved retention for
-- GRAB-5 is 90 days from created_at, purged by a later approved job.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in (
    'saved_target_unavailable',
    'comment_removed_by_admin',
    'comment_reply',
    'restaurant_new_dish',
    'admin_broadcast'
  )),
  message_vi text not null check (length(btrim(message_vi)) between 1 and 500),
  message_en text not null check (length(btrim(message_en)) between 1 and 500),
  target_kind text check (
    target_kind is null
    or target_kind in ('restaurant', 'dish', 'comment', 'article', 'editorial_selection')
  ),
  target_id uuid,
  dedup_key text not null check (length(btrim(dedup_key)) between 1 and 200),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint notifications_target_pair
    check ((target_kind is null) = (target_id is null)),
  constraint notifications_recipient_dedup
    unique (recipient_id, dedup_key)
);

create index notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index notifications_recipient_unread_idx
  on public.notifications (recipient_id)
  where read_at is null;
