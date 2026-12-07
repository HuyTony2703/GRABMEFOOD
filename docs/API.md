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
- `GET /api/comments?kind=restaurant|dish&targetId=<uuid>&moderation=true`
  là surface admin active (owner duyệt 2026-12-06): đọc cả thread trên target
  đang ẩn qua JWT + RLS; non-admin 403. Không đổi public read, quyền tạo/reply
  trên nội dung ẩn hoặc quyền sửa lời người khác. UI moderation chỉ đọc/xóa,
  không có composer/reply. DELETE parent vẫn cascade replies.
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
pass 16 bước. Sau đó đã kiểm Auth/PostgREST 26/26, Spring trỏ Cloud 16/16,
locked-token 8/8 và Chrome hai tab/reconnect 18/18 ngày 2026-12-03; owner
đã duyệt evidence. Chi tiết và giới hạn ở
[evidence Cloud](evidence/grab8-cloud-2026-12-02/README.md).

## Catalog Administration — slice local GRAB-9

- `GET /api/admin/catalog/{kind}`: list theo quyền admin, newest-first.
- `POST /api/admin/catalog/{kind}`: tạo nội dung, trả `201` và mảng một row
  Data API đã xác nhận. Bắt buộc boolean `is_public` (false là ẩn, không phải
  trạng thái nháp); `published_at` do server đặt khi tạo public.
- `PATCH /api/admin/catalog/{kind}/{id}`: sửa một phần nội dung, trả `200`
  với row xác nhận; không đổi visibility qua endpoint này.
- `PATCH /api/admin/catalog/{kind}/{id}/visibility`: body
  `{"visible":true|false}` bắt buộc có boolean, trả row đã được Data API
  xác nhận. Kind whitelist: `restaurant`, `dish`, `article`,
  `editorial_selection`. Không cho chọn bảng/cột tùy ý từ client.
- Caller phải Auth active + admin; request Data API giữ JWT caller để DB
  kiểm lại RLS. Không có secret admin trong hai endpoint này.
- Khi public: giữ `published_at` hiện có, chỉ khởi tạo khi null. Theo
  BR-LIFE-06, không PATCH các món khi đổi visibility quán.
- `401` thiếu/không có phiên active; `403` không phải admin; `400` input
  sai; `404` không có row hoặc PATCH không trả row; `503` lỗi upstream.
  Response no-store; không trả body lỗi upstream.
- `409` xung đột dữ liệu từ Data API (ví dụ slug trùng/FK); không trả lỗi
  chi tiết của database. Không tự retry POST khi timeout vì có thể đã ghi.
- Trường nội dung whitelist theo schema:

| Kind | Bắt buộc khi tạo (ngoài `is_public`) | Trường tùy chọn/sửa |
| --- | --- | --- |
| restaurant | `slug`, `name_vi`, `name_en`, `address` | các trường trên, `description_vi/en`, `image_key`, `map_url`, `latitude`, `longitude` |
| dish | `restaurant_id` UUID, `name_vi`, `name_en` | các trường trên, `description_vi/en`, `price_vnd`, `image_key` |
| article | `slug`, `title_vi`, `title_en` | các trường trên, `body_vi/en`, `image_key` |
| editorial_selection | `slug`, `title_vi`, `title_en` | các trường trên, `description_vi/en`, `sort_order`, `image_key` |

Tên/tiêu đề 1..200 Unicode code points, địa chỉ 1..500 sau trim, slug theo
regex schema; price null hoặc integer 0..2147483647, sort_order int32.
`image_key` hiện chỉ null/pho/rice theo constraint đã có, chưa là upload
Storage. Description/body là plain text, giữ nguyên whitespace; không nhận
null cho cột NOT NULL. PATCH không rỗng; trường ngoài whitelist bị 400,
không âm thầm bỏ qua. Không nhận `id`, actor, timestamps hoặc quyền từ body.

Tọa độ null hoặc số hữu hạn: latitude [-90,90], longitude [-180,180].
Map URL null hoặc link Google Maps HTTPS trực tiếp theo allowlist frontend
hiện hành (google.com/www.google.com đường dẫn `/maps`, hoặc maps.google.com),
không userinfo/port ngoài HTTPS chuẩn; không theo short link/redirect hay
gọi provider mới. Tọa độ chưa đủ hợp lệ thì frontend giữ fallback hiện hành.

### Khu vực và membership tuyển chọn — slice local

| Route dưới `/api/admin/catalog` | Thao tác |
| --- | --- |
| `GET /areas` | Các khu vực hiện có, sort_order rồi id |
| `GET /restaurant/{id}/areas` | Các liên kết khu vực của quán |
| `POST /restaurant/{id}/areas` | Body `{"areaId":"<uuid>"}`, trả 201 + row |
| `DELETE /restaurant/{id}/areas/{areaId}` | Xóa đúng liên kết, trả 204 |
| `GET /editorial_selection/{id}/items` | Membership theo position, kind, id |
| `POST /editorial_selection/{id}/items` | Body `{"itemKind":"restaurant|dish","itemId":"<uuid>","position":0}`, trả 201 |
| `DELETE /editorial_selection/{id}/items/{kind}/{itemId}` | Xóa đúng membership, trả 204 |

Mọi route kiểm active/admin, no-store, chuyển JWT người gọi qua Data API.
Parent/target phải đọc được khi thêm; admin có thể chọn nội dung ẩn nhưng
public projection vẫn lọc khả dụng. Position mặc định 0 theo schema, int32;
chưa có endpoint reorder. Không thay toàn bộ liên kết bằng DELETE rồi INSERT
vì không có transaction chung. Trùng liên kết trả 409; thiếu parent/link trả
404; insert không trả đúng một row là 503. Lỗi network không báo thành công
và không tự retry POST. DELETE chỉ báo 204 khi Data API trả row đã xóa.
Selection target đa hình được kiểm trước write; chưa chứng minh race xóa
target đồng thời qua Cloud và chưa có migration tăng bảo vệ cho race đó.

Service/controller + same-origin proxy mới kiểm local bằng fixture,
chưa có trang admin/Cloud acceptance. Delete lifecycle, reorder membership,
CRUD khu vực và upload chưa nằm trong slice này; chưa phải toàn bộ
quản trị Catalog đã hoàn tất.

## Account Administration — hướng Auth Admin được duyệt

**Transport local (2026-12-03):** `SupabaseAuthAdmin` được orchestration
điều phối, không expose trực tiếp. Constructor nhận origin/key server do caller cấu hình,
HTTPS bắt buộc ngoài loopback test, không redirect. `ban(UUID, Duration)` gửi
PUT `ban_duration` theo giây nguyên; `unban(UUID)` gửi `"none"`; `delete(UUID)`
gửi DELETE `should_soft_delete:false`. Duration ở đây là tham số transport,
chưa quyết định thời hạn khóa sản phẩm. Không tự retry request destructive.
404 là UserNotFound, không tự coi complete; lỗi khác là Unavailable không
có body/cause upstream. PUT phải trả id đúng; transport chưa xác nhận trạng
thái ban thực tế bằng GET hậu kiểm.

Hợp đồng đối chiếu `@supabase/auth-js` **2.119.2** cài trong frontend
(`GoTrueAdminApi.updateUserById/deleteUser`), và OpenAPI của supabase/auth:
DELETE mới trả `{}`, không dựa vào user object để chứng minh cleanup.
Chưa dùng credential thật, chưa xác nhận server-key compatibility Cloud.

**Owner duyệt triển khai/kiểm local; chưa áp Cloud:**
thu hồi EXECUTE trực tiếp của authenticated trên RPC
`admin_set_account_state(uuid,boolean,boolean)` cũ; thay bằng đường reserve
operation kiểm `auth.uid()`/active/admin, self/last-admin dưới lock và ghi
receipt. Hoàn tất step Auth/cleanup chỉ qua RPC server hẹp, không client tự
đánh dấu complete hoặc mở khóa DB. Cần diff migration/grants/rollback,
đối chiếu test GRAB-5/locked scripts dùng RPC cũ, trước implementation quyền.
Không thêm quyền đổi role vào web chỉ vì RPC cũ có tham số make_admin.

Migration nguồn và replay mới đã triển khai local sau phê duyệt; trước
Cloud vẫn phải review diff/grants và chuyển các live scripts dùng RPC cũ.
Rollback vận hành phải dừng endpoint lifecycle, giữ khóa/receipt chưa hoàn
tất và phục hồi có kiểm soát; không tự xóa receipt pending hoặc mở lại RPC
client cũ để “sửa” test mất quyền.

**RPC nguồn nháp `20261203_10_account_operations.sql`:**

- `begin_account_operation(p_request_id,p_target,p_action)` dành cho JWT
  authenticated: lấy actor từ auth.uid(), kiểm admin/active, cấm tự tác động;
  giữ cờ is_admin hiện có khi đóng băng target. Advisory lock dùng chung
  với guard admin cuối; khóa cả row actor để snapshot cũ không vượt guard.
- Request UUID được buộc actor/target/action, cùng ID được retry; đổi nghĩa
  là conflict. Một target chỉ có một pending/partial operation.
- `get_account_operation(p_request_id)` chỉ admin khởi tạo được đọc qua RPC;
  không có grant CRUD trực tiếp bảng receipt.
- `claim_account_operation(p_request_id)` chỉ service_role: một executor
  bền vững trong DB; receipt đã complete không cho chạy lại Auth. Claim
  đang chưa xác định không tự hết hạn hoặc cấp lại cho executor khác.
- `complete_account_operation(p_request_id,p_execution_token)` chỉ service_role: lock chỉ
  complete khi Auth banned_until ở tương lai; unlock chỉ bỏ khóa ứng dụng
  sau khi Auth xác nhận không còn ban. Delete chỉ complete khi Auth và dữ
  liệu riêng/comments/notification đã không còn. Storage vẫn phải được
  Spring xử lý trước Auth delete; RPC này không chứng minh Storage cleanup.
- `fail_account_operation(p_request_id,p_execution_token)` chỉ server: giữ
  trạng thái chặn và execution claim, đổi receipt sang partial; không hạ
  complete thành partial. Token phải khớp; public reserve/get dùng projection
  riêng không chứa execution_token.
- `purge_completed_account_operations()` chỉ server: dọn complete quá 30
  ngày; không dọn pending/partial và chưa có Cron được bật.
- Receipt có UUID actor/target/request, action/status/timestamps; không FK
  vào Auth để còn retry sau khi xóa. Không email, nội dung bình luận hay
  body lỗi upstream. Complete idempotent; không tự hoàn tất chỉ vì HTTP timeout.

SQL này chưa áp Cloud; Spring orchestration/controller đã được nối bằng
fixture local. Các script test
GRAB-5 gọi RPC cũ cần chuyển sang reservation hoặc giữ làm evidence lịch sử;
không chạy chúng trên Cloud rồi coi việc mất grant là lỗi để mở quyền lại.

Owner duyệt 2026-12-03: Spring điều phối Auth Admin API cho ban/unban và xóa
user, kết hợp trạng thái/RLS chặn phiên cũ; không dùng SQL trực tiếp sửa
schema `auth`. Hướng này thuộc GRAB-9, không thêm phạm vi vào GRAB-8.

Contract local chi tiết nằm dưới đây; thời hạn ban vận hành và cleanup
Storage thật vẫn cần chốt trước khi bật tích hợp. Không tự thêm khóa có thời
hạn vào UI. Không nhận
actor/admin từ body; không cho client gọi Admin API với secret. Giữ luật
admin cuối và không tự khóa/xóa theo DOMAIN. Không cấp credential Cloud
hoặc coi endpoint local là acceptance Cloud.

Nguồn API nền tảng đã đối chiếu:
[updateUserById](https://supabase.com/docs/reference/javascript/auth-admin-updateuserbyid)
(`ban_duration`) và
[deleteUser](https://supabase.com/docs/reference/javascript/auth-admin-deleteuser)
(server-only; soft delete không đảo ngược được).

### Spring Account lifecycle — local GRAB-9

- `POST /api/admin/accounts/{targetId}/operations` body
  `{"requestId":"<uuid>","action":"lock|unlock|delete"}`. Giữ UUID khi retry
  cùng thao tác; đổi target/action với UUID cũ là conflict.
- `GET /api/admin/account-operations/{requestId}` đọc receipt bằng JWT của
  admin khởi tạo. Response chỉ có `id,targetId,action,status,completedAt`.
- POST complete trả 200, pending/partial trả 202, không hiểu là đã làm xong.
  GET trả 200 với status từ DB. Không expose endpoint complete/fail cho client.
- Spring kiểm Auth active/admin trước reserve và trước tác dụng phụ Auth.
  Reserve/read dùng JWT user; complete/fail dùng client server riêng.
  Receipt phải khớp request/actor/target/action trước Auth Admin; sau recheck,
  server claim executor trước Auth, không dùng mutex chỉ trong một JVM.
- Auth hoặc completion lỗi: RPC fail xác nhận trạng thái DB. Nếu fail cũng
  lỗi, 503 `operation_unconfirmed`; không tự tạo receipt partial trong RAM.
- Claim không tự nhả khi lỗi/timeout. Retry receipt đã complete không chạy
  Auth lại; pending/partial đã claim không được tạo executor mới. Cần
  reconciliation vận hành có kiểm chứng khi Auth outcome chưa rõ; chưa có
  endpoint reclaim, không cam kết mọi partial tự retry ngay từ UI.
- Delete 404 sau retry vẫn cần DB completion; cleanup retry-safe phải hoàn
  tất trước Auth delete. Wiring Storage chỉ bật khi có cả
  `GMF_STORAGE_STAGING_BUCKET` và `GMF_STORAGE_PUBLIC_BUCKET` (hai tên khác
  nhau); không mặc định tên bucket. Nếu thiếu, delete vẫn 503 trước reserve.
  Cleanup list/delete/list bằng server credential chỉ trong prefix staging
  của target đã freeze; không xóa ảnh public theo uploader. Đã kiểm HTTP
  fixture, chưa xác nhận Storage Cloud hoặc quyền cấu hình Cloud.
- Lifecycle không bật nếu thiếu URL, publishable key,
  `GMF_SUPABASE_SECRET_KEY`, `GMF_ACCOUNT_BAN_DURATION` (ISO-8601 Duration
  số giây nguyên dương). Không đặt ban-duration mặc định, không đổi `.env`;
  cần owner duyệt config/secret trước Cloud.
- Thiếu config/upstream lỗi 503; thiếu active Auth 401; non-admin/self 403;
  input sai 400; conflict 409; mọi response no-store.

Hiện mới có HTTP fixture service, MockMvc controller và proxy tests. Chưa
kiểm frontend → Spring → Auth/RPC Cloud, credential compatibility hoặc
Storage cleanup thật; chưa đủ GRAB-9 Done.

## Storage — owner chọn A, 2026-12-03

Hướng staging riêng tư → Spring validate → bản public vẫn giữ nguyên.
Signed upload từng được ưu tiên, nhưng SDK storage-js 2.119.2 ghi token dùng
không cần xác thực thêm trong 2 giờ; không mặc định lock/unban/Auth/RLS
thu hồi được capability đã cấp. Source đã đọc, chưa thử Cloud.

- **A (đã chọn):** browser upload bằng JWT qua Supabase Storage vào private
  staging; policy kiểm active/admin/ownership. Spring kiểm ảnh và publish.
- **B (không chọn):** giữ signed upload; staging có thể còn ghi bằng
  link cũ đến khi hết hạn sau khóa, dù Spring sẽ chặn publish.

Endpoint/lifecycle đã có local; bucket/policy Cloud vẫn chưa tạo và chờ duyệt.
Owner đã duyệt JPEG/PNG tối đa 5 MiB (5.242.880 byte), 20.000.000 pixels,
áp cả đầu vào và bản sạch đầu ra. Ảnh public thuộc Catalog, không xóa khi
xóa tài khoản uploader; chỉ dọn staging riêng của tài khoản. Lifecycle
publish/attach/recovery và cleanup nhiều bước đã kiểm local; không coi
quota Free là business rule.

Local đã có `CatalogImageValidator(maxBytes,maxPixels)` và policy nháp
`20261203_11_storage_staging.sql`. Validator hỗ trợ JPEG/PNG, đối chiếu MIME
với decoder, đọc stream tối đa maxBytes+1, kiểm pixels trước decode, loại
warning và re-encode bytes sạch. Giới hạn đầu vào/đầu ra cùng maxBytes;
không resize/crop, không gọi dịch vụ ảnh. Constructor cap tối đa 50.000.000 byte là
guard kỹ thuật dưới trần Free, không chọn limit file sản phẩm.

Nháp path staging: `<auth.uid>/<upload-uuid>.png|jpg|jpeg`, owner_id khớp
caller, active/admin; không upsert. Public chỉ được nhận bytes sạch do server
ghi, không copy lại raw object staging có thể thay đổi sau validate. Tên
bucket là đề xuất trong source, chưa tạo tài nguyên Cloud. Upload/publish
HTTP đã có local; Cloud acceptance còn mở; `image_key` chỉ nhận key
`catalog/<uuid>` đã đăng ký qua lifecycle.

`SupabaseCatalogStorage` được `CatalogLifecycleService` gọi: GET private
staging dùng caller JWT + publishable key; validate snapshot 5 MiB/20MP;
POST chỉ bytes đã sanitize bằng server key, `x-upsert:false`, key
`catalog/<asset-uuid>.png|jpg` không gắn ownership uploader. Transport không
tự retry mutation hoặc follow redirect.

### Catalog lifecycle HTTP — local

| Method / path | Việc |
| --- | --- |
| `POST /api/admin/catalog/{kind}/{id}/operations` | Command `{requestId, action, uploadId?, extension?}`; `action` là `publish` hoặc `delete`; JWT admin reserve rồi Spring chạy Storage/Auth/DB |
| `GET /api/admin/catalog-operations/{id}` | Đọc receipt theo ID, không phát lại command |
| `GET /api/admin/catalog/areas` | Danh sách khu vực cho chọn |
| `GET/POST/DELETE /api/admin/catalog/restaurant/{id}/areas[/{areaId}]` | Membership quán–khu vực |
| `GET/POST/DELETE /api/admin/catalog/editorial_selection/{id}/items[/{kind}/{itemId}]` | Mục tuyển chọn |
| `PATCH /api/admin/catalog/editorial_selection/{id}/items/{kind}/{itemId}` | Đổi thứ tự mục tuyển chọn |

Trạng thái receipt: `pending`, `partial`, `complete`, `cancelled`. HTTP 200
khi `complete`/`cancelled`, 202 khi còn `pending`/`partial`, 503 khi outcome
chưa xác nhận. Publish: reserve asset ID, upload bản sạch, attach key vào
target, complete chỉ sau xác nhận. Delete: freeze target/relations, DB xóa
theo rules, cleanup đúng asset staging/public còn tham chiếu, complete sau
xác nhận. `cancelled` chỉ sau human attestation executor cũ đã quiescent;
không xóa ảnh đã attach và không phát lại lệnh Auth.

Cleanup staging có batch100, luôn list offset0 sau delete để không bỏ sót
trong tập đang thu nhỏ, xác nhận rỗng trước return. Provider lỗi/404 bucket,
path lạ/folder, duplicate hoặc object còn lại không được xem là complete.
Giới hạn1000 batch là guard công việc mỗi lần, chạm guard trả unconfirmed,
không xóa public Catalog. Chưa bật job dọn upload dở/mồ côi.

### Gói thiết kế còn lại — OWNER ĐÃ DUYỆT LOCAL, 2026-12-04

Owner đã duyệt gói ba phần bên dưới để triển khai/test local.
Không áp migration, tạo bucket hoặc cấp quyền Cloud từ đề xuất này.

1. **Registry ảnh và biên nhận publish:** thêm registry asset Catalog và
   receipt bền vững, key mới không thuộc tài khoản uploader. Mỗi request gắn
   actor/target/asset/action, không nhận key tùy ý qua PATCH nội dung.
   Admin active dùng JWT reserve/read; client không trực tiếp ghi registry,
   đánh dấu ảnh valid hoặc complete. Spring-only completion kiểm receipt,
   quyền caller và trạng thái target trước attach key. Mở constraint image_key
   có kiểm soát cho asset đã đăng ký, giữ pho/rice/null hiện có. Không publish
   bằng copy raw staging hoặc lấy user-supplied URL từ server.
2. **Xóa Catalog nhiều bước:** receipt + trạng thái đang xóa được DB bảo vệ
   khỏi sửa/công khai lại/attach trong lúc cleanup. RPC JWT reserve làm đích
   không khả dụng, ghi snapshot quán/món và asset liên quan; transaction DB
   xóa quan hệ/comments/replies theo rules, giữ saved marker và recipient
   notification đúng một lần. Spring chỉ xóa asset upload đã hết mọi tham
   chiếu Catalog, không xóa minh họa local pho/rice dùng chung. Server-only
   completion chỉ báo complete sau xác nhận DB và Storage; partial giữ receipt
   và trạng thái không khả dụng. Client không có quyền gọi completion/cleanup.
3. **Recovery có kiểm soát:** giữ nguyên không auto-reclaim claim Auth bất
   định. Bổ sung thao tác vận hành server-only để đối soát receipt/Auth/data/
   Storage sau khi đã dừng hoặc xác nhận executor cũ không còn có thể gửi
   request trễ; không dựa vào lease hết hạn hoặc một lần đọc Auth. Dry-run
   trước confirm, không public endpoint để mở khóa hay phát lại lệnh. Nếu
   chưa chứng minh executor cũ đã yên thì tiếp tục partial, không giả complete.

Các phương án không chọn trong đề xuất: ghi key ảnh trực tiếp từ browser
(không chứng minh validation); chỉ giữ tiến trình trong RAM (mất retry sau
restart); auto-expire claim Auth (race đã có regression). Đề nghị duyệt
gói trên đã được duyệt để viết migration/RPC/implementation và test local; diff Cloud
cuối, bucket/config/credential, dữ liệu test và cleanup vẫn trình riêng.
