-- Expand allowed owned-asset image keys for diverse restaurant, dish, article, and selection media.
ALTER TABLE public.restaurants DROP CONSTRAINT IF EXISTS restaurants_image_key_check;
ALTER TABLE public.restaurants ADD CONSTRAINT restaurants_image_key_check
  CHECK (
    image_key IS NULL
    OR image_key IN ('pho', 'rice', 'banhmi', 'banhxeo', 'bunthitnuong', 'caphe', 'che', 'goicuon', 'hutieu', 'lau', 'saigon')
    OR image_key ~ '^catalog/[0-9a-f-]{36}\.(png|jpg)$'
  );

ALTER TABLE public.dishes DROP CONSTRAINT IF EXISTS dishes_image_key_check;
ALTER TABLE public.dishes ADD CONSTRAINT dishes_image_key_check
  CHECK (
    image_key IS NULL
    OR image_key IN ('pho', 'rice', 'banhmi', 'banhxeo', 'bunthitnuong', 'caphe', 'che', 'goicuon', 'hutieu', 'lau', 'saigon')
    OR image_key ~ '^catalog/[0-9a-f-]{36}\.(png|jpg)$'
  );

ALTER TABLE public.articles DROP CONSTRAINT IF EXISTS articles_image_key_check;
ALTER TABLE public.articles ADD CONSTRAINT articles_image_key_check
  CHECK (
    image_key IS NULL
    OR image_key IN ('pho', 'rice', 'banhmi', 'banhxeo', 'bunthitnuong', 'caphe', 'che', 'goicuon', 'hutieu', 'lau', 'saigon')
    OR image_key ~ '^catalog/[0-9a-f-]{36}\.(png|jpg)$'
  );

ALTER TABLE public.editorial_selections DROP CONSTRAINT IF EXISTS editorial_selections_image_key_check;
ALTER TABLE public.editorial_selections ADD CONSTRAINT editorial_selections_image_key_check
  CHECK (
    image_key IS NULL
    OR image_key IN ('pho', 'rice', 'banhmi', 'banhxeo', 'bunthitnuong', 'caphe', 'che', 'goicuon', 'hutieu', 'lau', 'saigon')
    OR image_key ~ '^catalog/[0-9a-f-]{36}\.(png|jpg)$'
  );
