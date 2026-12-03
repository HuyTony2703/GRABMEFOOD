# API — thiết kế lại cho monolith

**Trạng thái:** public SSR/Data API của GRAB-6 đã triển khai và kiểm chứng;
contract cho luồng riêng/admin vẫn thuộc task sau. Chưa deploy.

- Browser có thể dùng Supabase Auth và Data API cho những surface đã có RLS/grants
  kiểm chứng; không tin `owner_id`, vai trò hoặc recipient do client tự khai.
- Một Spring Boot backend (không năm endpoint gốc khác nhau) xử lý các thao tác
  cần xác minh nghiệp vụ, quyền admin hay bí mật server; backend kết nối Supabase
  bằng Data API. Credential server không xuất hiện ở browser.
- Chỉ dùng RPC khi cần transaction hoặc kiểm tra quyền nguyên tử và đã xác minh
  caller/EXECUTE. Một chuỗi HTTP request không tự là một transaction.
- Không có HTTP/HMAC nội bộ giữa các module, machine JWT hay owner-service RPC
  của thiết kế cũ.

Routes, DTO, validation, error và quyền của từng luồng sẽ được chốt theo
[PRD](PRD.md) và [DOMAIN](DOMAIN.md) trước khi code sản phẩm mới.

## GRAB-7 — thiết kế triển khai theo uỷ quyền owner

Owner yêu cầu agent tự xử lý chi tiết và tiến hành sau khi GRAB-6 Done.
Giữ requirement/rule hiện hành; không tự thay Auth/SMTP trên Cloud.

- Auth dùng Supabase, email/password và Google; để Supabase xử lý automatic
  identity linking, không ghép user theo email ở ứng dụng, không bật manual linking.
  Nguồn: https://supabase.com/docs/guides/auth/auth-identity-linking .
- Giữ public SSR; tài khoản/bộ sưu tập/random là private CSR. Callback chỉ
  quay về đường dẫn nội bộ hợp lệ; không tự thực hiện lại thao tác lưu sau login.
- Spring monolith xử lý Collection/random với JWT user chuyển tới Data API;
  xác minh user qua Auth, kiểm active và RLS, không service_role.
  Phương án browser-only cho toàn bộ nghiệp vụ không được chọn vì cần kiểm
  nghiệp vụ server; không dùng JDBC hoặc khôi phục backend cũ.
- Random lấy mục đã lưu đúng loại, phân trang đủ, khử trùng ID trước chọn.
  Agent chọn phân phối đều trên tập hợp lệ bằng RNG mật mã; kiểm lại khả dụng
  trước trả kết quả. Không cam kết khóa nội dung sau khi trả HTTP.
  Tập rỗng trả trạng thái rõ, không fallback dữ liệu demo.
- Collections theo schema hiện có: tên trim 1..80 ký tự; tạo/đổi tên/xóa bộ,
  bỏ lưu chỉ trong bộ được chọn; xóa bộ cần xác nhận và không xóa nội dung quán/món.
- Không cài dependency, migration, tạo user hoặc thay cấu hình Cloud trong
  bước local; nếu cần sẽ trình thay đổi cụ thể riêng. Google/email/recovery
  phải kiểm thật trước nghiệm thu, không lấy mock test làm bằng chứng Auth.

Checklist thực hiện tại
[plan GRAB-7](superpowers/plans/2026-11-28-grab7-auth-collections-random.md).

### Contract local GRAB-7 (chưa nghiệm thu Cloud)

Mọi route dưới đây yêu cầu `Authorization: Bearer <user JWT>`. Spring kiểm
`/auth/v1/user` và `rpc/is_active` rồi giữ JWT đó khi gọi Data API. Response
riêng có `Cache-Control: no-store`; không dùng service_role.

| Method/path | Body | Kết quả |
| --- | --- | --- |
| GET `/api/collections` | — | Danh sách bộ của caller: `id,kind,name` |
| POST `/api/collections` | `kind,name` | 201; owner từ Auth, không lấy từ body |
| PATCH `/api/collections/{id}` | `name` | 200; rename bộ caller sở hữu |
| DELETE `/api/collections/{id}` | — | 204; cascade saved marker, không xóa catalog |
| GET `/api/collections/{id}/items` | — | `targetId,kind,available,content`; unavailable có content rỗng |
| POST `/api/collections/{id}/items` | `kind,targetId` | 201; kiểm loại và public availability |
| DELETE `/api/collections/{id}/items/{kind}/{target}` | — | 204; chỉ bỏ khỏi bộ đó |
| POST `/api/random` | `kind,selected?` | `state=result,item` hoặc `state=empty` |

`selected` bỏ qua/null = toàn bộ đã lưu; `[]` = không có mục tự chọn.
Error JSON chỉ có mã: 400 `invalid_request`, 401 `access_denied` (gồm locked),
404 `not_found`, 409 `already_saved`, 503 `upstream_unavailable`. Không trả body
lỗi Auth/Data API ra client. Không mở CORS toàn cục; frontend đã nối qua proxy
cùng origin. Account/collections/random SSR chỉ shell và no-store, không
serialize OAuth code/token; SDK PKCE và session chỉ khởi tạo ở browser.
Khôi phục mật khẩu dùng liên kết `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`
trong mẫu email Reset Password (owner duyệt 2026-11-28); app đổi sang phiên
bằng `verifyOtp({type:"recovery"})`, không cần PKCE verifier nên link dùng được
trên trình duyệt/thiết bị khác. Form đặt mật khẩu mới chỉ hiện khi có phiên
`recovery` thật; không dựa vào đường dẫn. Luồng PKCE `code` vẫn giữ cho OAuth.
Evidence/giới hạn: [GRAB-7](evidence/grab7-integration-2026-11-28/README.md).
Google đã được owner bật và đọc settings xác nhận true; email xác thực, đăng
nhập email/mật khẩu, recovery đổi mật khẩu thật và Auth/RLS A/B đã kiểm thật.
Chưa có capture trace đầy đủ màn hình Google consent/callback. Phép khóa user
qua admin Cloud đã kiểm lại bằng hai phiên Auth thật; token cũ bị Spring từ
chối và admin mở khóa lại, xem evidence GRAB-7.

## GRAB-6 — thiết kế tích hợp public (đã được owner duyệt)

Owner chọn hướng SSR frontend → Supabase Data API trực tiếp. Không qua
Spring cho public read, không khôi phục Catalog cũ cổng 8086.

### Checklist triển khai local

**Workflow/skills:** theo [AGENTS](../AGENTS.md#skill-workflow). Superpowers
cho plan/TDD/debug/review/verification; Impeccable cho thay đổi/review UI;
UI UX Pro Max tra cứu UX/accessibility/React khi có vấn đề cụ thể. Bổ sung
  này áp dụng từ 2026-11-28, không coi các skill chưa dùng là đã dùng trong
GRAB-6. Spec Kit hiện bị chặn; không sinh spec/task trùng checklist này.

- [x] Data API reader: projection, phân trang, timeout, không JWT đặc quyền;
  test request kế tiếp, lỗi upstream, không fallback fixture.
- [x] Adapter multi-dish, quán không món, tìm tên theo locale và lọc khu vực;
  test input ký tự filter và route món sai quán.
- [x] Nối loader SSR và UI discovery/detail/editorial; metadata, 404/503,
  VI/EN và giữ query khi chuyển locale.
- [x] Toàn bộ frontend test/build; browser desktop/mobile và Data API thật.
- [x] Review map/ảnh/demo; owner giao tự chọn toàn bộ, nguồn và quyền đã ghi.

Tiến độ local: reader + adapter multi-dish + loader SSR đã nối Data API thay
endpoint 8086. Catalog, bài viết, tuyển chọn đọc Cloud thật; hidden/deleted
trả 404 không payload. Số lượng seed có thể thay đổi sau gói dữ liệu GRAB-6.
Metadata title/description/OG/noindex và canonical origin cấu hình đã nối
template; GET form/query persistence và navigation editorial đã nối.
HTTP/Chrome đã mở rộng tới map tham chiếu/ảnh/preview, xem evidence hiện hành.
Owner giao tự chọn asset; đã dùng minh họa gốc local, thêm `image_key` trong
database và một quán tham chiếu Google Maps; không upload/billing/provider ảnh.
Đã kiểm xóa fixture riêng thật trên Cloud rồi đọc SSR 404 không payload.
Review độc lập phát hiện hai lỗi Important (malformed URL làm sập SSR,
fallback iframe chỉ dựa onError); đã tái hiện RED rồi sửa và kiểm lại GREEN.
Nguồn/quyền, migration và giới hạn tại
[ASSETS](evidence/grab6-public-ssr-2026-11-27/ASSETS.md).
Evidence: [GRAB-6 local SSR](evidence/grab6-public-ssr-2026-11-27/README.md).
Lượt cuối 2026-11-28: 59/59 unit/component/SSR test, build đạt, 37 bản ghi
HTTP/Chrome đạt; server chịu malformed path/Host, map fallback đã thử bằng
chặn request thật. Owner đã nghiệm thu GRAB-6 sau lượt chạy lại: build đạt,
browser 37 kiểm/0 lỗi; Jira GRAB-6 đã chuyển Done.
Đã áp migration media + seed đúng phạm vi owner giao; không thêm package,
sửa `.env`, billing, deploy hay commit/push.

Thực hiện trực tiếp trong workspace hiện tại, giữ nguyên thay đổi chưa commit
đã có; không commit/push hoặc tạo kế hoạch trùng tài liệu. Mỗi mục viết test
thất bại trước, triển khai tối thiểu rồi chạy lại test.

- Loader SSR đọc URL/publishable key từ môi trường process; không sửa `.env`,
  không dùng secret/service_role. Request không mang JWT admin; RLS `anon`
  quyết định nội dung khả dụng. Dùng fetch có timeout, không thêm package.
- Giữ React/Vite, component và visual baseline đã duyệt. Adapter thay contract
  một món/quán bằng danh sách món; quán không có món vẫn hiển thị bình thường.
- `/`: tìm tên quán hoặc món theo locale đang chọn, kết quả chính là quán,
  nêu món khớp nếu có; lọc theo liên kết khu vực hiện có. Không suy ra quy tắc
  gán khu vực mới. Dùng query `q`, `area`, `lang` có giới hạn và encode đúng,
  không nối chuỗi input vào cú pháp filter PostgREST.
- Giữ `/quan/:id`, `/quan/:id/mon/:dishId`; thêm `/bai-viet`,
  `/bai-viet/:slug`, `/tuyen-chon/:slug`. Kiểm món thuộc đúng quán trước
  render. Liên kết chuyển locale giữ route và bộ lọc.
- Loader lấy restaurants/dishes/areas/restaurant_areas và editorial từ Data
  API bằng projection rõ ràng; xử lý tìm/lọc phía SSR cho dữ liệu demo nhỏ.
  Phân trang request đầy đủ, không ngầm coi trang mặc định là toàn bộ catalog.
  Đây chưa phải thiết kế tìm kiếm quy mô lớn.
- Không có target public hoặc target bị ẩn/xóa → 404 không payload; upstream
  lỗi/timeout → 503 có retry; tìm không khớp → 200 empty state. Không fallback
  sang fixtures/hardcode khi upstream lỗi. Không cache payload giữa request
  ở giai đoạn này, tránh tiếp tục hiển thị nội dung vừa ẩn.
- Render nội dung VI/EN và metadata title/description/canonical/OG trong HTML
  SSR; không giả ảnh preview khi chưa có asset đúng quyền. Dữ liệu demo có
  nhãn rõ, không ngụ ý tên/địa chỉ hay ảnh là dữ kiện đã xác minh.
- Map: chỉ dùng URL đã validate HTTPS/host cho phép; map thiếu/lỗi có trạng
  thái rõ và liên kết Google Maps hợp lệ nếu có. Chưa thêm provider, tải ảnh,
  hoặc nhúng map mới trước khi kiểm chứng điều kiện miễn phí/quyền sử dụng.

### Kiểm chứng và mốc dừng

Test adapter/route/filter/VI-EN/404/503 trước implementation; test SSR metadata,
multi-dish và quán không món. Chạy toàn bộ frontend test/build, browser desktop
và mobile với SSR/Data API thật. Kiểm public/hidden/deleted bằng fixture được
duyệt; không tự ẩn/xóa seed Cloud đang có để kiểm.

Phần asset ảnh/metadata preview, map provider và dữ liệu vị trí có thể cần
migration/seed riêng: trình SQL và nguồn/quyền sử dụng trước khi ghi Cloud.
Không xem loader chạy được hoặc build đạt là GRAB-6 Done khi các acceptance
này còn thiếu. Không thay UI save/comment/auth demo thành tính năng thật
trong GRAB-6; các luồng riêng thuộc task tương ứng.
# GRAB-8 — contract triển khai local (chưa áp Cloud)

Theo REQ-COM-01..03, REQ-NOT-01..04 và BR-COM-01..05/BR-NOT-01..11.
Owner duyệt hướng thông báo đồng bộ và plan
[GRAB-8](superpowers/plans/2026-11-28-grab8-community-notifications.md);
**không đồng nghĩa duyệt migration/RPC/grants hay cấu hình Realtime Cloud**.

- `GET /api/comments?kind=restaurant|dish&targetId=<uuid>` đọc thread của
  target public; trả cả comment gốc và reply một cấp (`parent_id`) để client
  nhóm; không trả nội dung target ẩn/xóa.
- `POST /api/comments` tạo comment chữ; `POST /api/comments/{id}/replies`
  reply một cấp. `PATCH /api/comments/{id}` sửa body của chính tác giả;
  `DELETE /api/comments/{id}` tác giả hoặc admin xóa, cascade replies khi
  xóa parent. Không cho admin sửa lời của người khác.
- `GET /api/notifications` danh sách riêng newest-first (tối đa 100), mỗi item
  có `target_path` do Spring phân giải theo quyền đọc thật: `null` khi đích
  ẩn/xóa/không xác định, nên client hiển thị “không còn khả dụng” và không
  điều hướng. `PATCH /api/notifications/{id}/read` và `POST
  /api/notifications/read-all` chỉ thay read state của caller; user không được
  tạo notification trực tiếp.
- `POST /api/admin/notifications` admin gửi cho một user hoặc broadcast
  active users; endpoint phải kiểm Auth/active/admin và quyền RPC tương ứng.
- Toàn bộ private API no-store; Spring xác minh `/auth/v1/user` và
  `rpc/is_active`, chuyển JWT user qua Data API. Error không mang body upstream.
  Realtime là tín hiệu refetch, không thay RLS/grants.

**Cổng duyệt Cloud riêng:** đề xuất migration mới (không sửa các migration
GRAB-5 đã áp) tạo RPC giao dịch theo loại sự kiện, revoke execute khỏi
`public, anon`, grant tối thiểu cho `authenticated`, kiểm `auth.uid()` và
`is_active()` bên trong RPC; hành động admin kiểm `is_admin()` trong DB.
Không nhận `recipient_id`, `author_id` hay actor từ body làm bằng chứng quyền.
RPC tạo event/dedup key do DB quyết định và INSERT notifications trong cùng
transaction; chọn recipient tại sự kiện và kiểm còn save/active trước insert.
Không dùng service_role, JDBC runtime, outbox hoặc bảng lịch sử save. Nếu
event Catalog cần thay đổi cùng transaction nhưng đường ghi Catalog thuộc
GRAB-9 chưa có, không tuyên bố acceptance end-to-end của loại event đó cho
đến khi có điểm gọi được owner duyệt.

**Trạng thái triển khai local (2026-12-02):** các endpoint comment/reply/list/
edit/delete và inbox/read-state/admin-send đã có service + controller Spring,
test fixture; frontend có comment thread, chuông chưa đọc, trang
`/thong-bao` và tín hiệu Realtime refetch. Mỗi subscriber Realtime dùng topic
channel riêng để chuông và trang inbox không tái sử dụng channel đã subscribe.
Migration `database/migrations/20261129_07_notification_events.sql` và replay
`database/replay/30_notification_events.sql` đã replay pass trên PostgreSQL 17
Docker local (ba nhóm check), browser check Chrome thật + Spring JAR + fixture
pass 16 bước. Chưa kiểm Data API/Auth/RLS/Realtime Cloud; không coi là
acceptance GRAB-8.
