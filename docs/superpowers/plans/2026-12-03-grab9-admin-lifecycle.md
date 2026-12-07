# GRAB-9 — Admin lifecycle implementation plan

> Thực thi inline theo AGENTS.md#skill-workflow, TDD và verification.
> Không commit/push/deploy, cài package hoặc thay Cloud từ plan này.

**Goal:** REQ-ADM-01..05 trong một Spring Boot + Supabase Data API/Auth Admin.
**Sources:** PRD, DOMAIN (BR-LIFE, BR-ACC), API, SECURITY, OPERATIONS.
**Architecture:** Catalog dùng JWT admin và RLS; Auth Admin chỉ trong Spring
sau xác minh caller. Không dùng secret để thay kiểm quyền của thao tác thường.
**Tech stack:** Java 21/Spring Boot, React/TypeScript, Supabase.

**Trạng thái hiện hành:** owner nghiệm thu 2026-12-06; Jira GRAB-9 **Done**
(transition41, comment evidence10194). Các gate “chưa duyệt/chưa Done”
trong ledger phía dưới là lịch sử từng lát cắt, không là trạng thái hiện tại.
Không có quyền commit/push/deploy từ nghiệm thu này.

## Quyết định và giới hạn

- Owner đã duyệt tiếp tục thực thi; ban/unban/delete kết hợp trạng thái/RLS.
- BR-LIFE-06: bật lại quán giữ nguyên cờ public riêng của món.
- BR-ACC-06: xóa notification riêng; của người khác giữ 90 ngày;
  biên nhận tối thiểu dọn 30 ngày sau complete.
- Không xóa user/bucket/object hay áp migration Cloud khi chưa duyệt riêng.
- Các bước backend local dưới đây không chứng minh RLS/trigger Cloud.
- Không thêm MFA, tìm kiếm mới hay Cron Cloud vào phạm vi ngầm.

## Task 1 — Catalog admin list và visibility local

Files: `backend/.../admin/CatalogAdminService.java`,
`CatalogAdminController.java` và test tương ứng.

Interfaces: `list(auth, kind)` và `setVisibility(auth, kind, id, boolean)`
trả danh sách row Data API; kind chỉ restaurant/dish/article/editorial_selection.
Spring xác minh active + admin trước bất kỳ đọc/ghi Catalog.
Không sửa cờ dish khi ẩn/bật restaurant. Khi public: giữ published_at đã có,
chỉ đặt mới khi chưa có. PATCH không có row phải 404, không giả thành công.

- [x] Test RED: non-admin/locked không đọc ghi; kind lạ bị từ chối;
  bật lại restaurant chỉ PATCH restaurant; giữ published_at; missing row;
  denial upstream không thành thành công.
- [x] Chạy `.\mvnw.cmd -q '-Dtest=CatalogAdminServiceTest' test` thấy RED.
- [x] Implement service/controller theo pattern community, no-store,
  lỗi upstream không lộ body, whitelist resource/fields.
- [x] Chạy test service/controller + toàn bộ `.\mvnw.cmd -q test`.

## Task 2 — Catalog CRUD và lifecycle transaction

- [x] Slice tạo/sửa core content: `CatalogContent.validate(kind, input, create)`,
  `CatalogAdminService.create(auth, kind, input)` / `update(auth, kind, id, input)`,
  controller POST/PATCH, frontend proxy; contract theo docs/API.md.
- [x] Slice relations local: `CatalogRelationsService`/`Controller`, list
  khu vực, thêm/xóa liên kết quán-khu vực và selection-item, xác nhận write.
  Map fields hỗ trợ theo allowlist provider hiện hành, không thêm provider.
- [x] Chốt contract nguồn API cho tạo/sửa quán, món, bài viết, tuyển chọn,
  membership/khu vực và projection, validation VI/EN theo schema.
- [x] TDD transaction xóa, giữ saved marker, cascade comments/replies;
  xác nhận notifications không trùng và không gửi nhầm khi cascade.
- [x] Thiết kế tiến trình deletion + retry và test failure từng bước;
  không coi DELETE một bảng là complete toàn bộ Storage.
- [x] Replay migration nguồn mới local; diff/grants/rollback Cloud chờ duyệt riêng.

## Task 3 — Account lifecycle/Auth Admin

- [x] Transport server-only `SupabaseAuthAdmin` qua fixture HTTP: ban/unban/
  hard-delete; không auto-wire/expose khi chưa có lifecycle guards/receipts.
- [x] Regression local is_active sau Auth hard delete; migration nháp
  `20261203_09_account_presence.sql`, không sửa migration đã áp.
- [x] Migration nháp `20261203_10_account_operations.sql`: receipt, reserve
  Auth-JWT, server-only complete/fail/purge, đóng authenticated RPC cũ.
- [x] Replay local guard/idempotency/Auth confirmation/partial/retention;
  test hai admin REPEATABLE READ có barrier trước cạnh tranh.
- [x] Nối service/controller local và proxy: reservation JWT, Auth Admin và
  DB completion/failure; delete production vẫn chặn khi thiếu cleanup.
- [x] Chốt contract tiến trình, khóa chống race admin cuối, retry/idempotency,
  hạn ban kỹ thuật và cách xử lý request trực tiếp RPC cũ.
- [x] TDD fail-closed khi Auth timeout, không tự mở khóa DB khi chưa unban,
  không tự khóa/xóa, admin cuối concurrent; kiểm JWT sau xóa không active.
- [x] Tích hợp Auth Admin HTTP server-only bằng credential riêng được cấp;
  không đổi .env. Cleanup theo BR-ACC-05/06, receipts ngoài FK cascade user.
- [x] Kiểm local qua fixture; Cloud cần owner duyệt target/credential riêng.

## Task 4 — Storage + admin UI

- [x] Khảo sát quota Free và contract signed upload bằng SDK 2.119.2 hiện có.
- [x] Owner chọn A upload JWT + RLS, không signed capability còn hạn
  sau khóa. Chi tiết đề xuất ở API/SECURITY/OPERATIONS; chưa tự đổi quyền.
- [x] Kiểm free quota, thiết kế bucket/policy + JWT upload (owner chọn A), validation
  nội dung/size, staging cleanup; tạo bucket Cloud vẫn chờ duyệt riêng.
- [x] Dùng Impeccable/UI UX Pro Max bám DESIGN/APP-FLOWS; frontend proxy
  whitelist, trang admin/confirmation/pending/partial/retry VI/EN.
- [x] Browser desktop/mobile thật; quyền user thường gọi thẳng API bị chặn.

## Task 5 — Acceptance

- [x] Local suite/build/replay/browser; review diff/secret.
- [x] Cloud đúng quyền đã duyệt: A/B/admin, Auth Admin, Storage, retry thật,
  snapshot trước/sau; cleanup fixture. Race admin cuối/Catalog chạy trên
  PostgreSQL local/schema thật; owner đã chấp nhận giới hạn chưa Cloud concurrent.
- [x] Owner nghiệm thu trước Jira Done; GRAB-9 đã Done ngày 2026-12-06.

## Gói local owner duyệt 2026-12-04 — bổ sung Task2/3/4

Nguồn thiết kế: cuối mục Storage trong API.md; không tạo plan/spec song song.
Giữ worktree hiện hành và ledger vì có thay đổi chưa commit; không commit.

- [x] SQL RED/GREEN: `database/replay/70_catalog_operations.sql`, migration
  `20261204_12_catalog_operations.sql`. `begin_catalog_operation` JWT reserve/
  read; `claim/apply/finish/fail_catalog_operation` chỉ service_role. Registry
  asset không thuộc uploader; receipt view không lộ executor token.
- [x] Guard DB serialize Catalog mutation, không trực tiếp gán key upload/
  xóa qua DML client; freeze cả quán/món/relations. Test idempotency, foreign
  actor, mất quyền trước attach, target đang xóa, saved marker/comments/
  notification dedup và asset còn reference không bị cleanup.
- [x] Backend TDD `CatalogLifecycleService`/Controller, POST commands và GET
  receipts qua proxy; Storage publish snapshot sạch, cleanup đúng allowlist,
  no-store/200complete/202partial/503unconfirmed. Test lỗi từng bước.
- [x] Recovery account server-only: đọc trạng thái tối thiểu và complete chỉ
  sau xác nhận executor cũ đã quiescent; dry-run và confirm riêng; không
  auto-reclaim hoặc đưa execution token ra client.
- [x] UI TDD + browser thật: JWT staging upload, delete confirmation,
  pending/partial/receipt retry; VI/EN, desktop/mobile. Không hứa replay Auth.
- [x] Chạy local suite/build/replay/browser và review toàn bộ phần mới; gói
  Cloud cuối gồm migrations/grants/buckets/config/target+cleanup trình riêng.

Pre-flight: registry cấp immutable key cho publish và cleanup dùng cùng key;
receipt snapshot giữ target/assets qua DB delete; direct DML không được
vượt guard. Recovery Auth không được dùng claim expiry của Storage để
quyết định phát lại Auth. Các bước Cloud và owner acceptance vẫn chưa duyệt.

## Review focus

- Admin mất quyền giữa kiểm Spring và write: DB phải kiểm lại theo caller.
- PATCH rỗng/timeout không được báo thành công.
- Không tự bật món ẩn riêng khi public lại quán.
- Xóa Auth làm mất account_states không được khiến JWT cũ thành active.
- Auth/Storage không chung transaction DB: cần receipt và retry fail-closed.

## Ledger

- 2026-12-03: bắt đầu Task 1 local; không thay Cloud hoặc credential.
  Task 2..4 còn cần contract chi tiết, không dùng plan làm quyền quyết định
  các TBD sản phẩm. Giữ workspace hiện hành có thay đổi chưa commit của owner.
- Task 1 local complete: service/controller, same-origin proxy whitelist.
  RED thiếu class cho Java; proxy assertion 404→200. Bổ sung coverage sau
  GREEN cho first publication/empty PATCH. Maven 81 test (0 lỗi, 1 skip),
  frontend 110 Vitest + 5 proxy pass, build client/SSR đạt.
  Evidence: `docs/evidence/grab9-local-2026-12-03/README.md`.
  Chưa nghiệm thu GRAB-9; Task 2..5 vẫn mở.
- Task 2 core-content slice local: test validation/service RED thiếu class/
  method; HTTP RED 405/404 trước route; proxy RED 404 trước whitelist.
  GREEN toàn backend 97 test (0 lỗi, 1 skip); frontend 110 Vitest + 5 proxy.
  Không có migration, seed, Auth Admin, Storage hay Cloud mutation.
  API nguồn mô tả rõ fields chưa hỗ trợ; Task 2 chưa complete vì còn
  membership/khu vực, map fields và deletion lifecycle.
- Relations/map slice local: Java RED thiếu class và map bị reject do
  fields chưa hỗ trợ; proxy RED 404. GREEN Maven 112 test (0 lỗi, 1 skip),
  frontend 110 Vitest + 6 proxy. Contract/API và evidence đã cập nhật.
  Membership thêm/xóa đã có; chưa reorder, CRUD area, delete lifecycle hoặc
  kiểm race target đa hình trên Cloud. Task 2 vẫn chưa complete.
- Account transport: RED thiếu class, GREEN 8 test HTTP fixture; toàn Maven
  120 test (0 lỗi, 1 skip). Không credential thật, không Auth Cloud mutation.
- Local regression tái hiện is_active true sau Auth delete (giữ claim cũ);
  migration nháp kiểm existence auth.users làm check đạt. Chưa áp Cloud.
- Quyền cần owner duyệt: đóng surface authenticated gọi RPC đổi state cũ,
  thay bằng reservation/receipts và server-only completion. Đề xuất ở API;
  chưa sửa grants hay coi Auth transport là lifecycle hoàn chỉnh.
- Owner sau đó “duyệt toàn bộ” thay quyền và kiểm local; giữ cổng Cloud riêng.
  SQL 10 mới đã chạy local: pending/partial/complete, receipt sống sau Auth
  delete, reject complete khi Auth chưa xác nhận, idempotency và purge30 ngày.
  Script50 RED thiếu table; purge test RED thiếu function trước áp bản cuối.
  Replay20 chuyển sang reservation mới, không sửa evidence lịch sử.
- Concurrency local: `node database/checks/grab9-admin-race.mjs`, hai session
  REPEATABLE READ lấy snapshot trước cùng barrier; 1 commit, 1 fail-closed,
  còn 1 active admin. Đây là kiểm SQL local, không Auth Admin Cloud.
- Final replay từ DB rỗng: 5 nhóm SQL (10/20/30/40/50) pass; Maven 120 test
  (0 lỗi, 1 skip). Chưa nối Spring orchestration/endpoint hoặc Storage;
  không coi Task3 complete, không apply Cloud hoặc Jira Done.
- Orchestration local: service/controller RED thiếu class, proxy RED 404;
  test controller ban đầu lỗi Mockito restub exception, đã tách hai test.
- Review độc lập phát hiện HIGH stale retry có thể reban sau unlock mới.
  Test barrier `staleRetryCannotRebanAfterACompletedUnlock` RED
  (expected false, actual true) rồi GREEN sau claim bền vững trong DB.
  Complete/fail cần execution token; public projection không lộ token.
- Ruling: không auto-expire/reclaim execution claim khi Auth outcome chưa rõ —
  Auth không có fencing DB, lease có thể để request cũ chạy trễ —
  chi phí: partial cần reconciliation vận hành, chưa có UI auto-recovery.
- Final local: Maven 140 test (0 lỗi, 1 skip); frontend 110 Vitest + 7 proxy
  pass; build client/SSR pass; replay 5 nhóm SQL từ DB rỗng pass.
  Review chỉ slice orchestration; Cloud/UI/Storage/ops recovery vẫn mở.
- Storage recon: đọc pricing chính thức (Free 1GB storage, 5GB egress +
  5GB cached, max upload50MB, không Image Transformations) và SDK source
  storage-js2.119.2 (signed URL upload không cần auth thêm, valid2h).
  Chưa thử Cloud, chưa đổi code. Dừng riêng cổng chọn phương thức upload
  vì signed capability không tương đương chặn phiên cũ qua RLS.
- Owner chọn A: cập nhật DECISIONS/API/SECURITY/OPERATIONS; triển khai local
  validator JPEG/PNG cấu hình byte/pixel, không đặt default sản phẩm.
  Java RED thiếu class rồi GREEN 9 tests. Policy nháp11: JWT active/admin/
  owner/path, không overwrite/public write; SQL60 RED thiếu policy rồi GREEN.
  Maven149 test (0 lỗi,1skip), 6 nhóm SQL replay (10..60) pass.
  Chưa tạo bucket, upload/publish endpoint, đổi image_key hoặc gọi Cloud.
- UI Catalog slice local: thêm route private `/quan-tri`, VI/EN,
  list/create/edit/visibility, xác nhận chứa tên target, denied/loading/empty/
  refresh khi write chưa xác nhận. Không tự retry write chưa rõ kết quả.
  RED ban đầu thiếu component/route/403 mapping; GREEN 119 Vitest + 7 proxy.
  Regression xác nhận tên target RED rồi GREEN. Maven package149 test
  (0 failures/errors,1skip); build client/SSR và Chrome chạy lại đạt sau regression copy.
  Chrome thật qua proxy → Spring → HTTP fixture: 8 checks,3 writes,0 lỗi,
  screenshot1280/390 không overflow. Chưa Cloud hay UI lifecycle/Storage.
  Đã nạp Impeccable, chạy context và xem render; UI UX Pro Max script
  tìm confirmation/recovery đã chạy. Không tạo PRODUCT/design system khác.
- Owner duyệt JPEG/PNG 5 MiB/20 megapixel và ownership public thuộc Catalog;
  xóa tài khoản chỉ dọn staging riêng. Ghi DECISIONS/API/OPERATIONS, không Cloud.
- Storage transport local RED thiếu class; cleanup RED thiếu method; wiring
  RED thiếu constructor config. GREEN: GET staging caller JWT, validate
  exact snapshot, POST sanitized bytes server-only/no-upsert; cleanup
  list/delete/list prefix target, không public bucket. Config bucket không
  default, thiếu config vẫn chặn delete trước reserve. HTTP fixture nối
  controller → reserve/claim → Storage → Auth → complete; Storage lỗi ra
  partial và không gọi Auth delete. Không thay env hoặc cấp credential.
- Regression invalid provider MIME RED lộ InvalidMediaTypeException;
  chuyển thành Unavailable không cause rồi GREEN. Suite Maven169 tests,
  0 failures/errors,1skip. Chưa endpoint publish/attach/recovery, migration
  image_key, UI upload/lifecycle hoặc Storage/Auth/RLS Cloud; task vẫn mở.
- 2026-12-04: tiếp tục inline theo yêu cầu làm đến Done. Account UI dùng
  contract đã có: targetUUID/action, confirmation tác động, requestUUID bền
  ở backend, pending/partial/complete và đọc receipt bằng ID khi quay lại.
  Không auto retry Auth, không tự mở claim. RED thiếu component và route
  reachability; GREEN127 Vitest+7proxy, build client/SSR. Chrome qua Spring
  fixture11checks/0fail,3Catalog writes,2Auth calls; đọc receipt không gọi Auth.
- Regression UI: đổi action sau complete còn hiển thị complete cũ; test RED
  rồi xóa result cũ khi đổi action/target. Chạy lại revision cuối:128Vitest+
  7proxy pass, build client/SSR pass, Chrome11checks/0fail. Backend package
  cũng đạt; không thay SQL trong lượt UI này.
- Recon Cloud chỉ đọc: get_project_url xác nhận target
  bdhavbwmxbttymerizvx.supabase.co; inventory storage.objects.owner_id=text,
  0buckets/0objects/0policies trên objects/buckets. Không mutation, không
  credential hoặc query dữ liệu user. Lượt SQL nhiều statement chỉ trả
  statement cuối; đã đổi một SELECT jsonb inventory để lấy đầy đủ kết quả.
- Cổng thiết kế quyền dữ liệu còn mở: registry/receipt publish, receipt/
  freeze xóa Catalog và recovery server-only. Đề xuất gộp tại cuối mục Storage
  trong API.md, chờ owner duyệt local; không coi đây là quyền Cloud.
- Owner duyệt gói local 2026-12-04; đã triển khai SQL12 registry/receipt/
  freeze, SQL13 recovery service_role + CLI, SQL14 cancelled/cancellation/
  fan-out notification. Race REPEATABLE READ lộ advisory lock cũ không làm mới
  snapshot; thêm mutex row + `lock_catalog_lifecycle()`, catalog race harness
  1 commit/1 fail-closed. Replay DB rỗng 11 nhóm pass.
- Catalog lifecycle Spring + Storage publish/cleanup, receipt reader, relation
  UI/reorder, comment moderation; CommentService DELETE rỗng fail-closed.
  `CatalogLifecycleService` 200/202/503, không auto retry Auth. Browser thật
  29 checks/0 fail: publish ảnh, cleanup, partial, recovery dry-run/cancel,
  restart Spring, receipt theo ID, khu vực, xóa bình luận người khác.
- Review độc lập read-only verdict Request changes: fix definitive 400/403/
  404/409 sau upload từng để staging mồ côi + khóa UI vĩnh viễn; nay phân biệt
  lỗi dứt điểm với outcome chưa xác nhận, dọn staging của chính mình, giải
  phóng request ID. `CommentService.update` fail-closed khi PATCH 0/>1 row.
  Thêm đóng kết quả Catalog và bản địa hóa receipt. RED 3 component + 1 Java
  test rồi GREEN. Giữ grant `catalog_is_frozen`/`lock_catalog_lifecycle` cho
  authenticated vì trigger guard chạy theo caller (thu hồi làm replay 30 fail).
- Kiểm cuối local: Maven package **193 test (0 lỗi,1 skip)**; frontend
  **148 Vitest + 8 proxy**; build client/SSR đạt; replay 11 nhóm + catalog
  race pass; browser 29 checks/0 fail; `git diff --check` sạch (chỉ LF/CRLF).
- Cloud 2026-12-04 (owner duyệt): áp migration 09–14 lên target
  `bdhavbwmxbttymerizvx`; tạo `gmf-staging` private + `gmf-public` public,
  5 MiB, JPEG/PNG; 3 policy staging. Kiểm cấu trúc/grant khớp local; test RLS/
  Storage thật bằng user test ngoài repo **20/20** (non-admin bị từ chối,
  client không đọc bảng nội bộ, direct DELETE 403, staging ownership đúng,
  object xóa thì `storage.objects`=0). Evidence: README mục Áp dụng Cloud.
- Còn mở: Auth Admin ban/unban/hard-delete và publish Catalog end-to-end cần
  `GMF_SUPABASE_SECRET_KEY` + `GMF_ACCOUNT_BAN_DURATION` qua kênh secret;
  recovery vận hành; owner nghiệm thu. Comment trên nội dung ẩn chưa đọc được
  qua policy public hiện hành. GRAB-9 chưa Done.
- 2026-12-06: owner đã set User environment; build Maven exit 0, Auth Cloud
  qua Spring **9/9** cho test b ban/unban (đã mở lại; không xóa user).
  Catalog publish Cloud chưa đạt: pending/unclaimed khi RPC lỗi, sau đó
  partial/claimed/db_applied=false. Chưa xác định nguyên nhân transport;
  staging đọc/validate được. Recovery dry-run + cancel sau dừng executor,
  rồi xóa fixture ẩn qua Spring thành công. SQL hậu kiểm 0 Storage object,
  0 bài fixture, account lock/unlock complete. Secret không còn là blocker;
  blocker hiện tại là publish Cloud, acceptance frontend thật và nghiệm thu.
  Chi tiết trong evidence mục Kiểm Cloud qua Spring — 2026-12-06.
- 2026-12-06 tiếp: xác định connect timeout Java ~5s; shared transport
  connect15s/read30s, no redirect/retry Auth. RED 2 transport test → GREEN.
  Cold network vẫn có thể 503; không hứa loại bỏ outage.
- Final review Request changes với 2 Important: giữ ID khi POST/read denial
  hoặc session_changed, không suy ra chưa reserve và không dọn staging sớm.
  21 RED→GREEN; phát hiện 4 file bị ghi lại bản cũ, owner duyệt áp lại,
  lặp RED→GREEN và kiểm SHA-256 sau build.
- Ruling: ưu tiên giữ binding fail-closed kể cả generic HTTP 400/403/404;
  không có tín hiệu chứng minh trước reserve. Chi phí: operator khôi phục
  thủ công nếu thực sự không có receipt sau quiescence.
- Owner duyệt user synthetic mới để hard-delete (không xóa b): Cloud lifecycle
  43/43 đạt, private data/replies/notification/staging đã dọn, retry đúng ID
  complete và JWT cũ bị từ chối. Ban/unban b qua Spring 9/9.
- Owner duyệt moderation hidden: SQL16 active-admin SELECT comments + Spring
  moderation=true + UI đọc/xóa; SQL/Java/component RED→GREEN; đã apply Cloud.
  Không cho admin sửa lời người khác, không mở hidden cho ordinary/anon.
- Verification hiện hành: Maven198 (0 lỗi,1skip), Vitest167+8proxy,
  build client/SSR; 12 nhóm replay; race account/catalog local đạt.
  Chrome local29, Cloud45 (gồm injected denial sau commit và moderation hidden).
  JSON evidence tại README GRAB-9; không gọi race local là race Cloud.
- Final minor deferred: header SQL09–14 cũ ghi local/chưa Cloud; trạng thái
  apply theo ledger/evidence hiện hành, không reapply SQL để sửa comment.
- Còn cổng owner nghiệm thu: đề nghị chấp nhận race kiểm local với schema thật
  (chưa Cloud concurrent), giữ giới hạn network/ops recovery/không Cron hoặc
  release; trước duyệt này Task5/Jira chưa Done.
- Owner sau đó chọn “Nghiệm thu + Jira Done”, duyệt evidence/giới hạn và
  nội dung comment + dependency GRAB-5..8 đều Done. Đã thêm comment10194,
  transition41 trả `statusName=Done`. Không đổi requirement/dependency,
  không commit/push/merge/deploy. Fixture hậu kiểm0; user b đã mở lại.
