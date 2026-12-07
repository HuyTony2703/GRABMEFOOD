# Frontend public — GRAB-6

React/TypeScript/Vite SSR đọc Supabase Data API trực tiếp bằng publishable key,
không gọi Catalog cũ cổng 8086 và không mang JWT admin vào public read.
GRAB-7 đã nối Auth/save/collections/random phía client và API Spring;
chưa nghiệm thu email/Google/recovery và RLS A/B thật qua luồng mới.
Bình luận vẫn thuộc task riêng.

## Chạy local

Không cần thêm package hay sửa `.env`. Đặt trong môi trường process PowerShell:

```powershell
$env:GMF_SUPABASE_URL = 'https://<project-ref>.supabase.co'
$env:GMF_SUPABASE_PUBLISHABLE_KEY = '<publishable-key>'
$env:GMF_PUBLIC_SITE_ORIGIN = 'http://127.0.0.1:4173'
npm test
npm run build
npm start
```

URL canonical/OG lấy từ `GMF_PUBLIC_SITE_ORIGIN`, không lấy từ Host header.
Nếu không cấu hình origin, không bịa URL canonical/ảnh tuyệt đối. Thiếu Data
API config hoặc upstream lỗi → 503; hidden/deleted → 404.
Publishable key không chứng thực user và không thay RLS.

Routes: `/`, `/quan/:id`, `/quan/:id/mon/:dishId`, `/bai-viet`,
`/bai-viet/:slug`, `/tuyen-chon`, `/tuyen-chon/:slug`. Query: `q`, `area`, `lang`.
Nội dung catalog được đọc lại từng request; không fallback fixtures.

## Kiểm chứng

Sau build, với cùng URL/key trong process:

```powershell
node ../database/checks/grab6-server-errors.mjs
node ../database/checks/grab6-browser.mjs
```

Browser check cần Chrome đã cài và seed GRAB-6 trên đúng project; chỉ đọc Cloud,
tự khởi động/dừng server local cổng 4240, tạo screenshot trong evidence.
Server-error check dùng cổng 4242, không gọi/ghi Cloud.

Ảnh là vector gốc của dự án được render thành PNG; credit và nguồn nằm tại
`public/assets/LICENSE.md`. Có nhãn minh họa, không phải ảnh thực tế tại quán.
Google Maps consumer embed dùng vị trí tham chiếu, giữ attribution và có nút
fallback ở góc; không cấu hình Maps Platform API/billing.

Evidence: [GRAB-6](../docs/evidence/grab6-public-ssr-2026-11-27/README.md).
Chưa deploy; không cam kết crawler đã index hoặc mạng/provider luôn sẵn sàng.

## Chạy GRAB-7 local

Trong process chạy Spring ở `backend/`, đặt cùng `GMF_SUPABASE_URL` và
`GMF_SUPABASE_PUBLISHABLE_KEY`, rồi chạy `.\mvnw.cmd spring-boot:run`.
Frontend mặc định chuyển `/api/collections...` và `/api/random` tới
`http://127.0.0.1:8080`; đổi bằng `GMF_BACKEND_ORIGIN` trong môi trường process
nếu cần. Không mở CORS rộng, không chuyển cookie hoặc credential admin.

Các trang `/tai-khoan`, `/tai-khoan/callback`, `/tai-khoan/khoi-phuc`,
`/bo-suu-tap`, `/random` chỉ SSR shell, noindex và no-store.
SDK Supabase PKCE dùng sessionStorage của tab; không đưa JWT hoặc OAuth code
vào SSR bootstrap. Từ thao tác lưu, đăng nhập xong quay lại và xác nhận lại.

Kiểm không đụng Cloud:

```powershell
# Sau frontend build và backend package:
node ..\database\checks\grab7-browser-local.mjs
```

Script dùng Chrome, frontend và Spring thật nhưng Supabase/Auth là fixture
in-memory; **không thay test Auth/RLS Cloud**. Tạo ảnh/kết quả tại
`docs/evidence/grab7-integration-2026-11-28/`.
