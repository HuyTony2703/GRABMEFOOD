# GRAB-6 — lựa chọn asset và địa điểm

Owner giao agent tự chọn toàn bộ ngày 2026-11-27, không cần review từng ảnh.
Không billing/deploy. Target Supabase: `bdhavbwmxbttymerizvx`.

## Ảnh dùng thật

Không dùng ảnh Wikimedia/Google/ảnh chụp quán. Nguồn Wikimedia đã nghiên cứu
nhưng download trả 429; **không** đưa các ảnh đó vào repo.

Hai minh họa gốc do dự án dựng bằng SVG, render thành PNG 1200×900 bằng Chrome
đã cài. Không dùng dịch vụ tạo ảnh ngoài, không có hình người hay logo bên thứ ba.
Nguồn vector và ghi chú quyền: `frontend/public/assets/LICENSE.md`.

| Ảnh | Nội dung | SHA256 PNG |
| --- | --- | --- |
| `pho.png` | Tô phở bò minh họa | `8BA1D06F8F849CFC91906ED45E66540D3653C432BA8516C4431A1A43FB4C254C` |
| `rice.png` | Đĩa cơm tấm minh họa | `94FAB4845BCE1DCD9987AF3327751992A4768F9B0755D685592CE84031BDE20F` |

UI ghi rõ không phải ảnh thực tế của quán/món. `image_key` do dữ liệu public
chọn, frontend chỉ nhận hai key đã biết; không nhận URL tùy ý. Không giả
ảnh cho hàng hidden/missing. OG dùng PNG và origin cấu hình server, không Host.
Không có Storage bucket/upload/hotlink runtime.

## Địa điểm tham chiếu

Quán thêm mới: **Cơm tấm Ngô Quyền 3 — tham chiếu**.
Tra cứu đường dẫn từ:
https://ganlang.vn/com-tam-ngo-quyen-lang-dai-hoc-nhieu-den-co-nao/

Link nguồn `https://goo.gl/maps/HH48PhC1fvjjanH76` đã resolve HTTP 200 tới
Google Maps “Quán Cơm Tấm Ngô Quyền 3”, tọa độ trong đường dẫn
`10.8741673,106.798463`, place CID `14711144814665560466`.
Link trực tiếp lưu: `https://www.google.com/maps?cid=14711144814665560466`.

Chỉ dùng tên/vị trí tham chiếu, không sao chép review/giá/ảnh hay cam kết
quán còn mở. Mô tả VI/EN nhấn mạnh thực đơn/giá là demo và chưa xác minh
vận hành. Hai món và giá do dự án soạn, không là thực đơn thực tế.

Google Maps consumer embed qua tọa độ; không dùng Maps Platform API, không
API key, không billing. Google Help hỗ trợ Share/Embed HTML:
https://support.google.com/maps/answer/144361?hl=en .
Không che/xóa attribution Google. Browser viewport đã thấy pin/nền bản đồ,
không chỉ dựa vào HTTP 200. Full-page Chrome có thể chụp iframe ngoài viewport
thành trắng; `map-viewport-390.png` và
`map-viewport-1280.png` là ảnh kiểm map tại viewport.

## Cloud và replay

- Migration `grab6_catalog_owned_media`, version **20261127141928**:
  thêm `image_key` nullable + check key cho restaurants/dishes/articles/selections.
  Không đổi RLS/grants hay Auth.
- SQL nguồn: `database/migrations/20261127_07_catalog_media.sql`.
- Seed nguồn: `database/seeds/grab6-public-demo.sql`; chỉ sửa fixture biết trước
  và thêm quán tham chiếu/món mới, không đụng dữ liệu user.
- Replay local 7 migration từ PostgreSQL rỗng + hai suite SQL DDL/RLS giả lập đạt.
  Không coi replay local là Auth/PostgREST Cloud.
- Advisor sau migration: giữ INFO intentional deny `account_states` và WARN
  authenticated security-definer ba hàm cũ; không phát hiện mở anon mới.
  Nguồn đọc advisor:
  https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable

## Xóa thật và đọc lại SSR

Tạo một fixture riêng `grab6-owned-deletion-check`, public restaurant + dish.
Qua HTTP SSR cổng 4241: cả hai route **200**. Xóa **đúng fixture do agent tạo**
bằng SQL có điều kiện id + slug; đọc lại hai route **404**, không còn tên
quán/món trong HTML. Đếm lại fixture restaurant = 0, fixture dish = 0.
Không xóa seed quán/món đã dùng cho các kiểm trước.
