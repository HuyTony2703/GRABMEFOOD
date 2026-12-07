# GRAB-8 — evidence Cloud (2026-12-02)

## Quyền và phạm vi

Owner duyệt nội dung diff và duyệt áp hai migration GRAB-8 ngày 2026-12-02.
Áp qua Supabase MCP `apply_migration` lên project `bdhavbwmxbttymerizvx`. Không
deploy, không commit/push, không bật billing, không tạo user/bucket/function.

## Migration đã áp

| Version | Name | Nguồn |
| --- | --- | --- |
| `20261202115643` | `grab8_notification_events` | `database/migrations/20261129_07_notification_events.sql` |
| `20261202115705` | `grab8_notification_realtime` | `database/migrations/20261202_08_notification_realtime.sql` |

Kiểm cấu trúc sau áp (SQL đọc `pg_proc`/`pg_trigger`/`pg_publication_tables`/
`information_schema`):

- 6 function GRAB-8 tồn tại; 5 trigger tồn tại.
- `public.notifications` nằm trong publication `supabase_realtime`.
- 2 policy notification cũ không đổi; `authenticated` không có INSERT trực
  tiếp trên `notifications`; `anon` không gọi được RPC admin; `authenticated`
  không gọi được trigger function.

## Acceptance tầng database trên Cloud

Chạy trong **một transaction kết thúc bằng `ROLLBACK`**, dùng 3 tài khoản có
sẵn từ GRAB-5 (1 admin active, 2 user active) qua claim `auth.uid()` và
`SET LOCAL ROLE authenticated`. Đây là kiểm schema/RLS/trigger trên Cloud thật,
**không phải** JWT/PostgREST thật. Fixture và notification tạo trong
transaction đã rollback; kiểm lại sau chạy: 0 notification, 0 comment, 0
collection, 0 fixture, 0 user bị khóa.

| Ca | Kết quả |
| --- | --- |
| B reply comment của A | A nhận đúng 1 `comment_reply`, B không nhận |
| A tự reply | không thêm thông báo |
| Món mới trên quán public | A và B mỗi người 1 `restaurant_new_dish` |
| Admin xóa comment của A | A nhận 1 `comment_removed_by_admin` |
| Ẩn quán A/B đã lưu | mỗi người 1 `saved_target_unavailable` |
| Admin broadcast | 3 user active nhận, đúng 1 dòng broadcast/người |
| Admin gửi riêng A | A nhận 1 dòng; B không nhận |
| User thường gọi 2 RPC admin | bị từ chối `insufficient_privilege` |
| A đọc notification của B | 0 dòng (RLS) |
| A tự INSERT notification | bị từ chối |
| B bị khóa trong transaction | đọc notification 0 dòng, ghi comment bị từ chối |
| Publication/grants | đúng như trên |

## Data API thật (publishable key, không đăng nhập)

| Request | Kết quả |
| --- | --- |
| `GET /rest/v1/restaurants?select=slug` | 200, trả quán public |
| `GET /rest/v1/notifications` | 401 `permission denied for table notifications` |
| `POST /rest/v1/rpc/admin_send_broadcast` | 401 `permission denied for function` |
| `POST /rest/v1/notifications` | 401 `permission denied for table notifications` |

## Auth/Data API thật với 3 tài khoản

Owner đặt file JSON ngoài repo (shape `{a,b,admin}`, không ghi vào evidence).
Script `database/checks/grab8-cloud-auth.mjs` đăng nhập bằng password grant thật
và gọi PostgREST bằng JWT; chạy 2026-12-03:

```powershell
node database/checks/grab8-cloud-auth.mjs
```

Kết quả **26/26 pass**:

| Ca | Kết quả |
| --- | --- |
| A/B tự tạo collection và lưu quán public | 201 |
| A tạo comment, B reply | 201 |
| A nhận `comment_reply` trỏ đúng comment reply | 1 dòng |
| B không nhận thông báo cho reply của chính mình | 0 dòng |
| B gọi RPC broadcast | 403 |
| Admin broadcast / gửi riêng A | 3 user / 1 dòng |
| A thấy broadcast + direct; B chỉ thấy broadcast | 2 / 1 dòng |
| A đọc notification của B | 0 dòng (RLS) |
| A PATCH mark-read notification của B | 204 nhưng B vẫn `read_at = null` |
| A mark-read notification của mình | lưu `read_at` |
| A INSERT notification trực tiếp | 403 |
| A tạo comment với `author_id` của B | 403 |
| B PATCH/DELETE comment của A | 204 nhưng body/comment của A không đổi |
| Admin xóa comment gốc của A | 204, A nhận `comment_removed_by_admin` |

## Spring Boot thật trên Cloud

Chạy JAR với `GMF_SUPABASE_URL`/`GMF_SUPABASE_PUBLISHABLE_KEY` trỏ Cloud, kiểm
trực tiếp bằng `database/checks/grab8-cloud-spring.mjs`. Tầng frontend proxy
cùng origin được kiểm riêng ở browser check dưới đây.
Kết quả **16/16 pass**: tạo comment/reply qua Spring; notification trả về có
`target_path = /quan/<id>` cho quán còn đọc được; mark-one lưu trạng thái;
non-admin gửi admin notification bị 403; broadcast/direct của admin đạt; admin
notice có `target_path = null`; thiếu auth bị 401; admin xóa comment gốc 204;
thông báo xóa có `target_path = null`; mark-all đạt.

## Realtime hai tab + mất kết nối/reconnect

`database/checks/grab8-cloud-browser.mjs` mở **hai Chrome headless độc lập**,
cùng đăng nhập A qua Auth thật, frontend production và Spring thật; admin gửi
notification qua RPC thật. Kết quả **18/18 pass**:

- Cả hai tab tự tăng số chưa đọc **không reload** sau lần gửi đầu.
- Tab 1 mở inbox thấy đúng nội dung và “1 unread notifications”.
- Tab 2 bị ngắt mạng: không nhận dòng thứ hai khi offline (vẫn 1).
- Tab 2 bật mạng lại: tự refetch khi `SUBSCRIBED` và lên 2, không mất thông báo.
- Không có lỗi runtime trong tab online.

Ảnh: `cloud-inbox-1280.png`; kết quả máy đọc: `cloud-browser-results.json`.

## Dọn fixture

Sau mỗi lần chạy, notification của fixture được xóa bằng kênh SQL quản trị đã
duyệt theo `startedAt` script in ra. Kiểm cuối: **0 notification, 0 comment,
0 collection, 0 saved_item**; 3 tài khoản GRAB-5 vẫn active, B được mở khóa lại
sau check locked-token. Không xóa user hay dữ liệu thật.

## Giới hạn

- Realtime/browser check là Chrome headless tự động, không phải thao tác tay;
  vẫn dùng Auth/RLS/Realtime/Spring/PostgREST thật trên Cloud.
- Check locked-token xác nhận token cũ của B bị từ chối sau khi admin khóa và
  hoạt động lại sau mở khóa; không thử token hết hạn theo thời gian.
- Event Catalog GRAB-9 (ẩn/xóa quán-món, thêm món end-to-end) chưa có luồng ghi.
- Chưa kiểm job purge retention 90 ngày và email/push (ngoài phạm vi GRAB-8).
- Owner đã nghiệm thu và giao hoàn tất; Jira Done chỉ cho GRAB-8,
  không bao gồm phần mở của GRAB-9/vận hành.

Không có token, email, mật khẩu hay UUID người dùng thật trong evidence này.
File secret do owner giữ ngoài repo; script đọc để đăng nhập nhưng không
in nội dung. Lần Realtime đầu không nhận event dù SUBSCRIBED; lần chạy lại
đạt 9/9. Nguyên nhân cold-start chỉ là giả thuyết, chưa chứng minh; script
Realtime có chờ/retry nên không dùng nó để cam kết không mất event.
Browser check không retry gửi fixture đã kiểm reconnect/refetch thực tế.

## Nghiệm thu

Owner duyệt evidence ngày 2026-12-03 và yêu cầu hoàn tất GRAB-8. Đối chiếu
Jira: Catalog admin end-to-end và Auth Admin lifecycle thuộc GRAB-9;
Cron retention là việc vận hành riêng, không âm thầm loại acceptance GRAB-8.
Jira GRAB-8 đã chuyển **Done** (transition 41); comment evidence `10161`.
Kiểm lại local trước đóng: Maven 64 test (0 lỗi, 1 skip), frontend 110 Vitest
+ 4 proxy pass, build client/SSR đạt. Không chạy lại Cloud mutation khi chỉ
đồng bộ tài liệu; bằng chứng Cloud phía trên là lượt đã được owner nghiệm thu.
