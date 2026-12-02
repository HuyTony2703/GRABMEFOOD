# GRAB-5 — schema replay local, 2026-11-27

**Mục tiêu:** kiểm SQL nháp chạy được từ PostgreSQL rỗng trước khi xin duyệt
áp Cloud. **Không có thao tác ghi Supabase Cloud** trong evidence này.

## Môi trường

- Docker `postgres:17-alpine`, container dùng một lần, volume chỉ đọc
  `database/`.
- Stub local tạo role `anon`/`authenticated`/`service_role`, schema `auth`,
  `auth.users` và `auth.uid()` đọc `request.jwt.claim.sub`.
- Thứ tự chạy: stub → 6 migration → `10_checks.sql` → `20_rls_checks.sql`,
  dừng ở lỗi đầu tiên (`ON_ERROR_STOP=1`).

Lệnh đầy đủ ở [`database/README.md`](../../../database/README.md).

## Kết quả

```text
local replay checks passed
local rls checks passed
REPLAY OK
```

Nội dung đã qua:

- 12 bảng tạo đúng thứ tự; FK composite giữ `saved_items` cùng loại với bộ.
- Grant mặc định đóng: `anon` không đọc `collections`/`notifications`/
  `account_states`; không role nào update cột comment ngoài `body`;
  notification chỉ update `read_at`.
- Policy mô phỏng bằng caller:
  - `anon` chỉ thấy 1 quán public, 1 món public, comment trên target public;
  - A chỉ thấy bộ của A, không sửa/xóa bộ B, không lưu target ẩn;
  - B thấy comment của mình trên target ẩn nhưng không xóa comment A;
  - C bị khóa vẫn đọc public nhưng không tạo bộ/comment, không thấy
    notification;
  - D admin đọc được quán ẩn, xóa comment người khác, không ghi trực tiếp
    `account_states`, không tự khóa mình;
  - sau khi D khóa A, A mất quyền ghi nhưng vẫn đọc public;
  - user không insert được notification.
- Trigger: reply cấp hai bị chặn; xóa món xóa comment của món; marker
  `saved_items` còn lại sau khi món bị xóa; admin active cuối không bị hạ
  quyền/xóa, hai admin thì hạ được.

## Lỗi phát hiện trong replay

Lần chạy đầu, `is_active`/`is_admin` dùng tham số trùng tên cột `user_id`,
khiến `where s.user_id = user_id` so cột với chính nó: mọi caller bị coi là
admin nếu tồn tại admin, và bị coi là khóa nếu tồn tại user khóa. Đã đổi tham
số thành `p_user_id` trước lần chạy cuối. Đây là lý do phải kiểm policy bằng
caller thay vì chỉ đọc DDL.

## Chưa chứng minh

- Supabase Cloud nhận migration, migration history và replay trên baseline
  Cloud.
- Auth/PostgREST/JWT thật, Auth hook trên Dashboard, email.
- Hai test account thật, dữ liệu public/hidden thật qua Data API.
- Spring/frontend gọi Data API.

Vì vậy GRAB-5 vẫn **To Do**; chưa có acceptance Cloud nào đạt.
