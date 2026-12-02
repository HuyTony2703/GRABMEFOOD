-- GRAB-6 demo/reference data chosen under owner delegation, 2026-11-27.
-- Only known GRAB-5 fixtures are updated; no user/private data is touched.
-- Food descriptions/prices are fictional; location is a Google Maps reference.
begin;

update public.restaurants set image_key = 'pho'
where id = '20000000-0000-0000-0000-000000000001';
update public.restaurants set image_key = 'rice'
where id = '20000000-0000-0000-0000-000000000002';
update public.dishes set image_key = 'pho'
where id = '30000000-0000-0000-0000-000000000001';
update public.articles set image_key = 'pho'
where id = '40000000-0000-0000-0000-000000000001';
update public.editorial_selections set image_key = 'rice'
where id = '50000000-0000-0000-0000-000000000001';

insert into public.restaurants
  (slug, name_vi, name_en, description_vi, description_en, address, map_url,
   latitude, longitude, is_public, published_at, image_key)
values
  ('demo-reference-ngo-quyen-3',
   'Cơm tấm Ngô Quyền 3 — tham chiếu',
   'Ngo Quyen 3 broken rice — reference',
   'Tên và vị trí tham chiếu Google Maps. Phần giới thiệu, món và giá trên trang là dữ liệu demo tự soạn, chưa xác minh thực đơn hoặc tình trạng hoạt động. Ảnh là minh họa, không chụp tại quán.',
   'Name and location reference Google Maps. Descriptions, dishes and prices are authored demo data; menu and operating status are not verified. Artwork is illustrative, not photographed at this place.',
   'Khu Tân Lập, gần ĐH Khoa học Tự nhiên — vị trí tham chiếu Google Maps',
   'https://www.google.com/maps?cid=14711144814665560466',
   10.874167, 106.798463, true, now(), 'rice');

insert into public.dishes
  (restaurant_id, name_vi, name_en, description_vi, description_en,
   price_vnd, is_public, published_at, image_key)
select id, 'Cơm sườn — demo', 'Grilled pork rice — demo',
  'Món và giá giả lập để kiểm trải nghiệm; không phải thực đơn đã xác minh.',
  'Illustrative dish and price for the demo; not a verified menu.',
  35000, true, now(), 'rice'
from public.restaurants where slug = 'demo-reference-ngo-quyen-3';

insert into public.dishes
  (restaurant_id, name_vi, name_en, description_vi, description_en,
   price_vnd, is_public, published_at, image_key)
select id, 'Cơm sườn trứng — demo', 'Pork and egg rice — demo',
  'Lựa chọn thứ hai do dự án tạo để kiểm trang quán có nhiều món; giá minh họa.',
  'Second project-authored option to exercise a multi-dish page; illustrative price.',
  42000, true, now(), 'rice'
from public.restaurants where slug = 'demo-reference-ngo-quyen-3';

insert into public.selection_items (selection_id, item_kind, item_id, position)
select '50000000-0000-0000-0000-000000000001', 'restaurant', id, 3
from public.restaurants where slug = 'demo-reference-ngo-quyen-3';

-- Deliberately do not assign the reference restaurant to a discovery area:
-- area boundaries/overlap are still an open product question.
commit;
