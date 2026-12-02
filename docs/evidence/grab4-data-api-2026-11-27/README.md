# GRAB-4 — kiểm lại sau schema GRAB-5

Target: `https://bdhavbwmxbttymerizvx.supabase.co`, ngày 2026-11-27.
Chỉ GET; không migration, tạo user hoặc thay cấu hình Cloud trong lần kiểm này.

## Kết quả

- `backend/`: môi trường process có URL/publishable key; chạy
  `.\mvnw.cmd -q test`. `DataApiSmokeTest`: 1 chạy, 0 lỗi, 0 skip;
  Spring context test cũng chạy thành công. GET
  `/rest/v1/restaurants?select=id&limit=1` phải trả **200**, không còn
  chấp nhận 404. Test cũ trỏ `catalog_restaurants` đã tái hiện thất bại
  trước khi sửa sang tên bảng hiện hành.
- `node database/checks/grab4-browser.mjs`, cùng hai biến môi trường:
  Chrome headless thực hiện fetch tại origin `http://127.0.0.1:4239`,
  HTTP **200**, **2 hàng**, tất cả `is_public=true`. Browser thực thi CORS
  thật; không phải fetch tool giả lập Origin.
- Auth hook cũ: owner xác nhận đã tắt trên Dashboard. GRAB-5 đã đăng nhập
  bằng JWT thật và chạy 39 check; xem
  [evidence GRAB-5](../grab5-cloud-migration-2026-11-27/README.md).

## Trust boundary và giới hạn

Chỉ dùng publishable key, không service_role/secret. Đây là hai phép kiểm
đường kết nối: browser local → Data API và HTTP client Java trong test
backend → Data API. Không tạo endpoint nghiệp vụ để ép task Done.
Không chứng minh frontend sản phẩm → Spring runtime → Data API hoặc hosting
production; frontend SSR còn gọi Catalog cũ cổng 8086.
Auth hook dựa trên xác nhận owner, không tuyên bố agent đã đọc Dashboard.
RLS A/B thuộc evidence GRAB-5, không suy ra từ smoke public.

GRAB-4 nghiệm thu đường kết nối theo mô tả Jira hiện hành; không nghiệm thu
tích hợp sản phẩm toàn hệ thống.
