# Yêu cầu kỹ thuật — hướng monolith

React/TypeScript/Vite frontend được giữ; Java 21, Maven, một Spring Boot
backend và một Supabase project. Backend kết nối Data API. Backend/SQL cũ
không được tái sử dụng; không có năm build hoặc năm runtime.

Toolchain shell GRAB-3 đã pin Spring Boot 4.2.0, Java 21 và Maven Wrapper
3.10.2 trong [`backend/`](../backend/README.md). Chỉ có Spring Web MVC và
test khởi động context; chưa có contract, client Data API, credentials,
hosting hoặc API nghiệp vụ. Không gọi backend shell là tích hợp Supabase.
Build/test frontend hiện có không chứng minh tích hợp sản phẩm với database
mới; hosting chỉ chọn sau khi kiểm điều kiện miễn phí.

Một nguồn migration cho schema ứng dụng mới; giữ migration history đã chạy
trên Cloud để có thể giải thích trạng thái cũ và migration chuyển đổi.
Không khởi tạo/reset project Supabase hay thay secret/config ngoài phạm vi duyệt.

## GRAB-4 — kiểm tra đường kết nối chỉ đọc

Kiểm lại sau GRAB-5: Java HTTP client đọc bảng `restaurants` trả 200,
live test 1/1 không skip; Chrome tại origin local `http://127.0.0.1:4239`
đọc được 2 hàng public qua CORS thật. Không chấp nhận 404 làm acceptance.
Xem [evidence hiện hành](evidence/grab4-data-api-2026-11-27/README.md).
Hook cũ do owner xác nhận đã tắt; GRAB-5 đã kiểm Auth/RLS thật.
Các kết quả 404 dưới đây là **lịch sử trước schema**, không còn trạng thái hiện tại.

Target `https://bdhavbwmxbttymerizvx.supabase.co`, ngày 2026-11-27:

- Browser Chrome headless ở `about:blank` (origin `null`) gửi GET tới
  `/rest/v1/catalog_restaurants?select=id&limit=1` với publishable key:
  HTTP **404**, code **PGRST205**. CORS preflight `OPTIONS` trả 200, cho phép
  header `apikey`. Đây là browser context thật nhưng **không phải** frontend
  đang chạy hoặc origin hosting cuối cùng.
- Test `backend/src/test/java/vn/grabmefood/DataApiSmokeTest.java` chạy bằng
  Java HTTP client với URL/publishable key chỉ trong môi trường process:
  HTTP **404/PGRST205**, 1 test live chạy, 0 skipped. Không có HTTP endpoint
  nghiệp vụ của Spring trong GRAB-4; request được gửi từ test Java của backend,
  không chứng minh frontend → backend → Data API.
- GET qua tool với `Origin: http://127.0.0.1:4173` cũng trả
  **404/PGRST205**; đây chỉ là mô phỏng Origin, không thay thử từ app thật.
  `public` hiện có 0 bảng/view sản phẩm; 0 Auth user và 0 Storage bucket.

**Giới hạn:** 404 ở bảng chưa tồn tại chỉ chứng minh DNS/TLS, CORS/request,
publishable key tới PostgREST và lỗi schema được nhận diện. Chưa chứng minh
đọc/ghi dữ liệu sản phẩm, phân quyền Auth/RLS A/B hay cấu hình Auth hook
Dashboard. Không tạo tài nguyên Cloud để ép task Done. Giữ GRAB-4 To Do;
khi có schema GRAB-5 được duyệt và Auth hook đã xác minh thì kiểm lại bằng
request thật, không dùng proof cũ làm acceptance mới.
