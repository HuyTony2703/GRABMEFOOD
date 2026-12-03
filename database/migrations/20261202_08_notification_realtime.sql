-- GrabMeFood GRAB-8 — Realtime signal for notifications.
-- DRAFT: not applied to Supabase Cloud until the owner approves the specific
-- publication change in docs/DATABASE.md.
--
-- `postgres_changes` only delivers rows from tables that are part of the
-- publication. RLS still applies to the subscriber's own SELECT policy, and the
-- frontend treats the event only as a refetch signal, never as content.
--
-- Rollback: alter publication supabase_realtime drop table public.notifications;

alter publication supabase_realtime add table public.notifications;
