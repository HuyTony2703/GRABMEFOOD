# Database — thiết kế GRAB-5

**Trạng thái:** 6 migration GRAB-5, seed public/hidden và Auth/RLS A/B đã kiểm
trên Cloud ngày 2026-11-27 theo duyệt của owner. **39/39 check đạt**. Hai
migration GRAB-8 (`20261129_07`, `20261202_08`) đã được owner duyệt và **áp
Cloud ngày 2026-12-02**; acceptance tầng database/Data API âm đã đạt, còn
Auth/Realtime/Spring thật chờ phiên đăng nhập test (mục 7.1). Còn giới hạn
chưa kiểm: replay trên baseline Cloud thứ hai, tranh chấp admin cuối, luồng
 sinh thông báo tự động. GRAB-5 đã được owner duyệt Done; Jira đã chuyển Done.
 SQL nguồn ở
[`database/migrations/`](../database/migrations/), đã qua replay local.
Evidence:
[replay local](evidence/grab5-schema-replay-2026-11-27/README.md),
[áp Cloud, anon, Auth/RLS](evidence/grab5-cloud-migration-2026-11-27/README.md).
Trước GRAB-5, target đọc `bdhavbwmxbttymerizvx` có `public` = 0 bảng/view sản
phẩm, `auth`/`storage` là schema nền tảng, 0 Auth user và 0 Storage bucket.
Hiện `public` có 12 bảng sản phẩm; 3 tài khoản test do owner tạo; vẫn 0
Storage bucket. Hai migration dọn cũ vẫn ở history; không tái sử dụng
SQL/role/backend của hướng năm service.
Nguồn nghiệp vụ: [PRD](PRD.md), [DOMAIN](DOMAIN.md).

**Bổ sung GRAB-6:** migration `20261127141928` / `grab6_catalog_owned_media`
thêm `image_key` nullable (hai key asset gốc `pho`/`rice`) vào 4 bảng nội dung,
không đổi Auth/RLS/grants. Seed thêm một quán tham chiếu Google Maps và hai
món demo, giữ các fixture public/hidden đã có. Nguồn:
`database/migrations/20261127_07_catalog_media.sql`,
`database/seeds/grab6-public-demo.sql` và
[asset evidence](evidence/grab6-public-ssr-2026-11-27/ASSETS.md).

## 1. Quyết định đã chốt cho GRAB-5

Owner duyệt ngày 2026-11-27, trừ mục 4 do agent tự chốt theo uỷ quyền:

1. **Đường expose:** bảng cơ sở trong schema `public`, mỗi bảng có `GRANT`
   và RLS riêng; mặc định deny rồi mở đúng surface đã kiểm. Không dùng
   schema riêng + view/RPC facade ở giai đoạn này.
2. **Dấu không khả dụng:** bảng lưu chỉ giữ `target_kind`, `target_id`,
   `saved_at`; không FK tới bảng nội dung, không giữ payload bị ẩn/xóa.
   Đọc lại thì join với nội dung public; không tìm thấy hoặc không public
   thì hiển thị “Không còn khả dụng”. Marker sống theo mục/bộ sưu tập và
   bị xóa khi chủ xóa mục/bộ hoặc tài khoản; không có TTL riêng.
3. **Quyền backend:** thao tác thường dùng JWT người dùng và chịu RLS;
   credential đặc quyền chỉ dùng cho thao tác admin đã xác minh người gọi.
   Browser không bao giờ nhận credential đặc quyền.
4. **Thông báo hai mốc (agent chốt):** sinh thông báo **đồng bộ trong cùng
   transaction** với sự kiện nghiệp vụ, nên “đã lưu lúc sự kiện” và “vẫn lưu
   lúc gửi” được kiểm tại cùng một thời điểm; không tạo bảng lịch sử
   save/un-save. Nếu sau này cần gửi bất đồng bộ, phải thiết kế lại và có
   event history được duyệt. Retention thông báo **90 ngày** kể từ
   `created_at`, sau đó purge; chưa bật job purge ở GRAB-5. Không email/push.
5. **Auth hook cũ:** owner xác nhận đã tắt trên Dashboard ngày 2026-11-27.
   Đây là lời xác nhận của owner, chưa phải bằng chứng agent tự đọc cấu hình.

Owner duyệt hướng thiết kế **không** đồng nghĩa duyệt chạy migration, seed,
tạo user/bucket hay thay đổi Cloud. Gate đó vẫn ở mục 7.

## 2. Mô hình vật lý

Kiểu chung: UUID `gen_random_uuid()`, thời gian `timestamptz`, `text` có
`CHECK` thay cho enum để dễ migration; tên/khóa nội dung dùng `slug` unique.

### Catalog

| Bảng | Cột chính và constraint |
| --- | --- |
| `areas` | `id`, `slug` unique, `name_vi`, `name_en`, `sort_order`, timestamps |
| `restaurants` | `slug` unique, tên/mô tả VI-EN, `address`, `map_url`, `latitude`, `longitude`, `is_public`, `published_at`; public thì phải có `published_at` |
| `dishes` | `restaurant_id` FK → `restaurants` **ON DELETE CASCADE**, tên/mô tả VI-EN, `price_vnd >= 0`, `is_public`; món chỉ khả dụng công khai khi quán cũng public |
| `restaurant_areas` | PK (`restaurant_id`, `area_id`), FK cascade theo quán, restrict theo khu vực |
| `articles` | `slug` unique, tiêu đề/nội dung VI-EN, `is_public`, `published_at` |
| `editorial_selections` | `slug` unique, tiêu đề/mô tả VI-EN, `is_public`, `sort_order` |
| `selection_items` | PK (`selection_id`, `item_kind`, `item_id`), `position`; không FK tới đích để xóa nội dung không phá danh sách, đọc phải lọc khả dụng |

### Collection

| Bảng | Cột chính và constraint |
| --- | --- |
| `collections` | `owner_id` FK → `auth.users` **ON DELETE CASCADE**, `kind` ∈ {restaurant, dish}, `name`; unique (`id`, `kind`) để ghép composite FK |
| `saved_items` | PK (`collection_id`, `target_kind`, `target_id`), `saved_at`; composite FK (`collection_id`, `target_kind`) → `collections(id, kind)` cascade; không FK tới quán/món |

### Community

| Bảng | Cột chính và constraint |
| --- | --- |
| `comments` | `author_id` FK → `auth.users` cascade, `target_kind` ∈ {restaurant, dish}, `target_id`, `parent_id` self-FK cascade, `body` 1..2000 ký tự, timestamps |

Trigger chặn reply lồng cấp hai và lệch target so với comment cha. Trigger
`AFTER DELETE` trên `restaurants`/`dishes` xóa comment theo target, dựa vào
cascade sẵn có của `parent_id` để xóa replies. Xóa `auth.users` cascade
comment của user, kéo theo replies của người khác (BR-ACC-05/06).

### Account Administration

**GRAB-9 draft, chưa áp Cloud:** migration
`database/migrations/20261203_09_account_presence.sql` thay thân `is_active`
để yêu cầu id còn tồn tại trong `auth.users`, ngoài việc không bị khóa.
Lý do: cascade xóa `account_states` khi hard-delete Auth user trước đây khiến
claim cũ bị coi active ở Data API. Không đổi signature/grants/RLS/bảng; user
Auth đang tồn tại nhưng chưa có state vẫn active. Regression local:
`database/replay/40_deleted_account.sql`; đây không phải JWT Cloud proof.
Không rollback về thân hàm cũ khi bật luồng xóa tài khoản vì sẽ mở lại lỗi;
recovery phải khóa luồng liên quan và được owner duyệt riêng.

**Nháp lifecycle quyền GRAB-9, owner duyệt local:** migration
`20261203_10_account_operations.sql` tạo `account_operations` có RLS, không
grant table CRUD cho anon/authenticated/service_role. UUID actor/target không
FK Auth để receipt tồn tại sau hard delete. Index unique target đang
pending/partial và index completed_at phục vụ retention 30 ngày sau complete.
RPC reserve/read cấp authenticated với guard caller; complete/fail/purge chỉ
service_role. Thu hồi authenticated gọi `admin_set_account_state` cũ.
Không có mutation Auth/Storage trong SQL và chưa áp Cloud.

Receipt có execution_token nội bộ, claim chỉ server và không tự hết hạn.
Public reserve/read trả `account_operation_view` không chứa token.
Complete/fail phải mang token executor; partial giữ claim để ngăn Auth cũ
chạy trễ đè lên thao tác mới. Chưa có endpoint reclaim/reconciliation tự động.

| Bảng | Cột chính và constraint |
| --- | --- |
| `account_states` | `user_id` PK/FK → `auth.users` cascade, `is_admin`, `is_locked`, `locked_at`, timestamps |

Không có trigger trên `auth.users`: user chưa có dòng được coi là **active,
không admin**; khóa là có dòng `is_locked = true`. Hàm `is_active()` /
`is_admin()` là `security definer` với `search_path = ''`. RPC
`admin_set_account_state(target_user, make_locked, make_admin)` kiểm actor
qua `auth.uid()`, cấm admin tự khóa/tự bỏ quyền, khóa advisory lock và chặn
admin active cuối. Trigger `protect_last_admin` bảo vệ thêm cả đường service
trực tiếp. Admin đầu tiên do owner chỉ định bằng thao tác được duyệt riêng.

### Notification

| Bảng | Cột chính và constraint |
| --- | --- |
| `notifications` | `recipient_id` FK → `auth.users` cascade, `kind` ∈ 5 loại, `message_vi/en`, `target_kind`/`target_id` cùng null hoặc cùng có, `dedup_key`, `created_at`, `read_at`; unique (`recipient_id`, `dedup_key`) |

## 3. Grants và RLS

Bật RLS trên **mọi** bảng; không có policy nghĩa là deny. Migration cũng
`REVOKE` quyền mặc định của Supabase cho `anon`/`authenticated` trên schema
`public` và `ALTER DEFAULT PRIVILEGES` để bảng mới không tự mở.

| Actor | Catalog public | Collection/saved | Comment | Notification | Account state |
| --- | --- | --- | --- | --- | --- |
| `anon` | SELECT hàng public | deny | SELECT comment của target public | deny | deny |
| `authenticated` active | SELECT như khách; admin ghi catalog nếu `is_admin()` | CRUD của `auth.uid()`; saved insert chỉ target khả dụng | đọc target public hoặc comment của mình; tạo/sửa/xóa của mình; admin xóa mọi comment | SELECT/UPDATE `read_at` của mình | deny trực tiếp; chỉ RPC admin |
| `authenticated` locked | chỉ SELECT public | deny | deny ghi/đọc riêng | deny | deny |
| backend/service | theo caller đã xác minh; không dùng secret rộng thay kiểm tra | như trên | xóa admin khi đã xác minh | tạo thông báo | bootstrap/khóa/xóa theo quy trình riêng |

Chi tiết policy:

- `restaurants` public = `is_public`; `dishes` public = `is_public` **và**
  quán public; `articles`/`editorial_selections` = `is_public`;
  `selection_items` chỉ đọc khi selection public và đích còn khả dụng.
- `saved_items` chỉ đọc/ghi qua bộ thuộc `auth.uid()`; insert còn phải
  `content_is_available(target_kind, target_id)`.
- `comments` insert/update yêu cầu `is_active()`; update chỉ cột `body`;
  delete = tác giả active **hoặc** admin.
- `notifications` chỉ recipient active; update chỉ cột `read_at`.
- `account_states` không cấp `SELECT/INSERT/UPDATE/DELETE` cho
  `anon`/`authenticated`; admin dùng RPC.
- Hàm `security definer` đặt `search_path = ''`, `REVOKE` khỏi `public`,
  cấp `EXECUTE` đúng role. `content_is_available` là invoker để không bỏ RLS.

## 4. Thứ tự migration

Nguồn duy nhất trong repo: `database/migrations/`, chạy theo thứ tự tên file.

1. `20261127_01_catalog.sql` — bảng + FK + constraint + trigger `updated_at`.
2. `20261127_02_collections.sql` — bộ sưu tập và marker.
3. `20261127_03_community.sql` — comment, trigger reply/cleanup.
4. `20261127_04_accounts.sql` — trạng thái tài khoản, hàm quyền, RPC admin,
   trigger admin cuối.
5. `20261127_05_notifications.sql` — hộp thông báo và index.
6. `20261127_06_security.sql` — REVOKE/GRANT, bật RLS, toàn bộ policy,
   `ALTER DEFAULT PRIVILEGES`.
7. `20261129_07_notification_events.sql` — **GRAB-8, chưa áp Cloud**:
   trigger sinh thông báo cho reply/xóa bởi admin/saved target/món mới và RPC
   admin gửi; `security definer` hẹp, actor lấy từ `auth.uid()`, recipient
   không lấy từ body. Replay local (postgres:17-alpine) đã pass cả ba nhóm
   check; chờ owner duyệt diff quyền trước khi áp Cloud.
8. `20261202_08_notification_realtime.sql` — **GRAB-8, chưa áp Cloud**: thêm
   `public.notifications` vào publication `supabase_realtime`. Không đổi quyền
   đọc/ghi; RLS vẫn lọc theo subscriber. Replay local kiểm bảng có trong
   publication; chờ owner duyệt riêng.

Mỗi file idempotent trong một lần chạy mới (không tự `IF NOT EXISTS` để lỗi
sớm nếu chạy lặp), có comment mục đích. Khi áp Cloud, mỗi file là một
migration riêng để history phản ánh đúng thứ tự; không sửa migration đã chạy,
mọi sửa đổi sau đó là migration mới.

**Replay:** harness ở `database/replay/` dựng PostgreSQL container dùng một
lần, tạo stub schema `auth` với bảng `auth.users(id uuid)`, role
`anon`/`authenticated`/`service_role` và `auth.uid()` đọc
`request.jwt.claim.sub`; chạy 6 file từ trạng thái rỗng, rồi kiểm DDL,
grants, policy và trigger. Ngày 2026-11-27 harness đã qua **local**; nó
chứng minh SQL chạy được từ đầu và policy lọc đúng caller giả lập, **không**
thay thế kiểm trên Supabase Cloud, Auth/PostgREST thật hay baseline Cloud.
Không reset project Cloud hiện tại. Lệnh và giới hạn ở
[`database/README.md`](../database/README.md).

## 5. Ca kiểm cần đạt trước khi GRAB-5 Done

Tách tầng: migration/replay → Data API thật → Auth/RLS thật → Spring/frontend
→ đọc lại. Không lấy tầng trước suy ra tầng sau.

- **Catalog:** `anon` chỉ thấy hàng public; ẩn quán làm món của quán không
  còn đọc được; ẩn/xóa không làm lộ payload qua join/selection.
- **Collection:** A không SELECT/INSERT/UPDATE/DELETE bộ/mục của B; A không
  đổi `owner_id`/`kind`; một mục nằm nhiều bộ; save target ẩn bị từ chối;
  marker còn sau khi target bị xóa nhưng không trả payload.
- **Comment:** user không sửa/xóa lời người khác; admin xóa được; reply cấp
  hai bị chặn; xóa parent xóa replies kể cả của người khác; user bị khóa
  không ghi được dù token còn hạn.
- **Account:** user thường không tự thành admin, không sửa `account_states`;
  locked user bị chặn thao tác riêng nhưng vẫn đọc public; admin không tự
  khóa/bỏ quyền mình; không hạ được admin active cuối, kể cả hai request
  cạnh tranh.
- **Notification:** chỉ recipient đọc/đánh dấu; unique dedup chặn trùng;
  không user nào insert được thông báo; broadcast chỉ active thuộc phần
  sinh thông báo (kiểm sau khi có luồng gửi).
- **Denied request không đổi dữ liệu:** so snapshot trước/sau cho mỗi ca âm.
- **GRAB-4:** sau migration, chạy lại smoke đọc bảng thật; chỉ khi đó mới
  xét đóng GRAB-4, không dùng proof 404 cũ.

Ngày 2026-11-27 owner đã duyệt áp migration + seed và tạo 3 tài khoản test
trong Dashboard. Migration, seed catalog và kiểm Auth/RLS A/B đã chạy trên
Cloud: **39/39 check đạt**, gồm locked user dùng token cũ, admin, notification,
marker sau khi ẩn target và denied-request không đổi dữ liệu. Dữ liệu test đã
dọn; secret file đã xóa. Không ghi email, token hay secret vào evidence.
Giới hạn còn lại ở mục 7.

## 6. Điểm còn mở (không tự chốt)

- Cách gán nhiều khu vực/chồng lấn và thứ tự hiển thị (PRD mục 3).
- Hành vi công khai lại nội dung từng bị ẩn, đặc biệt marker tự “sống lại”
  khi target public trở lại; retention marker đã chốt theo vòng đời mục.
- Giới hạn số lượng/độ dài comment (BR-COM-05) — schema đang dùng 2000 ký tự
  như giá trị kỹ thuật tạm, chờ owner chốt.
- Điều phối xóa nhiều bước + trạng thái pending/partial/complete; schema
  hiện chưa có bảng job xóa, sẽ thiết kế cùng luồng admin.
- Sinh thông báo cho 5 loại sự kiện, purge 90 ngày, broadcast admin.
- Hai bản dịch nội dung đang là cột VI/EN; nếu cần thêm locale phải migration.

## 7. Trạng thái triển khai

1. **Đã xong:** áp 6 migration trên `bdhavbwmxbttymerizvx`; 12 bảng bật RLS,
   26 policy; version ghi ở
   [evidence Cloud](evidence/grab5-cloud-migration-2026-11-27/README.md).
2. **Đã xong:** owner tạo 3 tài khoản test (Auto Confirm) và ghi secret vào
   file ngoài repo; agent đăng nhập bằng password grant thật, thêm dòng admin
   bằng SQL được duyệt. Secret file đã xóa, evidence chỉ còn UUID. 3 account
   test vẫn tồn tại; MCP không có Auth Admin để xóa.
3. **Đã xong:** seed catalog public/hidden; seed notification và dữ liệu test
   qua Data API/SQL; sau kiểm đã dọn bộ/mục lưu/comment/notification test.
4. **Một phần:** replay container local đã qua. **Chưa** replay 6 migration
   trên một baseline Cloud thứ hai.
5. **Đã xử lý:** `public.rls_auto_enable()` bị thu hồi `EXECUTE` khỏi
   `public`/`anon`/`authenticated` bằng migration riêng; advisor không còn
   cảnh báo anon gọi được. Chưa drop function.
6. **Chưa kiểm:** tranh chấp admin cuối trên Cloud (mới có trigger local),
   luồng sinh thông báo tự động, xóa tài khoản nhiều bước/pending-partial.

### 7.1 GRAB-8 — hai migration đã áp Cloud ngày 2026-12-02

Owner duyệt nội dung diff và duyệt áp ngày 2026-12-02. Migration history:
`20261202115643 grab8_notification_events` và
`20261202115705 grab8_notification_realtime`. Nguồn repo:

1. `database/migrations/20261129_07_notification_events.sql`
   - Tạo 4 trigger function `security definer` (`search_path = ''`):
     `notify_comment_reply`, `notify_comment_removed`,
     `notify_saved_target_unavailable`, `notify_restaurant_new_dish`.
   - Tạo 5 trigger: reply sau INSERT `comments`; xóa sau DELETE `comments`;
     ẩn/xóa `restaurants`; ẩn/xóa `dishes`; món mới sau INSERT `dishes`.
   - Tạo 2 RPC admin `admin_send_notification(uuid,text,text)` và
     `admin_send_broadcast(text,text)`, kiểm `auth.uid()` + `is_admin()` trong DB.
   - Quyền: `REVOKE ALL` 4 trigger function khỏi `public, anon, authenticated`;
     `REVOKE` RPC admin khỏi `public, anon`; `GRANT EXECUTE` 2 RPC cho
     `authenticated`. **Không** cấp INSERT trực tiếp trên `notifications`.
   - Không đổi bảng/cột/RLS policy hiện có; không đổi quyền đọc của người dùng.
   - Rollback: `drop trigger` 5 trigger; `drop function` 6 function.
2. `database/migrations/20261202_08_notification_realtime.sql`
   - `alter publication supabase_realtime add table public.notifications;`
   - Không đổi grant/RLS; subscriber vẫn chỉ nhận hàng qua policy SELECT của mình.
   - Rollback: `alter publication supabase_realtime drop table public.notifications;`

**Đã chứng minh local** (postgres:17-alpine, replay từ DB rỗng): 5 loại thông
báo, dedup theo recipient, nhiều bộ cùng đích chỉ 1 dòng, bỏ lưu trước sự kiện
không nhận, lưu lại trước sự kiện chỉ 1 dòng, user khóa không nhận, broadcast
chỉ active, non-admin bị từ chối, reply lỗi không để lại thông báo, xóa quán
không gửi nhầm thông báo xóa comment, trigger function không gọi được, bảng
nằm trong publication.

**Đã chứng minh trên Cloud (2026-12-02):** 6 function + 5 trigger + publication
đúng; acceptance tầng database chạy trong transaction rollback với 3 tài khoản
GRAB-5 (claim `auth.uid()`) đạt các ca reply, self-reply, món mới, admin xóa
comment, ẩn quán đã lưu, broadcast/single send, non-admin bị từ chối, RLS đọc
riêng, user bị khóa và direct insert bị chặn. Data API với publishable key:
đọc public 200; đọc/ghi `notifications` và gọi RPC admin đều 401. Chi tiết:
[evidence Cloud](evidence/grab8-cloud-2026-12-02/README.md). Sau chạy đã kiểm
0 notification/comment/collection/fixture và 0 user bị khóa.

**Đã chứng minh trên Cloud bằng JWT/Auth thật (2026-12-03):** password grant
cho 3 tài khoản GRAB-5 (owner giữ file secret ngoài repo) rồi gọi PostgREST:
26/26 ca Auth/Data API đạt (reply, ownership comment, RLS đọc riêng, mark-read,
admin broadcast/direct, direct insert bị chặn, admin xóa comment). Spring Boot thật
trỏ Cloud: 16/16 (`target_path` thật và null sau khi đích bị xóa, mark-one/
mark-all, guard 401/403). Locked token: 8/8 (token cũ bị từ chối, mở khóa
hoạt động lại). Chrome thật hai tab: 18/18 (tăng chưa đọc không reload, tab
offline không nhận, reconnect refetch đủ). Fixture đã dọn: 0
notification/comment/collection/saved_item. Chi tiết và lệnh:
[evidence Cloud](evidence/grab8-cloud-2026-12-02/README.md).

**Chưa chứng minh:** event Catalog từ GRAB-9 (ẩn/xóa quán-món, thêm món
end-to-end) và job purge retention 90 ngày. Đây là phần mở, không phải
end-to-end đã đạt; không thuộc phần đóng GRAB-8 đã được owner nghiệm thu.

**Nghiệm thu:** owner duyệt evidence và yêu cầu hoàn tất ngày 2026-12-03;
Jira GRAB-8 đã Done, comment evidence `10161`. Không nghiệm thu thay GRAB-9
hoặc job purge; không có quyền thay Cloud mới từ việc đóng task.

Owner đã duyệt đóng GRAB-5 dựa trên evidence hiện tại; Jira đã chuyển **Done**.
Các giới hạn mục 7 vẫn là nợ kiểm chứng, không phải acceptance đã đạt.

### 7.2 GRAB-9 — bản nháp local 2026-12-04, chưa áp Cloud

Owner duyệt local registry/receipts publish, receipt/freeze xóa Catalog và
recovery server-only. Migration09–14 không được suy ra là quyền Cloud:

- SQL09 kiểm Auth user còn tồn tại trong `is_active`.
- SQL10 receipt account + executor claim bền vững, đóng RPC state cũ.
- SQL11 JWT staging active/admin/ownership, không upsert/public write.
- SQL12 `catalog_assets` không FK uploader; `catalog_operations` binding
  actor/target/action/upload và executor token. RLS không có client CRUD;
  JWT reserve/read và service_role claim/apply/fail/finish tách riêng.
  Trigger serialize writes, chặn sửa/republish target đang xóa; DELETE DML
  client bị thu hồi. Constraint key mới chỉ có hiệu lực với guard/RPC,
  không cấp browser quyền đánh dấu ảnh valid.
- SQL13 `reconciled_at`, inspect/recover chỉ service_role; quiescence là
  operator attestation, không tự nhả claim hoặc phát lại lệnh Auth.
- SQL14 trạng thái `cancelled`, cancellation sau quiescence không xóa asset
  đã attach; fan-out notification khi ẩn quán cho người chỉ lưu món, giữ cờ
  món riêng. `lock_catalog_lifecycle()` cập nhật một row mutex để giao dịch
  REPEATABLE READ chồng lấn fail-closed; catalog race 1 commit/1 fail-closed.

Local replay nguồn rỗng đã qua11 nhóm SQL
(10/20/30/40/50/60/70/71/80/85/86), có test metadata Storage giả lập,
shared-reference cleanup và event dedup khác transaction. Không chứng minh
Storage HTTP, schema cache/PostgREST hay grants/RLS Cloud thực. Không tạo
bucket, object hay user Cloud trong lượt này.

### 7.3 Cập nhật GRAB-9 trên Cloud — 2026-12-06

Mục 7.2 là lịch sử gói local trước duyệt Cloud. Owner sau đó duyệt SQL09–14;
đã áp lên `bdhavbwmxbttymerizvx`, tạo `gmf-staging` private và `gmf-public`
public (JPEG/PNG, 5 MiB). Cấu hình bucket được lưu trong migration ledger
Cloud `grab9_15_storage_buckets`; không có bucket thật trong replay local.

Owner duyệt thêm SQL16 ngày 2026-12-06:
`database/migrations/20261206_16_admin_comment_read.sql`, policy
`comments_admin_read` cho SELECT authenticated khi `public.is_admin()`.
Không đổi grant/author-update hoặc quyền public/ordinary đọc hidden.
Đã apply `grab9_16_admin_comment_read` và kiểm browser/JWT thật.
Replay mới có thêm `90_admin_hidden_comments.sql` (admin active đọc/xóa
hidden; non-author ordinary và admin locked không đọc được).

Evidence hiện hành và hậu kiểm cleanup:
[GRAB-9](evidence/grab9-local-2026-12-03/README.md).
