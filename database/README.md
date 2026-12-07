# Database migrations

Nguồn SQL duy nhất cho schema sản phẩm mới. Migration 01–06 đã áp Cloud trong
GRAB-5; migration GRAB-8 `20261129_07` và `20261202_08` đã được owner duyệt và
áp ngày 2026-12-02. Gate duyệt nằm ở
[`docs/DATABASE.md`](../docs/DATABASE.md).

## Cấu trúc

| Thư mục | Nội dung |
| --- | --- |
| `migrations/` | Migration sẽ chạy theo thứ tự tên file, mỗi file một miền/quyền |
| `replay/` | Harness **local only**: stub role/auth giả lập, kiểm DDL/grants/policy/trigger |

`replay/00_local_stub.sql` tạo role `anon`/`authenticated`/`service_role`,
schema `auth`, bảng `auth.users` và `auth.uid()` đọc
`request.jwt.claim.sub`. Đây không phải Supabase và không được chạy trên
Cloud.

## Replay local

Cần Docker. Từ thư mục repo (PowerShell):

```powershell
docker run --rm -d --name gmf-sqlcheck `
  -e POSTGRES_PASSWORD=localonly -e POSTGRES_DB=gmfcheck `
  -v "${PWD}\database:/db:ro" postgres:17-alpine

$files = @(
  '/db/replay/00_local_stub.sql',
  '/db/replay/01_storage_stub.sql',
  '/db/migrations/20261127_01_catalog.sql',
  '/db/migrations/20261127_02_collections.sql',
  '/db/migrations/20261127_03_community.sql',
  '/db/migrations/20261127_04_accounts.sql',
  '/db/migrations/20261127_05_notifications.sql',
  '/db/migrations/20261127_06_security.sql',
  '/db/migrations/20261127_07_catalog_media.sql',
  '/db/migrations/20261129_07_notification_events.sql',
  '/db/migrations/20261202_08_notification_realtime.sql',
  '/db/migrations/20261203_09_account_presence.sql',
  '/db/migrations/20261203_10_account_operations.sql',
   '/db/migrations/20261203_11_storage_staging.sql',
   '/db/migrations/20261204_12_catalog_operations.sql',
   '/db/migrations/20261204_13_admin_recovery.sql',
    '/db/migrations/20261204_14_catalog_recovery_and_events.sql',
    '/db/migrations/20261206_16_admin_comment_read.sql',
  '/db/replay/10_checks.sql',
  '/db/replay/20_rls_checks.sql',
  '/db/replay/30_notification_events.sql',
  '/db/replay/40_deleted_account.sql',
  '/db/replay/50_account_operations.sql',
   '/db/replay/60_storage_staging.sql',
   '/db/replay/70_catalog_operations.sql',
   '/db/replay/71_catalog_delete_event.sql',
   '/db/replay/80_admin_recovery.sql',
   '/db/replay/85_catalog_failure_recovery.sql',
  '/db/replay/86_parent_hide_notifications.sql',
  '/db/replay/90_admin_hidden_comments.sql'
)
foreach ($f in $files) {
  docker exec gmf-sqlcheck psql -U postgres -d gmfcheck -v ON_ERROR_STOP=1 -q -f $f
  if ($LASTEXITCODE -ne 0) { throw "Failed: $f" }
}
docker rm -f gmf-sqlcheck
```

Kết quả mong đợi: `local replay checks passed`, `local rls checks passed`,
`local notification event checks passed`, `local deleted-account checks passed`,
`local account-operation checks passed`, `local storage staging checks passed`.
GRAB-9 bổ sung `local catalog-operation checks passed`,
`local catalog delete-event checks passed`, `local admin-recovery checks passed`,
`local catalog failure-recovery checks passed`, `local parent-hide notification checks passed`.
Có thể chạy cả11 nhóm từ DB rỗng bằng `.\database\checks\grab9-replay-local.ps1`;
script chỉ tạo và dọn container test có tên theo PID, không chạm Cloud.
Chạy trên DB local rỗng; harness có fixture không idempotent, không chạy lặp
toàn bộ check trên cùng DB đã seed. Nếu lỗi, `ON_ERROR_STOP` dừng ngay.
Migration `20261203_09`..`20261204_14` đã được owner duyệt và áp Cloud;
SQL16 `20261206_16_admin_comment_read.sql` được duyệt/áp 2026-12-06.
Thêm SQL16 sau SQL14 trong danh sách thủ công bên trên; script replay tự
chọn tất cả migration theo tên. Hiện có 12 nhóm check; SQL90 kiểm moderation
hidden qua RLS. `20_rls_checks.sql` hiện dùng RPC reservation mới thay RPC state cũ
đã thu hồi; evidence GRAB-5 lịch sử không bị viết lại.

`01_storage_stub.sql` chỉ mô phỏng metadata/grants Storage cho test RLS;
không phải bucket, object bytes, Storage HTTP hay policy Cloud thực tế.
SQL11 không tạo bucket và giả định owner_id text/RLS platform; phải inspect
schema/grants/policy hiện hữu đúng project trước duyệt Cloud.

SQL12 thêm registry/receipt Catalog và đóng DELETE trực tiếp của client;
attach ảnh upload phải qua server-only completion sau validate, không PATCH
key tùy ý. DELETE lifecycle gồm reserve/hide, DB apply, Storage cleanup và
finish; event unavailable dùng thời điểm receipt để không trùng hide/delete
khác transaction. Harness71 cố ý commit transaction local đầu để kiểm điều
này; không được chạy các file replay trên Cloud.

SQL13 thêm inspector/recovery chỉ service_role. Inspector chứa execution
capability nội bộ, không in response ra log/evidence. CLI chỉ in whitelist
Preview. Không cấp authenticated quyền inspect/recover và không mở HTTP
endpoint. Attestation executor-quiescent do operator chịu trách nhiệm,
không phải bằng chứng tự động từ timeout/lease.

SQL14 thêm trạng thái `cancelled`, chỉ hủy sau khi executor cũ quiescent,
không xóa asset đã attach; fan-out notification khi ẩn quán cho người chỉ
lưu món và giữ cờ public riêng của món. `lock_catalog_lifecycle()` cập nhật
một row mutex để giao dịch REPEATABLE READ chồng lấn fail-closed thay vì
cùng reserve từ snapshot cũ. Kiểm riêng:

```powershell
.\database\checks\grab9-replay-local.ps1 -Race catalog
```

Script từ chối DB đã có Auth user; caller dọn container `gmf-grab9-*` tự tạo.

Kiểm cạnh tranh hai admin: trên container local riêng có DB rỗng, replay
stub + các migration đến `20261203_10` **trước** các file fixture 10/20:

```powershell
$env:GMF_LOCAL_SQL_CONTAINER = "gmf-grab9-ops-final"
node database/checks/grab9-admin-race.mjs
```

Script chỉ nhận tên container `gmf-grab9-*`, từ chối DB đã có Auth user.
Hai session REPEATABLE READ chốt snapshot trước cùng barrier rồi gửi hai
request khóa nhau; chỉ một commit, một fail-closed, một admin còn active.
Không reset hay dọn database có dữ liệu ngoài fixture tự tạo. Caller phải
dọn container test của mình sau chạy.

## Kiểm Cloud bằng Auth thật

Sau khi owner tạo test user (Auto Confirm) và đặt secret ngoài repo:

```powershell
$env:GMF_SUPABASE_URL = "https://<ref>.supabase.co"
$env:GMF_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_..."
$env:GMF_TEST_USERS_FILE = "C:\path\outside\repo\grab5-test-users.json"
node database/checks/cloud-auth-rls.mjs --identity   # in UUID để seed admin/notification
node database/checks/cloud-auth-rls.mjs              # 39 check A/B/locked/admin
```

Script không in token/mật khẩu. Kết quả GRAB-5 ngày 2026-11-27:
[`docs/evidence/grab5-cloud-migration-2026-11-27`](../docs/evidence/grab5-cloud-migration-2026-11-27/README.md).

GRAB-8 dùng cùng file secret shape `{a,b,admin}`:

```powershell
node database/checks/grab8-cloud-auth.mjs
```

Script tạo fixture `GRAB-8 cloud`, kiểm comment/reply, thông báo 4 loại qua
Data API, RLS A/B, mark-read và quyền admin, rồi xóa fixture trong `finally`.
Notification không xóa được qua Data API; script in `startedAt`, sau đó dọn
bằng kênh SQL quản trị đã duyệt:
`delete from public.notifications where created_at >= '<startedAt>';`.

Các tầng còn lại (cùng file secret, dọn notification theo `startedAt`):

```powershell
# Spring đang chạy với GMF_SUPABASE_URL/KEY trỏ Cloud, cổng 4280
$env:GMF_SPRING_URL = "http://127.0.0.1:4280"
node database/checks/grab8-cloud-spring.mjs    # 16 check API/target_path/guard
node database/checks/grab8-cloud-realtime.mjs  # 9 check Realtime 2 client + RLS
node database/checks/grab8-cloud-locked.mjs    # 8 check token cũ bị khóa
# frontend dist + Spring; script tự mở 2 Chrome headless
node database/checks/grab8-cloud-browser.mjs   # 18 check hai tab + reconnect
```

Kết quả 2026-12-03: 26/26, 16/16, 9/9, 8/8, 18/18 pass; fixture đã dọn.
Script browser ghi ảnh/kết quả vào `docs/evidence/grab8-cloud-2026-12-02/`.
Script không in token/mật khẩu; vẫn không chứng minh event Catalog GRAB-9.

## Giới hạn bằng chứng

Harness chứng minh SQL chạy từ database rỗng theo đúng thứ tự, grant/policy
được tạo, trigger reply/last-admin/marker hoạt động và policy lọc đúng cho
caller giả lập. Nó **không** chứng minh:

- Supabase Cloud chấp nhận migration hoặc migration history;
- token/JWT thật, PostgREST, Auth hook hay email;
- migration replay trên baseline Cloud hiện tại;
- frontend/Spring gọi Data API.

Các tầng đó phải kiểm riêng sau khi owner duyệt gate.
