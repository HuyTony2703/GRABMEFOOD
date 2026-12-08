-- Demo catalog copy, menus, and prices.
begin;

update public.restaurants as restaurant
set (name_vi, name_en, description_vi, description_en, address, map_url, latitude, longitude, image_key) =
    (demo.name_vi, demo.name_en, demo.description_vi, demo.description_en, demo.address, demo.map_url,
     demo.latitude, demo.longitude, demo.image_key)
from (values
  ('20000000-0000-0000-0000-000000000001'::uuid,
   'Phở Bò Bắc Hải — KTX Khu A',
   'Bac Hai Northern Beef Pho — Dorm Zone A',
   'Quán phở bò quen thuộc của sinh viên quanh KTX Khu A Làng Đại học, nước dùng ninh xương trong và thơm mùi quế hồi, phục vụ nóng suốt ngày.',
   'A student-favorite beef pho spot near University Village Dorm Zone A, serving clear bone-broth pho aromatic with cinnamon and star anise all day.',
   'Đường Tạ Quang Bửu, gần cổng KTX Khu A ĐHQG, P. Linh Trung, TP. Thủ Đức, TP.HCM',
   'https://www.google.com/maps/search/?api=1&query=10.878100,106.806500',
   10.878100, 106.806500, 'pho'),
  ('20000000-0000-0000-0000-000000000002'::uuid,
   'Cơm Phần & Cơm Sườn Cô Lan — KTX Khu B',
   'Co Lan Homestyle & Pork Chop Rice — Dorm Zone B',
   'Quán cơm bình dân sạch sẽ ngay gần KTX Khu B, nổi tiếng với sườn nướng mật ong, gà chiên nước mắm và canh chua nấu mới mỗi bữa.',
   'A clean, affordable rice eatery near Dorm Zone B, well-known for honey-glazed grilled pork chop, fish-sauce fried chicken, and fresh daily soups.',
   'Đường Tô Vĩnh Diện, gần cổng KTX Khu B ĐHQG, P. Đông Hòa, TP. Dĩ An (giáp TP. Thủ Đức)',
   'https://www.google.com/maps/search/?api=1&query=10.882400,106.782500',
   10.882400, 106.782500, 'rice')
) as demo(id, name_vi, name_en, description_vi, description_en, address, map_url, latitude, longitude, image_key)
where restaurant.id = demo.id
  and restaurant.is_public
  and (restaurant.name_vi, restaurant.name_en, restaurant.description_vi, restaurant.description_en,
       restaurant.address, restaurant.map_url, restaurant.latitude, restaurant.longitude, restaurant.image_key)
      is distinct from
      (demo.name_vi, demo.name_en, demo.description_vi, demo.description_en,
       demo.address, demo.map_url, demo.latitude, demo.longitude, demo.image_key);

update public.dishes as dish
set (name_vi, name_en, description_vi, description_en, price_vnd, image_key) =
    (demo.name_vi, demo.name_en, demo.description_vi, demo.description_en, demo.price_vnd, demo.image_key)
from (values
  ('30000000-0000-0000-0000-000000000001'::uuid,
   'Phở bò tái nạm',
   'Rare & Brisket Beef Pho',
   'Tô phở bánh mềm với thịt bò tái thái mỏng, nạm chín mềm, hành lá và nước dùng ninh xương đậm vị.',
   'Tender rice noodles topped with thinly sliced rare beef, slow-simmered brisket, scallions, and rich bone broth.',
   45000, 'pho')
) as demo(id, name_vi, name_en, description_vi, description_en, price_vnd, image_key)
where dish.id = demo.id
  and dish.is_public
  and (dish.name_vi, dish.name_en, dish.description_vi, dish.description_en, dish.price_vnd, dish.image_key)
      is distinct from
      (demo.name_vi, demo.name_en, demo.description_vi, demo.description_en, demo.price_vnd, demo.image_key);

-- Set the publication time on insert and preserve it on replay.
insert into public.dishes as dish
  (id, restaurant_id, name_vi, name_en, description_vi, description_en, price_vnd, image_key, is_public, published_at)
select '30000000-0000-0000-0000-000000000011'::uuid, restaurant.id,
       'Phở bò viên gân',
       'Beef Ball & Tendon Pho',
       'Bò viên dai giòn kết hợp gân bò ninh mềm trong nước dùng trong thanh, ăn kèm rau thơm và tương đen.',
       'Springy beef meatballs paired with tender braised tendon in clear broth, served with fresh herbs and hoisin sauce.',
       48000, 'pho', true, now()
from public.restaurants as restaurant
where restaurant.id = '20000000-0000-0000-0000-000000000001'
  and restaurant.is_public
on conflict (id) do update
set (restaurant_id, name_vi, name_en, description_vi, description_en, price_vnd, image_key) =
    (excluded.restaurant_id, excluded.name_vi, excluded.name_en, excluded.description_vi,
     excluded.description_en, excluded.price_vnd, excluded.image_key)
where dish.is_public
  and (dish.restaurant_id, dish.name_vi, dish.name_en, dish.description_vi, dish.description_en, dish.price_vnd, dish.image_key)
      is distinct from
      (excluded.restaurant_id, excluded.name_vi, excluded.name_en, excluded.description_vi,
       excluded.description_en, excluded.price_vnd, excluded.image_key);

insert into public.dishes as dish
  (id, restaurant_id, name_vi, name_en, description_vi, description_en, price_vnd, image_key, is_public, published_at)
select demo.id, restaurant.id, demo.name_vi, demo.name_en, demo.description_vi, demo.description_en,
       demo.price_vnd, demo.image_key, true, now()
from public.restaurants as restaurant
cross join (values
  ('30000000-0000-0000-0000-000000000021'::uuid,
   'Cơm sườn nướng mật ong',
   'Honey-Glazed Grilled Pork Chop Rice',
   'Cơm tấm dẻo ăn kèm sườn cốt lết nướng than thơm lừng, đồ chua, mỡ hành và nước mắm pha vừa miệng.',
   'Fluffy rice served with charcoal-grilled honey pork chop, pickled vegetables, scallion oil, and balanced dipping sauce.',
   38000, 'rice'),
  ('30000000-0000-0000-0000-000000000022'::uuid,
   'Cơm gà chiên nước mắm',
   'Crispy Fish-Sauce Chicken Rice',
   'Đùi gà chiên giòn áo sốt nước mắm tỏi ớt đậm đà, ăn kèm cơm nóng, dưa leo và canh rau.',
   'Crispy fried chicken drumstick glazed in savory garlic fish sauce, served with steamed rice, cucumber, and daily soup.',
   42000, 'comga')
) as demo(id, name_vi, name_en, description_vi, description_en, price_vnd, image_key)
where restaurant.id = '20000000-0000-0000-0000-000000000002'
  and restaurant.is_public
on conflict (id) do update
set (restaurant_id, name_vi, name_en, description_vi, description_en, price_vnd, image_key) =
    (excluded.restaurant_id, excluded.name_vi, excluded.name_en, excluded.description_vi,
     excluded.description_en, excluded.price_vnd, excluded.image_key)
where dish.is_public
  and (dish.restaurant_id, dish.name_vi, dish.name_en, dish.description_vi, dish.description_en, dish.price_vnd, dish.image_key)
      is distinct from
      (excluded.restaurant_id, excluded.name_vi, excluded.name_en, excluded.description_vi,
       excluded.description_en, excluded.price_vnd, excluded.image_key);

update public.restaurants as restaurant
set address = demo.address
from (values ('Khu Tân Lập, gần ĐH Khoa học Tự nhiên ĐHQG, P. Đông Hòa, TP. Dĩ An (khu vực Làng Đại học)'))
  as demo(address)
where restaurant.id = 'b7e4dc5d-22a8-4bb1-9301-f0f56db2fc0a'
  and restaurant.is_public
  and restaurant.address is distinct from demo.address;

insert into public.restaurant_areas (restaurant_id, area_id)
select 'b7e4dc5d-22a8-4bb1-9301-f0f56db2fc0a'::uuid, 'a5c2e53d-a5d3-4ead-af3e-7d02b65700f9'::uuid
where exists (
  select 1
  from public.restaurants
  where id = 'b7e4dc5d-22a8-4bb1-9301-f0f56db2fc0a'
    and is_public
)
and exists (
  select 1
  from public.areas
  where id = 'a5c2e53d-a5d3-4ead-af3e-7d02b65700f9'
)
on conflict (restaurant_id, area_id) do nothing;

update public.dishes as dish
set (name_vi, name_en, description_vi, description_en, price_vnd, image_key) =
    (demo.name_vi, demo.name_en, demo.description_vi, demo.description_en, demo.price_vnd, demo.image_key)
from (values
  ('432cc3f1-a807-4021-9b38-9b2e352ab026'::uuid,
   'Cơm tấm sườn nướng than',
   'Charcoal-Grilled Pork Chop Broken Rice',
   'Đĩa cơm tấm nóng với sườn nướng than thơm, mỡ hành, đồ chua và nước mắm kẹo đậm đà.',
   'Hot broken rice topped with charcoal-grilled pork chop, scallion oil, pickles, and rich sweet fish sauce.',
   35000, 'rice'),
  ('3ec0de71-5209-4e56-8a73-8bd8295a7dd2'::uuid,
   'Cơm tấm sườn ốp la',
   'Grilled Pork Chop & Fried Egg Broken Rice',
   'Cơm tấm sườn nướng kèm trứng ốp la lòng đào béo ngậy, dưa chua và canh rau nóng.',
   'Grilled pork chop broken rice paired with a runny sunny-side-up egg, pickles, and warm soup.',
   42000, 'rice')
) as demo(id, name_vi, name_en, description_vi, description_en, price_vnd, image_key)
where dish.id = demo.id
  and dish.restaurant_id = 'b7e4dc5d-22a8-4bb1-9301-f0f56db2fc0a'
  and dish.is_public
  and (dish.name_vi, dish.name_en, dish.description_vi, dish.description_en, dish.price_vnd, dish.image_key)
      is distinct from
      (demo.name_vi, demo.name_en, demo.description_vi, demo.description_en, demo.price_vnd, demo.image_key);

commit;
