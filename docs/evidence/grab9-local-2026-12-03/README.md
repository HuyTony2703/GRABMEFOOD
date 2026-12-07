# GRAB-9 — Catalog visibility local

## Phạm vi

Task 1 trong [plan](../../superpowers/plans/2026-12-03-grab9-admin-lifecycle.md):
Spring service/controller list + visibility cho 4 loại Catalog và frontend
proxy cùng origin. Không có trang admin, CRUD nội dung, delete lifecycle,
Auth Admin hoặc Storage trong bằng chứng này. Không gọi Cloud.

## TDD và kết quả

- Service test chạy trước implementation: Maven testCompile thất bại đúng vì
  chưa có `CatalogAdminService`.
- Controller test chạy trước implementation: testCompile thất bại đúng vì
  chưa có `CatalogAdminController`. Đây là RED thiếu class, không phải
  assertion failure runtime.
- Proxy test RED runtime: `404 != 200` ở route admin Catalog; sau whitelist
  route test đạt. Service/controller targeted suite đạt.
- Coverage bổ sung sau GREEN: timestamp lần public đầu, hide không đặt ngày,
  row biến mất giữa read/PATCH. Không gọi các test bổ sung này là RED→GREEN.

Lệnh cuối:

| Lệnh / target | Kết quả |
| --- | --- |
| `backend/.\mvnw.cmd -q test` | 81 tests, 0 failures/errors, 1 skipped |
| `frontend/npm test` | 110 Vitest + 5 proxy pass |
| `frontend/npm run build` | TypeScript + client/SSR build đạt |

Fixture service dùng HTTP server local với `SupabaseCaller`/`UserDataApi`
thật. Controller dùng MockMvc và mock service để kiểm contract HTTP, không
phải network Spring runtime. Proxy test dùng HTTP server local.

Ca chính: non-admin/locked không đọc/ghi Catalog; kind lạ không chọn bảng;
giữ JWT caller; hide/republish quán không PATCH món; giữ ngày public cũ;
khởi tạo ngày khi null; 404 khi không có row; denial upstream không bị
biến thành thành công; no-store; thiếu auth 401, non-admin 403; input thiếu
boolean 400; lỗi upstream 503 với body an toàn.

## Giới hạn

- Không chứng minh grants/RLS/trigger Supabase thật hoặc notification
  Catalog end-to-end; acceptance GRAB-9 còn mở.
- Không kiểm admin UI/browser vì chưa triển khai UI.
- Chưa có tests/runs cho Auth ban/unban/delete, race admin cuối, Storage,
  deletion receipts/retry/purge.
- Cảnh báo Mockito agent/JDK và jsdom navigation đã xuất hiện; không sửa
  toolchain ngoài phạm vi. Không commit/push/deploy hay thay credential.

## Bổ sung — tạo/sửa core content Catalog

Thêm `CatalogContent` whitelist/validation và service/controller POST/PATCH
cho restaurant/dish/article/editorial_selection. Contract nguồn:
`docs/API.md`, mục Catalog Administration.

Test chạy trước code:

- `CatalogContentTest`: compile RED do thiếu class.
- Service create/update tests: compile RED do thiếu method.
- Controller tests: runtime RED (POST 405, PATCH 404).
- Proxy: runtime RED 404 cho PATCH content.

Sau implementation, chạy toàn bộ `backend/.\mvnw.cmd -q test`:
**97 tests, 0 failures/errors, 1 skipped**. `frontend/npm test`:
**110 Vitest + 5 proxy pass**.

Ca mới: bắt buộc visibility và tên/tiêu đề VI/EN khi tạo; trim tên không
mutate input; unknown fields/actor/id/timestamp bị chặn; PATCH không được
đổi is_public; type/slug/length Unicode/UUID/price/image_key theo schema;
create public có ngày do server đặt, hidden không đặt; update chỉ ghi đúng
bảng và fields; non-admin không đến Catalog; row rỗng không báo thành công;
HTTP 201/200/409 và no-store.

Đây vẫn là fixture local, không chứng minh Supabase trigger cho món mới,
RLS Cloud hoặc UI admin. Chưa có create/update membership/khu vực/map fields,
delete lifecycle, Auth Admin, upload hoặc receipts/retry.

## Bổ sung — khu vực/membership và map fields

- `CatalogRelationsService` kiểm active/admin và dùng Data API JWT thật qua
  HTTP fixture local; parent/target có tồn tại trước insert. List scoped,
  delete có đủ parent/kind/id filters. Không nhận ownership từ body.
- Controller và proxy có route list/add/remove cho restaurant_areas và
  selection_items; không có bulk replace, reorder hay xóa content.
- Map fields theo provider allowlist frontend hiện hành, loại URL nguy
  hiểm/userinfo/port lạ; tọa độ nullable và kiểm bounds/finite/type.

RED trước code: Java thiếu class relations service/controller; map tests
gặp IllegalArgumentException vì whitelist chưa có fields; proxy 404.
Sau code chạy toàn bộ Maven: **112 tests, 0 failures/errors, 1 skipped**;
frontend: **110 Vitest + 6 proxy pass**.

Không kiểm Cloud RLS/trigger/race, không tạo khu vực/bucket hay dữ liệu
thật. Kiểm tồn tại selection target trước insert không chứng minh an toàn
race với xóa target; public read vẫn phải lọc khả dụng như schema hiện có.

## Bổ sung — Auth Admin transport và deleted-user regression

`SupabaseAuthAdmin` chưa là Spring bean/controller: adapter server-only cho
PUT ban/unban và DELETE hard-delete, theo SDK auth-js 2.119.2 cài sẵn và
OpenAPI tham chiếu. Key chỉ là fixture giả trong test, không đọc key thật.
Test RED compile thiếu class, sau đó 8 ca adapter đạt:
HTTP method/path/payload, unban `"none"`, hard-delete false, 404 không báo
complete, lỗi 401/403/429/500 không lộ body/cause và không tự retry, không
follow redirect, PUT trả id sai bị từ chối, duration/target/config sai
không phát request.

Maven cuối: `.\mvnw.cmd -q test` **120 test, 0 failures/errors, 1 skipped**.
Chưa chứng minh Auth Admin Cloud hoặc lifecycle reserve/guard/receipt/retry.

Local SQL tái hiện: sau hard-delete auth.users, claim cũ vẫn làm is_active()
true vì account_states bị cascade. Regression `40_deleted_account.sql`
RED với thông báo `Deleted Auth user is still active with old JWT claim`.
Migration nháp `20261203_09_account_presence.sql` yêu cầu Auth user tồn tại,
không đổi grants/signature/RLS. GREEN cho is_active và RLS chặn INSERT
collection bằng claim đã xóa.

Final replay từ DB rỗng: Docker image postgres:17-alpine có sẵn, container
riêng `gmf-grab9-replay-final`, thứ tự trong database/README.md, psql
`-v ON_ERROR_STOP=1 -q -f`. Cả 4 nhóm (10/20/30/40) đạt. Trước lượt cuối,
thử chạy lại harness 10 trên DB đã seed gặp duplicate users_pkey; đây không
phải harness idempotent, đã đổi sang replay từ DB rỗng, không bỏ qua lỗi.
Warning wal_level chỉ cho biết stub publication không có replication thật;
không dùng replay làm evidence Realtime.

Hai container tự tạo trong lượt này đã được xóa đích danh. Không chạm Docker
resource khác, không xóa/cập nhật Auth user Cloud. Migration còn nháp;
đề xuất đóng quyền gọi RPC state cũ đang chờ owner duyệt, chưa triển khai.

## Bổ sung — lifecycle rights/receipts sau owner duyệt

Owner “duyệt toàn bộ” đề xuất quyền và kiểm local; cổng Cloud vẫn tách riêng.
Migration nháp `20261203_10_account_operations.sql` và replay50 đã có:

- Revoke authenticated gọi RPC state cũ; bảng receipt RLS không grant CRUD
  trực tiếp, anon không reserve, client không complete/fail/purge.
- Reserve dùng actor từ auth.uid(), active/admin, không tự tác động, freeze
  target trước; giữ role admin cũ, guard cùng advisory lock với admin cuối.
- UUID request buộc actor/target/action, retry cùng request; reject đổi target;
  một pending/partial trên mỗi target.
- Receipt không FK Auth; Auth delete không xóa receipt. Fail giữ target
  bị chặn và ghi partial. Complete delete kiểm Auth/data không còn;
  complete lock/unlock kiểm banned_until. Unlock không mở khóa DB sớm.
- Purge chỉ complete quá 30 ngày; không bật Cron.

RED script50 ban đầu thiếu type account_operations; purge test RED trước
khi thêm function vào DB local. Final replay từ DB rỗng qua stub + 11
migration nguồn đến SQL10, rồi checks10/20/30/40/50: **5 nhóm pass**.
Harness20 dùng reserve mới vì quyền cũ chủ ý đã đóng; chưa sửa live Cloud
scripts gọi admin_set_account_state. Không lấy việc fail live script cũ
làm lý do cấp quyền lại.

`grab9-admin-race.mjs` tạo hai admin trên DB test riêng rỗng, mở hai phiên
REPEATABLE READ, mỗi phiên chốt snapshot rồi chờ cùng barrier trước khi khóa
nhau. **1 commit, 1 denial/serialization failure, còn 1 admin active**.
Source khóa row actor sau advisory lock để snapshot cũ fail-closed.
Đây là coverage bổ sung, không tuyên bố đã chạy RED race trước implementation.

Maven chạy lại: **120 test, 0 failures/errors, 1 skipped**.
Chưa nối orchestration Spring, chưa gọi Auth Admin thật, chưa xác nhận Storage
cleanup, chưa có UI retry. SQL completion chỉ là bước server tin cậy sau
orchestration, không thay các phần chưa triển khai. Chưa đủ GRAB-9 Done.

## Bổ sung — Spring orchestration + review race retry

Service đã nối SupabaseCaller, JWT reserve/read, server-only claim/complete/
fail và Auth Admin HTTP. Controller POST command, GET receipt, proxy cùng
origin: no-store, 200 complete/202 partial/503 unconfirmed. Không default
credential/ban duration, không đổi .env. Delete production bị chặn trước
reserve vì chưa có cleanup Storage thật.

RED trước code: thiếu class service/controller; proxy 404. Lượt đầu full
Maven có lỗi Mockito restub exception trong test (không phải HTTP handler);
đã tách test 403/503 rồi chạy lại toàn suite.

Reviewer độc lập (read-only, không tự chạy test) chỉ ra HIGH: hai retry cùng
receipt pending có thể chạy Auth song song, retry cũ reban sau unlock mới.
Regression barrier `AccountLifecycleRetryRaceTest` tái hiện
`expected false but was true`; sau fix GREEN. Claim executor bền vững trong
DB trước Auth, complete/fail phải có token; public view không lộ token.

Không tự nhả claim sau timeout/partial vì Auth không hỗ trợ fencing của DB.
Lựa chọn fail-closed này cần reconciliation vận hành còn thiếu; không phải
retry tự động đầy đủ.

Final verification:
- Maven: **140 test, 0 failures/errors, 1 skipped**.
- Frontend: **110 Vitest + 7 proxy pass**; client/SSR build đạt.
- Replay lại từ DB rỗng: **5 nhóm SQL pass**; claim thứ hai bị từ chối,
  partial không tự nhả claim, token sai không complete, public view không
  chứa token, các nhóm kiểm trước đó vẫn đạt.

Review set aside: Storage cleanup/ownership; UI/a11y/browser; Cloud
Auth/RLS/migration/schema cache/credential; ban duration/rotation; job purge
và recovery actor mất quyền/receipt tồn đọng. Các mục này vẫn mở, không được
xem là đạt vì slice local xanh.

## Storage recon — chỉ tài liệu/source

Đọc https://supabase.com/pricing ngày 2026-12-03: Free 1 GB file storage,
5 GB egress + 5 GB cached egress, max upload50MB; không Image Transformations.
Chưa kiểm usage/quota thực của project, không bật billing.

Đọc package/source hiện có: storage-js2.119.2 `StorageFileApi.ts` dòng
332–367: createSignedUploadUrl dùng không cần xác thực thêm, hiệu lực2h;
uploadToSignedUrl remarks không cần quyền objects. Không dùng tên SDK để
coi Storage Cloud đã chạy. Chưa có bucket/policy/upload hoặc test Cloud.

Điểm dừng cần owner: chọn upload JWT + RLS (đề xuất) thay signed upload,
hoặc chấp nhận link signed đã cấp còn hạn khi tài khoản bị khóa. Đã ghi
vào nguồn API/SECURITY/OPERATIONS; chưa tự thay rule/quyền dữ liệu.

## Storage A — validator và RLS nháp local

Owner sau đó chọn **A**: JWT upload vào private staging + active/admin/
ownership qua RLS; không signed upload.

`CatalogImageValidator` dùng ImageIO JDK, không thêm package/dịch vụ ảnh:
PNG/JPEG thực phải khớp MIME, input stream đọc tối đa limit+1, dimensions
được kiểm trước full decode, reject warning/ảnh lỗi rồi re-encode bản sạch.
Byte/pixel limit là tham số, chưa có default sản phẩm; output bị giới hạn
byte và trả bản copy bảo vệ. Không resize/crop và chưa có HTTP upload.

Java RED thiếu class; 9 test GREEN: PNG/JPEG thật, HTML/SVG/mime giả, sai
format khai báo, vượt pixels, stream quá dài, empty/truncated, loại tail
payload khi re-encode, defensive bytes, lỗi stream không lộ cause, config sai.

`01_storage_stub.sql` chỉ có metadata fixture. Policy nháp11 không tạo
bucket/object, thêm INSERT/SELECT/DELETE của active admin với owner_id và
path của chính mình; không UPDATE/upsert, không client public write.
SQL60 RED tại own INSERT khi chưa có policy; sau thêm policy, 6 nhóm
SQL10/20/30/40/50/60 đều pass. Test gồm A/B riêng tư, non-admin denied,
locked old claim denied, path traversal denied, public write/upsert denied.

Maven cuối: **149 test, 0 failures/errors, 1 skipped**. Chưa kiểm platform
storage.objects thực hoặc JWT/Storage HTTP Cloud, policy khác trên Cloud,
bucket privacy, upload/publish/cleanup hay UI. Trước Cloud phải inspect
schema/grants/policy đúng target; không dùng stub chứng minh quyền Cloud.

## Admin Catalog UI — local Chrome qua Spring

Route private `/quan-tri` (SSR shell/noindex), truy cập từ trang tài khoản.
List/create/edit/visibility VI/EN dùng API admin hiện hành; không thêm quyền
client. Confirmation nêu tên target; non-admin không thấy editor; lỗi write
chưa xác nhận chặn ghi tiếp đến khi reload. Chưa có UI xóa nhiều bước,
Auth lifecycle hoặc upload ảnh, không xem Task4 complete.

TDD: thiếu AdminPage/route và mapping403 là RED ban đầu; test bổ sung tên
target trong confirmation RED (`Hide content?...` thiếu `Demo restaurant`)
rồi GREEN sau hiển thị target. `npm test`: **119 Vitest + 7 proxy pass**,
có cảnh báo jsdom `Not implemented: navigation to another Document`.
`npm run build`: client/SSR đạt, đã chạy lại sau thay đổi copy confirmation cuối.
Maven `package`: **149 tests,0 failures/errors,1 skipped**.

`node database/checks/grab9-browser-local.mjs`: Chrome thật → frontend proxy
→ Spring jar thật → Supabase HTTP fixture local; **8 checks,0 failures,
3 writes**. Kiểm login, edit, hide, empty/create, denied; render1280/390 không
overflow, screenshot đã xem. File `admin-browser-results.json`,
`admin-1280.png`, `admin-390.png`. Đây không là Auth/RLS/Storage Cloud;
đã chạy lại sau regression copy confirmation, chưa kiểm keyboard đầy đủ.

Skills: đã nạp Impeccable, chạy `impeccable.cmd context --target
frontend/src/admin`, kế thừa DESIGN.md; tool báo thiếu PRODUCT.md nhưng không
tạo nguồn spec song song. UI UX Pro Max chạy search `destructive confirmation
recovery` (2 kết quả confirmation/recovery), không sinh visual baseline mới.

## Storage transport/cleanup sau duyệt giới hạn và ownership

Owner duyệt JPEG/PNG 5 MiB (5.242.880 byte), 20.000.000 pixels; public asset
thuộc Catalog, không cascade theo uploader. Chỉ cleanup staging khi xóa user.
DECISIONS/API/OPERATIONS đã ghi phạm vi duyệt, không có Cloud mutation.

`SupabaseCatalogStorage` GET private staging với JWT caller/public key,
kiểm extension/MIME/decoder, validate snapshot rồi POST bytes đã re-encode
bằng server key, không upsert/copy raw staging/redirect/auto retry. Key public
Catalog không chứa user ownership. Đây chỉ là transport, chưa endpoint
publish hoặc attach key/receipt; hiện schema image_key chưa hỗ trợ key mới.

Cleanup implement DeletionCleanup: list page0 (batch100), delete chính xác
prefix target, list lại để xác nhận rỗng, không đụng public bucket. Lỗi
provider/bucket404/malformed paths/không có tiến triển đều fail-closed.
Controller chỉ wire khi cấu hình rõ cả staging/public bucket; không default
và không sửa env. Thiếu config vẫn chặn delete trước reserve. Integration
fixture kiểm reserve → claim → Storage list/delete/list → Auth → complete;
Storage lỗi thì partial, không gọi Auth delete.

RED: thiếu transport class, cleanup method, constructor wiring. Bổ sung
regression MIME header sai RED lộ InvalidMediaTypeException rồi GREEN khi
chuyển thành lỗi an toàn. Hai nhóm transport/cleanup có17 test; wiring thêm3.
`.\mvnw.cmd -q test`: **169 tests,0 failures/errors,1 skipped**.
Log local: `C:\Users\HUY\AppData\Local\Temp\opencode\grab9-storage-tests.log`.
Fixtures kiểm giới hạn5MiB/20MP, JPEG/PNG thật, loại tail payload, caller-read/
server-write, lỗi upload/redirect/conflict không báo success/retry, cleanup
retry khi đã rỗng, lỗi từng bước, không xóa nhầm public/path traversal,
drain101 objects qua2 batch không bỏ sót và thiếu config không reserve.

Chưa kiểm phân trang >100 qua Cloud, timeout thực, quota/grants/policy/bucket,
auth-lock giữa các bước, recovery uncertain claim, UI upload/lifecycle hoặc
luồng publish đầy đủ. Không dùng suite local làm acceptance GRAB-9 Done.

## Account lifecycle UI — 2026-12-04

`AccountOperations` hiện tới được từ `/quan-tri` sau admin check; VI/EN,
UUID target và action lock/unlock/delete, confirmation chứa target và hậu
quả. Command tạo requestUUID; parse receipt kiểm id/target/action/status/
completedAt, không coi202 là complete. Partial/timeout giữ mã thao tác,
chặn command mới và chỉ GET receipt, không reissue Auth. Có đọc receipt theo
ID sau navigation. Không có danh sách account hay auto-reclaim claim.

TDD: thiếu component và reachability là RED; regression đổi action sau
complete RED vì status cũ còn hiện, rồi GREEN sau clear result cũ khi đổi
target/action. `npm test`: **128 Vitest+7proxy pass**, có cảnh báo jsdom
navigation như trước. `npm run build`: client/SSR đạt. Backend `package`
đạt; không sửa SQL trong lượt UI.

`node database/checks/grab9-browser-local.mjs`: **11checks,0failures,
3Catalog writes,2Auth calls**. Chrome login/edit/hide/create và lock qua
frontend proxy/Spring/Auth HTTP fixture; Auth unlock lỗi→partial, refresh
receipt không tăng Auth calls. Confirmation nhận keyboard focus.
Screenshot `admin-1280.png`/`admin-390.png` cập nhật, đã xem render; không
overflow. Sau regression cuối đã chạy lại suite/build/browser.
Đây không là acceptance Auth/RLS/Storage Cloud hoặc kiểm keyboard toàn trang.

Khảo sát Cloud chỉ đọc bằng Supabase MCP: get_project_url xác nhận
`https://bdhavbwmxbttymerizvx.supabase.co`. Inventory metadata Storage:
`objects.owner_id` là text, **0buckets,0objects,0policies** trên objects/
buckets. SQL nhiều statement đầu chỉ trả result cuối; SELECT jsonb thứ hai
trả đầy đủ inventory. Không đọc dữ liệu user/secret, không có Cloud mutation.
Chưa kiểm usage/billing hoặc thử upload/quyền Storage thật.

Cổng hiện hành: gói registry/receipts publish, freeze/receipt delete Catalog
và reconciliation server-only ở API.md là **đề xuất chờ duyệt local** vì
thêm schema/quyền dữ liệu; không tự triển khai grants mới từ scope cũ.
GRAB-9 vẫn chưa Done.

## Catalog lifecycle + recovery + quan hệ/bình luận — local 2026-12-04

Owner duyệt gói local (registry ảnh/receipt publish, receipt/freeze xóa
Catalog, recovery server-only, không auto-reclaim claim Auth bất định). Đã
triển khai và kiểm local; **không áp migration, không tạo bucket, không gọi
Auth/Storage/RLS Cloud**.

SQL và replay:

- `20261204_12_catalog_operations.sql`: registry/receipt bất biến cho publish,
  freeze target/relations trước xóa, cấm client DELETE trực tiếp, trigger
  attach ảnh chỉ qua bước server. Receipt không chứa execution token.
- Phát hiện race REPEATABLE READ: advisory lock cũ không làm mới snapshot nên
  hai giao dịch chồng lấn cùng reserve. Bổ sung `catalog_lifecycle_mutex` +
  `lock_catalog_lifecycle()` ép serialization failure trước reserve.
  `node database/checks/grab9-catalog-race.mjs`: **1 commit, 1 fail-closed**.
- `20261204_13_admin_recovery.sql`: inspect/recover chỉ `service_role`,
  `AdminRecoveryMain` dry-run và `--cancel --executor-quiescent` riêng.
- `20261204_14_catalog_recovery_and_events.sql`: trạng thái `cancelled`,
  hủy chỉ sau khi executor cũ đã quiescent (human attestation), không xóa ảnh
  đã attach; fan-out notification khi ẩn quán cho người chỉ lưu món, giữ cờ
  món riêng.
- Replay từ DB rỗng: **11 nhóm** 10/20/30/40/50/60/70/71/80/85/86 pass.

Backend/UI:

- `CatalogLifecycleService`/`Controller` + proxy: command/receipt, publish
  snapshot sạch, cleanup đúng allowlist; 200 complete/202 partial/503
  unconfirmed; không auto retry Auth. Reorder selection thêm service/PATCH.
- UI `CatalogOperations`, `CatalogReceiptReader`, `CatalogRelations`, parse
  receipt; xác nhận xóa, partial/uncertain chặn command mới, đọc lại receipt
  theo ID sau navigation. Admin mở quản lý khu vực/mục tuyển chọn và quản trị
  bình luận (xóa bình luận người khác sau xác nhận, không sửa lời người khác).
- `CommentService.delete` fail-closed khi DELETE trả rỗng, không báo xóa
  thành công giả.

Kiểm cuối:

| Lệnh | Kết quả |
| --- | --- |
| `backend/.\mvnw.cmd -q package` | **193 test, 0 failures/errors, 1 skipped** |
| `frontend/npm test` | **148 Vitest + 8 proxy pass** |
| `frontend/npm run build` | TypeScript + client/SSR đạt |
| `grab9-replay-local.ps1` | 11 nhóm SQL pass (DB rỗng) |
| `grab9-browser-local.mjs` | **29 checks, 0 failures**; 4 Catalog writes, 2 Auth calls, 3 Storage writes, 2 relation writes, 1 comment write |

### Review độc lập và fix

Review read-only verdict **Request changes**. Đã sửa các mục chặn:

- Publish definitive reject (400/403/404/409) sau khi upload trước đây để lại
  staging mồ côi và khóa UI vĩnh viễn. Nay `command` phân biệt lỗi dứt điểm với
  outcome chưa xác nhận: xóa binding, dọn đúng staging object của mình; lỗi
  cleanup vẫn giữ path để kiểm tra.
- AccountOperations tương tự: lỗi dứt điểm giải phóng request ID; lỗi
  network/5xx vẫn giữ mã để đọc biên nhận.
- `CommentService.update` fail-closed khi PATCH trả 0 hoặc >1 row, không báo
  sửa thành công giả.
- Thêm nút đóng kết quả Catalog, bản địa hóa kind/action của receipt.
- Test RED trước fix: 3 component test fail, 1 Java test fail; GREEN sau fix.
  Không đổi quyền/Cloud. `lock_catalog_lifecycle`/`catalog_is_frozen` vẫn cần
  grant authenticated vì trigger guard chạy theo caller; đã thử thu hồi và
  replay 30 fail, nên giữ nguyên và ghi nhận info-leak nhỏ (chỉ biết UUID có
  đang bị khóa) là hạn chế đã biết.

Browser thật Chrome → proxy → Spring jar → HTTP fixture: publish ảnh thật,
SSR hiển thị Storage, xóa cleanup public object, invalid image → partial,
recovery dry-run không mutate Storage, cancel sau quiescence, restart Spring,
đọc lại receipt, quan hệ khu vực, moderation bình luận người khác.

Giới hạn còn mở: chưa Auth Admin (cần secret) và chưa publish Catalog
end-to-end Cloud (cần server key); recovery Auth bất định vẫn cần vận hành;
comment trên nội dung đang ẩn chưa đọc được qua policy public hiện hành (chỉ
quản trị nội dung public); chưa kiểm mobile keyboard toàn trang. Các mục này
không được coi là đạt vì suite local xanh. GRAB-9 vẫn chờ owner nghiệm thu.

## Áp dụng Cloud 2026-12-04 (owner duyệt)

Owner duyệt áp migration 09–14 và tạo bucket/policy, chờ secret cho Auth Admin.
Target: `bdhavbwmxbttymerizvx.supabase.co` (PostgreSQL 17.11). Đã áp tuần tự:

| Migration | Kết quả |
| --- | --- |
| `grab9_09_account_presence` | `is_active` kiểm `auth.users` + `account_states` |
| `grab9_10_account_operations` | bảng receipt/view/RPC/guard, purge |
| `grab9_11_storage_staging` | 3 policy staging (insert/read/delete) |
| `grab9_12_catalog_operations` | registry/receipt/mutex/trigger/regex image |
| `grab9_13_admin_recovery` | `inspect/recover` service_role, `reconciled_at` |
| `grab9_14_catalog_recovery_events` | `cancelled`, cancel RPC, fan-out ẩn quán |

Kiểm cấu trúc sau áp: đủ 4 bảng, 21 function, 15 trigger lifecycle, type view;
`catalog_operations` đủ cột `reconciled_at/cancel_requested/cancelled_at`.
Grant khớp: begin/get cho `authenticated`; claim/apply/finish/fail/cancel/
inspect/recover/purge chỉ `service_role`; DELETE trực tiếp Catalog đã thu hồi.

Bucket: `gmf-staging` private + `gmf-public` public, `file_size_limit=5242880`,
`allowed_mime_types={image/png,image/jpeg}`. Policy staging gắn `owner_id`,
`is_active()`, `is_admin()` và regex path.

Kiểm RLS/Storage thật bằng user test ngoài repo (chỉ in pass/fail, không in
credential): 20/20 có hiệu lực.

- `is_active(admin)=true`, `is_active(random)=false`.
- Non-admin gọi `begin_account_operation`/`begin_catalog_operation` → 403.
- `authenticated` gọi `complete_account_operation`/`apply_catalog_operation`/
  `recover_admin_operation` → 403.
- Client không đọc được `catalog_operations`/`account_operations`/
  `catalog_assets` (403); DELETE Catalog trực tiếp (403).
- Anonymous đọc quán public OK; admin upload/read/delete staging OK.
- Non-admin upload, đọc object admin, spoof path admin, anonymous đọc staging
  đều bị từ chối. Sau xóa, `storage.objects` = 0 (GET Storage trả 200 cho
  object thiếu nên check "removed" đánh giá theo DB, không theo status GET).

Chưa kiểm được trên Cloud: Auth Admin ban/unban/hard-delete và publish Catalog
end-to-end, vì thiếu `GMF_SUPABASE_SECRET_KEY` (service_role) và
`GMF_ACCOUNT_BAN_DURATION`. Các biến này phải vào qua kênh secret đã duyệt,
không gửi trong chat. Sau khi có, cần owner duyệt tài khoản đích test trước khi
chạy ban/unban/delete thật.

## Kiểm Cloud qua Spring — 2026-12-06

Owner đã set sáu biến User environment và duyệt ban/unban tài khoản test b,
không hard-delete user. Biến được nạp vào tiến trình riêng; không in secret,
không sửa `.env` hay cấu hình OS. Maven `.\mvnw.cmd -q package` exit 0.

- Spring jar mới, bind `127.0.0.1:4399`, trỏ đúng project Cloud.
- Auth test **9/9 đạt**: đăng nhập trước khóa, active ban đầu, lock receipt
  complete, JWT cũ inactive, đăng nhập Auth bị chặn, đọc receipt, unlock
  receipt complete, JWT cũ active lại, đăng nhập lại thành công.
- Lượt lock đầu không đạt assertion; kiểm DB không có receipt, tài khoản vẫn
  active. Chưa xác định nguyên nhân lượt đầu; không gọi đó là bug đã sửa.
- Catalog: tạo bài viết fixture ẩn, upload minh họa gốc `rice.png` qua JWT.
  Publish HTTP 503, receipt pending/unclaimed. Đọc receipt và kiểm binding
  đúng; tiếp tục cùng ID vẫn 503. SQL claim trong transaction rollback thành
  công; Java probe xác định một lượt thất bại ở `claim_catalog_operation`
  (`UserDataApi.rpc`, `CatalogLifecycleService:31`). Không lộ response/secret.
- Lượt Java tiếp theo qua cùng service đạt claim nhưng trả **partial**;
  `db_applied=false`, chỉ còn object staging, chưa có object public. Read-only
  probe staging HTTP 200, MIME image/png, validator tạo 81.892 byte sạch.
  Nguyên nhân lỗi transport/publish chưa xác định; **publish Cloud chưa đạt**.
- Đã dừng toàn bộ tiến trình test do lượt này tạo, không có executor khác do
  lượt này khởi chạy. Recovery dry-run xác nhận partial; operator attestation
  quiescence cho riêng fixture này, CLI `--cancel --executor-quiescent` trả
  cancelled (không phát lại Auth, không mở lại claim). Sau đó xóa đúng bài
  fixture qua Spring, receipt delete complete.
- Kiểm DB sau cleanup: lock/unlock complete; publish cancelled,
  delete complete/db_applied=true; **0 object Storage, 0 bài fixture,
  0 account operation chưa complete**. Các receipt được giữ theo retention.

Script/probe/log nằm ngoài repo tại thư mục temp OpenCode, prefix
`grab9-dec06-*` và `Grab9Probe.java`; không chứa secret trong source. Chưa kiểm
frontend/browser → proxy → Spring → Cloud trong lượt này. Hard-delete account
không được duyệt và không chạy. GRAB-9 chưa Done; cần chẩn đoán lỗi publish,
kiểm lại luồng đầy đủ và owner nghiệm thu.

## Chốt kỹ thuật sau sửa và moderation hidden — 2026-12-06

Mục này thay trạng thái “publish chưa đạt/thiếu secret/moderation chỉ public”
ở các lát cắt lịch sử bên trên; không sửa kết quả của các lượt cũ.
**Owner đã nghiệm thu và Jira GRAB-9 Done ngày 2026-12-06**; comment10194,
transition41. Các ghi chú chờ duyệt phía trên là lịch sử trước nghiệm thu.

### Nguyên nhân và bản sửa

- Trace chỉ ghi route category/status/duration/exception class, không header,
  token hoặc body. Bắt được `HttpConnectTimeoutException` sau ~5.058 ms ở
  Java → Auth. Probe không credential cũng tái hiện connect timeout; có lượt
  kết nối/read Storage cần ~5.519 ms. Không phải bằng chứng lỗi SQL/RLS.
- Qua bridge diagnostic local (TLS Cloud vẫn kiểm), publish/apply/finish và
  cleanup 8/8. Đường Java trực tiếp có một lượt 8/8 trước sửa, nên không gọi
  đây là lỗi schema tất định.
- Thêm `SupabaseHttpTransport`: chung HttpClient pool, connect15s/read30s,
  no redirect, TLS mặc định; credentials tách ở từng RestClient/request.
  Không thêm retry lệnh ghi/Auth. Test RED: 2 client mở 2 connection và
  response 11s bị báo lỗi; GREEN: 1 connection, đúng 2 credential theo từng
  request và slow mutation chỉ gửi một lần.
- Mạng vẫn có thể timeout/503. Một lượt xác minh Auth mới bị 503 trước reserve;
  kiểm DB không có receipt mới/không user bị khóa. GET-only readiness sau đó
  200 và Auth 9/9 đạt. Không phát lại command có outcome chưa xác nhận.

### Review độc lập và sửa theo TDD

Reviewer read-only phát hiện 2 Important: (1) đọc receipt bị từ chối làm xóa
binding; (2) generic HTTP denial/`session_changed` không chứng minh POST chưa
reserve, nhất là khi quyền mất sau reservation. Đã sửa cả hai:

- Mọi POST error giữ ID; mọi read error giữ binding, không xóa staging hoặc
  mở lệnh khác. Chỉ receipt terminal xác nhận mới giải phóng thao tác.
- 21 test RED, rồi GREEN toàn suite. Bản sửa/test bị ghi trở lại bản cũ bởi
  nguồn chưa xác định khoảng 22:13:35; đã hỏi owner và được duyệt áp lại.
  Chạy lại 21 RED→GREEN; lưu SHA-256 của 4 file ngoài repo để kiểm không bị
  đổi sau build. Không tự ghi đè trước khi owner cho phép.
- Ruling: không suy ra “chưa có receipt” từ 400/401/403/404/409 hoặc đổi phiên.
  Nếu thực sự chưa reserve, cần operator xác nhận sau quiescence và dọn đúng
  staging; chi phí là khôi phục thủ công thay vì UI tự mở lại không an toàn.
- Minor deferred: header comment SQL09–14 còn nói local/chưa áp Cloud;
  ledger Cloud và mục hiện hành này là nguồn trạng thái áp dụng. Không thay
  SQL đã áp hoặc reapply chỉ để đổi comment.

### Moderation nội dung ẩn — owner duyệt riêng

- SQL16 `20261206_16_admin_comment_read.sql` thêm SELECT comments cho admin
  active, không đổi quyền sửa/anon/non-admin. Đã inspect policy Cloud trước,
  apply `grab9_16_admin_comment_read` thành công.
- Surface `GET /api/comments?...&moderation=true` kiểm admin thật rồi đọc
  hidden bằng JWT/RLS; public surface vẫn từ chối hidden. Admin UI mở được
  panel cho quán/món ẩn; chỉ đọc/xóa, không composer/reply trong panel.
- RED: SQL90 active admin không thấy hidden comment; Java thiếu
  `listForModeration`; component không có nút moderation cho hidden.
  GREEN backend/frontend/replay và Chrome Cloud.

### Kết quả và tầng kiểm chứng hiện hành

| Tầng / lệnh | Kết quả |
| --- | --- |
| Maven `.\mvnw.cmd -q package` | 198 tests, 0 failures/errors, 1 skip (live smoke không được bật trong local suite) |
| `frontend/npm test` | 167 Vitest + 8 proxy pass |
| `frontend/npm run build` | TypeScript + client/SSR pass |
| `grab9-replay-local.ps1` | 12 nhóm SQL pass từ DB rỗng |
| `grab9-replay-local.ps1 -Race catalog` | 1 commit/1 fail-closed ở REPEATABLE READ |
| `grab9-replay-local.ps1 -Race account` | 1 commit/1 denial hoặc serialization failure; còn 1 admin |
| `grab9-browser-local.mjs` | Chrome → proxy → Spring → fixture; 29 checks/0 fail |
| Auth Cloud qua Spring (script ngoài repo `grab9-dec06-auth.mjs`) | 9/9; test b đã unban, không xóa b |
| `grab9-cloud-lifecycle.mjs` | 43/43; A/B isolation, hide/republish giữ cờ món, marker, hard-delete user fixture và replies người khác, Storage prefix cleanup, retry đúng ID complete |
| `grab9-cloud-browser.mjs` | 45/45; Chrome thật → proxy → Spring → Cloud, gồm publish, reload/receipt, 390px, xóa, moderation hidden/cascade |

Cloud browser 45 gồm **fault injection tại response browser**: POST thật đã
complete trên Cloud rồi thay response bằng 403; lần đọc receipt cũng giả lập
403. UI giữ ID và chặn lệnh mới, sau trả fetch thật thì đọc receipt complete.
Đây không phải thử hạ quyền admin thật trong lúc request đang bay.

Artifacts máy đọc: `cloud-browser-results.json`, `cloud-lifecycle-results.json`.
Source harness ở `database/checks/`; credential test ngoài repo, server key chỉ
trong tiến trình Spring/test, không trong env frontend/Chrome của harness mới.
Không ghi email/token/secret vào artifacts hoặc screenshot.

Owner duyệt **một user synthetic mới** cho hard-delete: có collection/save,
comment gốc, reply của user khác, notification và staging trước khi xóa.
Spring báo complete; Auth user không còn, stale JWT bị từ chối, dữ liệu riêng
và replies đã cascade. Không bootstrap/promote admin fixture, không xóa b.

### Giới hạn và vận hành

- Race admin cuối/Catalog là PostgreSQL local với barrier và schema thật,
  **chưa chạy race trên Cloud**; không thử vô hiệu hóa admin thật.
- Cold network có thể 503 dù đã tăng budget. Browser timeout15s/proxy30s
  có thể ngắt trước backend; không hứa rollback, giữ receipt để đối soát.
- Không auto-reclaim claim Auth, không auto replay sau timeout; recovery đòi
  operator quiescence. Partial cũ đã cancel, không ngụy trang thành complete.
- Cron/purge schedule, deploy/release và SMTP không nằm trong lượt này;
  chỉ có callable purge theo retention. Không commit/push.
- Advisor: Health không có lint; security INFO RLS-no-policy cho bảng nội bộ
  là intentional deny-all, WARN authenticated SECURITY DEFINER phải xét cùng
  guard/RPC. Leaked-password protection vẫn tắt, không tự bật hoặc trả phí.
  Performance còn FK index/initplan/multiple-policy/unused-index notices;
  không tự sửa Cloud ngoài phạm vi.
  Nguồn: [security-definer](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable),
  [password](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection),
  [performance](https://supabase.com/docs/guides/database/database-linter).

Spec Kit vẫn bị Application Control chặn, không chạy initializer. Superpowers
đã nạp debugging/TDD/review/verification; Impeccable context CLI đã chạy cho
target admin, detector `[]` cho hai operation components; không cập nhật skill.
Không coi detector thay browser hoặc hồi tố CLI cho các lát cắt lịch sử.

### Hậu kiểm cuối trước nghiệm thu

Build/suite cuối: Maven198 (0 failure/error,1skip), Vitest167 + 8proxy;
client/SSR build pass, Chrome local29 và Chrome/Cloud45 pass. SHA-256 bốn
file operation/test vẫn khớp bản được owner duyệt áp lại.

SQL hậu kiểm Cloud: **0 Storage object, 0 comment, 0 notification,
0 restaurant/article/collection/Auth user fixture, 0 operation chưa terminal**.
Còn đúng 3 Auth user ban đầu, 1 admin active, 0 account bị khóa.
Hai notification `comment_removed_by_admin` gửi cho tác giả reply fixture
còn sót sau harness lần đầu đã được xác minh khớp đúng state/ID fixture rồi
xóa đích danh; sửa harness cleanup theo cả parent/reply ID thay vì chỉ một
recipient. Không xóa notification khác. Receipt complete/cancelled vẫn giữ.

Đã xóa chính xác các Chrome profile do phiên này tạo vì có Auth session cache;
harness mới tự dọn profile của riêng run sau dừng Chrome. Không xóa file
credential test do owner quản lý. `git diff --check` pass; scan giá trị server
key thật không thấy trong source harness/docs/JSON evidence đã sửa.

Đã đọc GRAB-5/6/7/8 đều Done. Owner chọn “Nghiệm thu + Jira Done” sau khi
được trình đầy đủ kết quả, giới hạn race local (không phải race Cloud),
network/receipt và không Cron/deploy. Comment evidence10194 được thêm, sau
đó transition41 trả `statusName=Done`. Không sửa dependency hoặc acceptance.
Code/evidence vẫn trong working tree; không commit/push.
