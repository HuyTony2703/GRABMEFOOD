# GRAB-8 — Comments and Notifications Implementation Plan

**Trạng thái:** Done trên Jira, owner nghiệm thu 2026-12-03; không phải nghiệm
thu toàn hệ thống hoặc GRAB-9. Các ô RED lịch sử còn mở là thiếu bằng chứng
quy trình, không phải khẳng định đã chạy RED.

> Thực hiện theo [AGENTS](../../../AGENTS.md#skill-workflow); không tạo spec/task song song. Owner đã duyệt hai migration và evidence Cloud; ledger dưới đây ghi mốc thực tế, không xác nhận hồi tố test RED/CLI.

**Goal:** REQ-COM-01..03 và REQ-NOT-01..04 theo Jira GRAB-8.
**Architecture:** Spring Boot monolith xác minh caller thật; Data API dùng JWT user; transaction sự kiện–notification được đóng gói trong RPC PostgreSQL hẹp, không JDBC runtime, service_role hay backend GRAB-8 cũ.
**Tech Stack:** Java 21/Spring Boot, React/TypeScript/Vite, Supabase Auth/Data API/PostgreSQL/Realtime.
**Sources:** [PRD](../../PRD.md), [DOMAIN](../../DOMAIN.md), [APP-FLOWS](../../APP-FLOWS.md), [API](../../API.md), [DATABASE](../../DATABASE.md), [DESIGN](../../../DESIGN.md), Jira GRAB-8.

## Global Constraints and Gates

- [x] Owner duyệt cụ thể RPC, migration và tác động quyền dữ liệu trước khi áp Cloud (2026-12-02); không suy ra quyền thay Cloud khác.
- [ ] Không thêm JDBC/service_role, backend/SQL microservices cũ, broker, gateway hoặc package mới khi chưa được duyệt.
- [ ] Ràng buộc hai mốc BR-NOT-11: người nhận lưu lúc sự kiện và còn lưu lúc ghi; không dùng một lần SELECT rồi gửi sau nếu không có khóa/kiểm giao dịch.
- [ ] BR-COM-05 giới hạn comment đang TBD; giữ constraint 1..2000 hiện hành, không ghi thành business rule đã chốt.
- [ ] Không coi GRAB-5 proof hay fixture local là acceptance GRAB-8 Cloud; không chuyển Jira Done nếu Realtime/RLS A/B chưa chứng minh thật.
- [ ] Không commit/push/deploy, không ghi secret/email/user ID vào evidence; giữ nguyên thay đổi chưa commit khác.

## Design Decisions for Review

- Quyền đọc/ghi comment và inbox theo RLS hiện có; Spring kiểm Auth user, active, admin thật cho hành động quản trị. Không cho client gửi notification tùy ý.
- Sự kiện và thông báo cùng transaction bằng RPC theo từng loại; `security definer` chỉ khi không thể dùng invoker, khóa quyền execute và xác minh `auth.uid()`/admin trong hàm. Bản migration phải chứng minh không cấp đường admin cho user thường; tách hẳn migration/admin khỏi runtime user.
- Với saved target và món mới: tạo identity sự kiện trong transaction; chụp tập người nhận đã lưu, kiểm lại trạng thái save/active trước insert; distinct recipient và unique `(recipient_id,dedup_key)`. Khi bỏ lưu rồi lưu lại, không dùng sự kiện cũ để gửi muộn. Transaction đồng bộ không dùng hàng đợi/retry muộn; khi transaction thất bại không báo gửi thành công.
- Realtime chỉ là tín hiệu cập nhật; luôn refetch inbox qua quyền thật; mất kết nối và reconnect refetch. Đích đã xóa/ẩn hiển thị item với trạng thái không điều hướng, không lộ payload riêng. Phân trang mới nhất trước; retention 90 ngày đã duyệt ở GRAB-5, job purge là quyết định vận hành riêng.
- Admin gửi riêng hoặc broadcast tới active users; backend GRAB-8 chỉ cung cấp hành động gửi, không làm lại quản trị Catalog của GRAB-9. Các sự kiện Catalog (ẩn/xóa/thêm món) cần điểm gọi transaction từ đường ghi Catalog được duyệt; nếu GRAB-9 chưa có đường ghi thật thì chỉ kiểm RPC trên test fixture theo quyền riêng, không tuyên bố sự kiện UI admin end-to-end đã đạt.

## Review Focus

- RLS trên RPC security-definer không để user gửi tới người nhận khác hoặc giả admin.
- Bỏ lưu/lưu lại trong lúc phát sự kiện không nhận thông báo cũ; nhiều bộ chỉ một lần.
- Xóa parent/comment/target không dẫn người dùng tới nội dung sai hay tiết lộ dữ liệu đã ẩn.
- Tab Realtime reconnect/mất mạng không đánh dấu đã đọc hoặc mất thông báo.
- Token user bị khóa trước/giữa request không được đọc inbox, reply hay gửi admin.

### Task 1 — Contract và quyền giao dịch

- [ ] Viết test RED cho event→recipient, re-save, dedup, self-reply, last-admin/locked, quyền user thường; đối chiếu schema hiện có.
- [x] Trình diff migration/RPC/grants/RLS/publication và kế hoạch rollback cho owner duyệt riêng; không áp Cloud trước duyệt.
- [x] Triển khai migration nguồn mới và static/replay local sau khi duyệt phạm vi; chứng minh `security definer` không nhận recipient hoặc actor từ body thay cho caller.

### Task 2 — Comment/reply Spring

- [ ] Test RED: comment quán/món public, hidden/deleted, reply một cấp, sửa/xóa theo author, admin chỉ xóa, cascade reply, locked user và A/B denial.
- [x] Thêm controller/service Data API theo pattern `backend/.../collection/`; caller JWT user, projection rõ, không rò lỗi/secret.
- [x] Chạy Maven suite; kiểm denial trước và sau write; ghi evidence local khác Cloud.

### Task 3 — Notification generation và inbox API

- [ ] Test RED cho cả năm loại, recipient snapshot/kiểm lại, dedup nhiều bộ, không self-reply, active-only broadcast, no-write khi lỗi giao dịch.
- [x] Triển khai RPC transaction và Spring endpoints inbox/list/mark-one/mark-all/admin-send; quyền recipient và quyền admin ở cả Spring + DB.
- [x] Kiểm A/B, old token locked, direct Data API RPC denial, đích bị xóa trên Cloud sau khi owner duyệt migration/test fixture; fixture Data API/Spring dọn trong `finally`, notification dọn qua SQL sau chạy.

### Task 4 — Frontend UI và Realtime

- [x] Dùng Impeccable + UI UX Pro Max theo `DESIGN.md`; test RED comment/reply, loading/error/empty, bell unread, mark read/all, target unavailable, VI/EN, keyboard/mobile.
- [x] Kết nối Auth CSR/inbox cùng origin; Realtime recipient channel có quyền và refetch sau subscribe/reconnect, cleanup khi logout/đổi user.
- [x] Test component/build, rendered desktop/mobile; không suy ra Realtime Cloud từ mock.

### Task 5 — Acceptance GRAB-8

- [x] Local Maven/frontend/build/browser và static `git diff --check`; ghi lệnh, target và giới hạn.
- [x] Supabase thật: A/B/admin, ownership, đọc riêng, hai tab/reconnect, target deleted và locked old token bằng JWT; 5 loại/dedup ở tầng DB Cloud rollback + replay local. Không gộp tầng DB thành Catalog UI end-to-end (GRAB-9).
- [x] Trình evidence và dependency: owner đã duyệt 2026-12-03, yêu cầu hoàn tất GRAB-8; đối chiếu Jira giữ nguyên acceptance/dependency. Rà diff/secret/Git khi đóng.

## Progress

- 2026-11-28: owner duyệt **hướng** đồng bộ và ranh giới thiết kế GRAB-8; plan này chưa cấp quyền migration Cloud. GRAB-7 Jira Done, GRAB-8 To Do.
- Owner xác nhận plan và giao triển khai local; không yêu cầu upload Atlassian Artifacts. Đã soạn contract GRAB-8 trong `docs/API.md`; chưa áp migration/seed/Realtime trên Cloud và chưa coi contract là code chạy thật.
- Bắt đầu Task 2 local: test RED khi chưa có `CommentService` và
  `CommentController`; GREEN cho tạo comment quán public bằng Auth user thật
  ở upstream fixture, trim body và chặn empty/2001 ký tự/target không khả dụng.
  Mới có `POST /api/comments` (không phải toàn bộ Task 2). Maven suite 35 test,
  0 failure, 1 live smoke skip do không có cấu hình trong process; chưa kiểm
  Cloud, reply, edit/delete, UI hoặc notification event. Không chuyển GRAB-8 Done.
- Ruling: Data API nhiều HTTP request không có transaction chung; RPC PostgreSQL hẹp là đề xuất tối thiểu để giữ atomicity, cần owner duyệt diff quyền cụ thể trước khi áp.
- 2026-11-29 Task 2 local xong phần Spring: `GET /api/comments` trả cả reply,
  `PATCH` chỉ tác giả, `DELETE` tác giả hoặc admin (`rpc/is_admin`), reply một
  cấp, body 1..2000, target public. Test fixture phủ author/admin/non-admin;
  Maven 62 test, 0 failure, 1 live smoke skip.
- 2026-11-29 Task 3 local: `NotificationService`/`NotificationController`
  (`GET /api/notifications` + `target_path`, mark-one, mark-all,
  `POST /api/admin/notifications` single/broadcast). Draft migration
  `20261129_07_notification_events.sql`: trigger reply/xóa-admin/saved-target/
  món mới + RPC admin, dedup và hai mốc snapshot; replay checks viết ở
  `database/replay/30_notification_events.sql`. **Chưa chạy** vì máy không có
  Docker/PostgreSQL local; chưa áp Cloud, chưa chứng minh A/B/locked/RLS thật.
- 2026-11-29 Task 4 local: comment thread (tạo/reply/sửa/xóa, loading/error/
  empty), chuông chưa đọc, trang `/thong-bao`, đích `target_path=null` không
  điều hướng, Realtime chỉ refetch. Frontend 107 Vitest + 3 proxy pass,
  `tsc -b` pass; chưa kiểm rendered/realtime Cloud.
- 2026-12-02 Task 4/5 local hoàn tất: SQL replay PostgreSQL 17 Docker pass cả
  ba nhóm; browser Chrome thật + Spring JAR + fixture pass 16 bước (comment
  CRUD, cascade xóa, chuông, inbox, target thật/không khả dụng, mark-one,
  mark-all). Sửa lỗi channel Realtime trùng topic giữa chuông và inbox (thêm
  test hồi quy), sửa fixture ID comment 34 ký tự bị proxy UUID từ chối, và
  scope nút Save của form sửa. Frontend 109 Vitest, backend 64 test (1 skip),
  build đạt. Evidence: `docs/evidence/grab8-local-2026-11-29/`.
- 2026-12-02 bổ sung phạm vi replay và publication: thêm migration nháp
  `20261202_08_notification_realtime.sql` (chưa áp Cloud) và check bảng nằm
  trong `supabase_realtime`; replay thêm dedup nhiều bộ, bỏ lưu/lưu lại, reply
  lỗi không để lại thông báo, cascade xóa quán không gửi nhầm thông báo xóa
  comment. Cả ba nhóm replay pass lại. Diff Cloud và rollback đã trình ở
  `docs/DATABASE.md` mục 7.1; owner **duyệt nội dung diff** ngày 2026-12-02
  nhưng **chưa duyệt áp Cloud**, nên hai migration vẫn là bản nháp local.
- 2026-12-02 owner duyệt áp hai migration GRAB-8. Đã áp Cloud qua Supabase MCP
  (`20261202115643 grab8_notification_events`,
  `20261202115705 grab8_notification_realtime`). Kiểm cấu trúc đạt (6 function,
  5 trigger, publication). Acceptance tầng DB chạy trong transaction rollback
  với 3 tài khoản GRAB-5 đạt reply/self-reply/món mới/admin xóa/ẩn quán/
  broadcast/single send/non-admin bị từ chối/RLS đọc riêng/user khóa/direct
  insert; Data API publishable key: public read 200, notification/RPC 401.
  Sau chạy 0 residue. Evidence: `docs/evidence/grab8-cloud-2026-12-02/`.
- 2026-12-03 owner cấp file secret ngoài repo (3 tài khoản GRAB-5). Đã chạy
  acceptance thật: Auth/PostgREST 26/26 (reply, RLS A/B, ownership comment,
  mark-read, admin broadcast/direct, direct insert 403, admin xóa comment);
  Spring trên Cloud 16/16 (`target_path` thật/null, guards, mark-one/mark-all); locked-token 8/8
  (token cũ B bị từ chối, mở khóa lại đạt); Chrome thật hai tab 18/18
  (Realtime tăng không reload, tab offline không nhận, reconnect refetch đủ).
  Dọn fixture: 0 notification/comment/collection/saved_item. Script mới:
  `grab8-cloud-spring.mjs`, `grab8-cloud-realtime.mjs`, `grab8-cloud-locked.mjs`,
  `grab8-cloud-browser.mjs`. Evidence cập nhật tại
  `docs/evidence/grab8-cloud-2026-12-02/`.
- Còn mở: event Catalog GRAB-9 (ẩn/xóa quán-món, thêm món end-to-end) và job
  purge retention 90 ngày. Sau đó owner đã duyệt evidence và giao hoàn tất
  GRAB-8; không mở rộng sang implementation GRAB-9 hoặc bật Cron.
- Closing review 2026-12-03: ghi hướng Auth Admin + Storage/Cron vào nguồn
  chuẩn DECISIONS/API/SECURITY/OPERATIONS; không tạo plan trùng, không đổi
  Cloud/credential. Các ô test RED lịch sử chưa đủ bằng chứng vẫn để mở,
  không xác nhận hồi tố; kết quả acceptance dựa evidence đã chạy.
- Closing verification: `backend/.\mvnw.cmd -q test` 64 test (0 lỗi,
  1 skip); `frontend/npm test` 110 Vitest + 4 proxy pass; `npm run build`
  thành công. Jira comment `10161` ghi evidence/giới hạn; transition `41`
  trả `statusName: Done`. Không commit/push/deploy hoặc upload artifact.
