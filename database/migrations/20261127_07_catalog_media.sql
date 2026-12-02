-- GRAB-6: small owned-asset key, not arbitrary HTML or third-party image URLs.
-- Existing RLS/grants continue to govern row visibility.
alter table public.restaurants add column image_key text
  check (image_key is null or image_key in ('pho', 'rice'));
alter table public.dishes add column image_key text
  check (image_key is null or image_key in ('pho', 'rice'));
alter table public.articles add column image_key text
  check (image_key is null or image_key in ('pho', 'rice'));
alter table public.editorial_selections add column image_key text
  check (image_key is null or image_key in ('pho', 'rice'));
