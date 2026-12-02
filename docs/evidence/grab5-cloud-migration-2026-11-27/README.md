# GRAB-5 — áp migration và seed trên Cloud, 2026-11-27

**Target:** `bdhavbwmxbttymerizvx` (`https://bdhavbwmxbttymerizvx.supabase.co`).
**Phạm vi được owner duyệt:** áp 6 migration, seed dữ liệu public/hidden, tạo
test user. **Không** đổi frontend, không deploy, không tắt xác thực email.

## Migration đã áp

| Version | Tên |
| --- | --- |
| `20261127114720` | `grab5_01_catalog` |
| `20261127114721` | `grab5_02_collections` |
| `20261127114737` | `grab5_03_community` |
| `20261127114739` | `grab5_04_accounts` |
| `20261127114741` | `grab5_05_notifications` |
| `20261127114743` | `grab5_06_security` |
| `20261127120427` | `grab5_revoke_rls_auto_enable_execute` |

Lần gọi `grab5_03_community` đầu tiên bị trùng version timestamp với
`grab5_02` nên Postgres từ chối trước khi chạy (không có thay đổi một phần);
gọi lại sau đó thành công. Migration 01–02 đã áp trước lỗi đó.

## Trạng thái schema sau áp

- `public` có **12 bảng sản phẩm**, tất cả `relrowsecurity = true`.
- **26 policy** trên 11 bảng; `account_states` cố ý **0 policy** (deny trực
  tiếp, chỉ vào qua RPC admin).
- `auth.users` = 0 tại thời điểm ghi evidence này.

## Seed đã ghi

| Bảng | Số dòng |
| --- | --- |
| `areas` | 3 |
| `restaurants` | 3 (2 public, 1 hidden) |
| `dishes` | 3 (1 public, 1 hidden, 1 public thuộc quán hidden) |
| `restaurant_areas` | 3 |
| `articles` | 2 (1 public, 1 hidden) |
| `editorial_selections` | 1 public |
| `selection_items` | 3 (1 trỏ quán hidden) |
| `collections`, `saved_items`, `comments`, `notifications`, `account_states` | 0 |

Nội dung seed là demo, không phải dữ liệu kiểm chứng của quán thật.

## Kiểm `anon` qua Data API thật

Dùng publishable key, `Origin: https://grabmefood.example`:

| Request | Kết quả |
| --- | --- |
| `GET /rest/v1/restaurants?select=slug,is_public` | 200, **2** hàng public; quán hidden không trả về |
| `GET /rest/v1/dishes?select=name_vi,is_public` | 200, **1** món public thuộc quán public |
| `GET /rest/v1/articles?select=slug` | 200, **1** bài public |
| `GET /rest/v1/selection_items` | 200, **2** mục khả dụng; mục trỏ quán hidden bị lọc |
| `GET /rest/v1/collections` | **401** permission denied |
| `GET /rest/v1/account_states` | **401** permission denied |
| `POST /rest/v1/restaurants` | **401** permission denied |

CORS trả đúng `Origin` đã gửi. Đây là Data API/PostgREST thật với role
`anon`, không phải harness local.

## Kiểm Auth/RLS bằng JWT thật

Owner tạo 3 user trong Dashboard (Auto Confirm). Agent thêm một dòng
`account_states.is_admin` cho user admin bằng SQL được duyệt, seed 2
notification demo, rồi chạy `database/checks/cloud-auth-rls.mjs` bằng password
grant thật. Secret file nằm ngoài repo, đã xóa sau khi chạy; evidence chỉ còn
UUID.

**Kết quả: 39/39 check đạt, 0 lỗi** (`cloud-auth-rls-results.json`). Nội dung:

- A tạo bộ riêng, chỉ thấy bộ của mình; không sửa/xóa bộ B, không tạo bộ
  mang `owner_id` B, không tự cấp admin, không gọi RPC admin.
- A lưu quán public; bị từ chối khi lưu quán hidden hoặc ghi vào bộ B.
- Ẩn quán đã lưu: marker `saved_items` vẫn còn cho A nhưng A và `anon` đều
  không đọc được payload; admin bật lại public sau test.
- A bình luận quán public; không bình luận được quán hidden; B không sửa/xóa
  được comment của A và comment vẫn còn; A sửa được comment của mình.
- Notification: A chỉ thấy thông báo của mình, đánh dấu đọc được; không đánh
  dấu được thông báo B; không insert được notification.
- Admin đọc quán hidden, xóa được comment của B; không ghi trực tiếp
  `account_states`; không tự khóa mình.
- Admin khóa A; **token cũ của A** vẫn đọc public nhưng không tạo bộ/comment
  và không đọc notification; admin mở khóa lại thành công.

Sau test, dữ liệu bộ/mục lưu/comment/notification test đã xóa; quán được trả
về public; còn 1 dòng admin của tài khoản test.

## Advisor sau thay đổi

- `rls_enabled_no_policy` trên `account_states`: **cố ý** (deny mặc định).
- `authenticated_security_definer_function_executable`:
  `is_active`, `is_admin` (policy cần gọi) và `admin_set_account_state`
  (tự kiểm admin + chống admin cuối) là **có chủ đích**.
- `anon_security_definer_function_executable`: `public.rls_auto_enable()`
  **không thuộc 6 migration này**; đây là object cũ còn sót trong `public`.
  Owner đã duyệt revoke `EXECUTE`; migration `grab5_revoke_rls_auto_enable_execute`
  đã chạy và advisor không còn cảnh báo này.

## Chưa đạt / giới hạn

- Chưa chạy lại 6 migration trên một baseline Cloud thứ hai; mới có replay
  PostgreSQL local và migration đã áp trên project chính.
- Chưa kiểm tranh chấp hai admin cùng lúc trên Cloud; trigger chống admin
  cuối mới được kiểm trong replay local.
- Notification được seed bằng SQL để kiểm recipient, **chưa** kiểm luồng sinh
  thông báo tự động cho 5 sự kiện.
- Auth hook mới là xác nhận của owner, chưa phải agent đọc cấu hình.
- 3 tài khoản test vẫn còn trong `auth.users`; MCP không có Auth Admin để xóa,
  cần owner xử lý nếu muốn dọn.
- Luồng xóa tài khoản nhiều bước và `pending/partial/complete` chưa làm.

Owner đã duyệt đóng GRAB-5 với các giới hạn trên; Jira đã chuyển **Done**.
Việc đóng issue không biến các mục chưa kiểm thành kết quả đã đạt.
