# GRAB-8 — evidence local (2026-12-02)

## Quyền và phạm vi

Owner giao thực hiện local tới khi hoàn thành GRAB-8. Chưa có quyền áp
migration/RPC/grants/publication lên Cloud, chưa deploy, chưa commit/push và
không dùng billing. Ngày 2026-12-02 owner duyệt **nội dung diff** nhưng chưa
duyệt áp Cloud. Toàn bộ kết quả dưới đây là **local**, không phải nghiệm
thu Cloud và không chứng minh Auth/RLS/Realtime thật.

## Kết quả đã chạy

| Tầng | Lệnh/công cụ | Kết quả và giới hạn |
| --- | --- | --- |
| Backend | `.\mvnw.cmd test` tại `backend/` | 64 test, 0 failure, 1 skip (live smoke không có cấu hình trong process) |
| Frontend | `npm test` tại `frontend/` | 110 Vitest + 4 proxy test đạt, gồm 2 test channel Realtime (topic riêng, refetch sau subscribe) |
| Build frontend | `npm run build` | TypeScript, client và SSR đạt |
| SQL replay | PostgreSQL 17 Docker, thứ tự ở `database/README.md` | `local replay checks passed`, `local rls checks passed`, `local notification event checks passed`; phủ cả publication Realtime |
| Browser local | `node ../database/checks/grab8-browser-local.mjs` tại `frontend/` | 16 kiểm/0 lỗi; Chrome thật → frontend production server → Spring JAR → Auth/Data API fixture in-memory; 50 GET và 6 write từ Spring tới fixture |
| Tĩnh | `git diff --check` | Không lỗi whitespace |

`local-browser-results.json` ghi 16 bước: login, empty state, tạo comment,
reply một cấp, sửa của chính mình, xác nhận xóa, xóa parent cascade reply,
empty state sau xóa, chuông 2 chưa đọc, trang `/thong-bao`, link đích thật,
đích không khả dụng không có link, mở link đích, mở notification đánh dấu đã
đọc, mark-all. Ảnh desktop 1280×900 và mobile 390×900 cho comments, inbox và
comments-deleted; script kiểm không tràn ngang.

Replay SQL `30_notification_events.sql` phủ thêm: một người lưu cùng đích
trong hai bộ chỉ nhận một thông báo; bỏ lưu trước sự kiện không nhận, lưu lại
trước sự kiện chỉ nhận một; user khóa không nhận broadcast hay sự kiện; reply
vượt 2000 ký tự bị từ chối và không để lại thông báo; admin xóa quán (kéo theo
comment qua trigger cleanup) không gửi nhầm thông báo xóa comment; bảng
`notifications` nằm trong publication `supabase_realtime` sau migration nháp
`20261202_08_notification_realtime.sql`. Đây vẫn là PostgreSQL local, không
phải Realtime Cloud.

## Lỗi phát hiện và đã sửa trong lượt này

1. **Channel Realtime trùng topic:** chuông và trang inbox cùng subscribe
   `gmf-notifications-<user>`; supabase-js trả lại channel đã subscribe nên
   gắn thêm `postgres_changes` ném lỗi và làm hỏng trang `/thong-bao`. Sửa:
   mỗi subscription dùng topic riêng, callback giữ qua ref; thêm test hồi quy
   mô phỏng đúng hành vi reuse của supabase-js.
2. **Fixture sinh ID comment 34 ký tự:** proxy chỉ cho UUID 36 ký tự, nên
   reply/sửa/xóa bị 404 và check cũ vô tình khớp chữ trong textarea. Sửa
   fixture sang UUID đủ 36 ký tự; assertion đọc `.comment__body` thay vì
   `document.body.textContent`; giờ reply/sửa/xóa thực sự round-trip qua Spring.
3. **Nút Save trùng nhãn:** nút lưu collection đứng trước form sửa comment;
   browser check bấm nhầm. Sửa helper bấm submit trong form chứa textarea sửa.
4. **Cột comment co còn 338px:** `margin-inline:auto` trên flex item làm section
   co theo nội dung thay vì đạt `max-width: 46rem`. Thêm `width: 100%`; đo lại
   đúng 736px và xem ảnh desktop/mobile.
5. **Nút thông báo phẳng bị viền:** `.account-page button` thắng selector
   `.notification__plain`, nên hàng thông báo không điều hướng hiện như nút có
   viền. Tăng specificity `.notification .notification__plain`; ảnh inbox đã
   đúng trạng thái phẳng, chỉ còn dot đỏ cho mục chưa đọc.

## Giới hạn

- Fixture in-memory, không phải Supabase Cloud; không chứng minh Auth/RLS/
  grants/Data API/Realtime thật, không có hai tab hay reconnect thật.
- Cascade reply khi xóa parent do fixture mô phỏng FK; phải kiểm lại trên
  PostgreSQL Cloud sau khi migration được duyệt và áp.
- Sự kiện saved-target và món mới phụ thuộc đường ghi Catalog GRAB-9; chưa có
  luồng admin end-to-end cho các sự kiện đó.
- Chưa áp migration `20261129_07_notification_events.sql`, RPC, grants hay
  publication Realtime (`20261202_08_notification_realtime.sql`) lên Cloud;
  hai file chỉ là bản nháp local chờ owner duyệt. Không chuyển GRAB-8 Done khi
  thiếu các kiểm Cloud nêu trong plan.

Không có token, email, mật khẩu hay user ID thật trong evidence.
