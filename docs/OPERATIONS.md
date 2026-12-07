# Vận hành — hướng monolith

Một backend Spring Boot, frontend React/Vite (SSR theo hướng đã duyệt), một
project Supabase. Không deploy năm service, không quản trị HMAC theo cặp,
runtime role/machine identity hoặc outbox HTTP giữa năm process cũ.

Trước khi thay Cloud: xác nhận đúng project, inventory dữ liệu/đối tượng/phụ
thuộc, bảo vệ cấu hình nền tảng, thao tác migration theo thứ tự, đọc lại kết
quả và dừng khi trạng thái không xác định. Không reset toàn project, sửa
Supabase Auth/SMTP/billing, xóa `auth`/`storage`, hoặc xóa migration ledger.

**Dọn Cloud đã thực hiện 2026-11-27, target `bdhavbwmxbttymerizvx`:**
trước dọn 5 schema ứng dụng/10 bảng đều rỗng, 2 public view, 3 function
ứng dụng, 8 role và 17 migration history entries; 0 Auth user, 0 Storage
object. Hai lần thử migration đầu lỗi quyền owner/SET ROLE và rollback, không
để lại mutation. Migration `20261127091758` bỏ đối tượng ứng dụng đích danh
trong một transaction; migration `20261127091831` bỏ default ACL phụ thuộc
và 8 role. Đọc lại: 0 schema/role/function/view ứng dụng, `public` không có
bảng/view sản phẩm; Auth user và Storage bucket/object đều 0; ledger có
19 entries (giữ 17 entry lịch sử). GET Data API vào `catalog_restaurants`
trả 404/PGRST205 như mong đợi sau khi view bị bỏ.

**Giới hạn chưa kiểm từ MCP:** cấu hình Dashboard Auth hook đang bật/tắt
không đọc được qua SQL; function `account_admin.machine_access_token_hook`
đã xóa theo hướng cũ, nên phải xác nhận hook đã tắt trên Dashboard trước
khi tạo Auth user mới. Không dùng phép đếm 0 user làm bằng chứng cấu hình
hook. Security advisor còn cảnh báo cũ ở `public.rls_auto_enable()`; đây là
function/event trigger nền tảng không bị xóa trong đợt dọn:
https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
và https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable.

Secret chỉ qua kênh đã duyệt, không commit hay in log. Kế hoạch backup,
hosting miễn phí, cấu hình và phục hồi cho hệ thống mới cần chốt trước release.

## Capability Supabase ưu tiên — owner duyệt hướng 2026-12-03

- Storage: upload bằng JWT vào private staging (owner chọn A bên dưới), Spring validate trước công khai
  theo hướng hiện hành. Cần chốt policy/ownership, loại và dung lượng file,
  cleanup upload dở/object mồ côi và kiểm quota miễn phí trước khi tạo bucket.
- Cron: dự kiến purge notification quá 90 ngày theo retention đã duyệt;
  chưa bật job. Trước triển khai phải kiểm khả dụng/giới hạn free, quyền
  chạy tối thiểu, batch/index, lịch chạy, evidence và cách tắt job.
- Auth Admin: credential server riêng, không đổi `.env` hay cấu hình Cloud
  khi chưa được duyệt. Thử ban/unban/delete cần target test được cho phép;
  không xóa user thật để nghiệm thu. Thử lỗi từng bước và retry trước báo xong.

Các mục này không phải evidence đã triển khai hay quyền bật billing/deploy.

### Storage — khảo sát 2026-12-03, chưa bật Cloud

Nguồn chính thức đã đọc: https://supabase.com/pricing.
Free hiện công bố 1 GB file storage, 5 GB egress và 5 GB cached egress,
max upload 50 MB; Image Transformations không có trong Free. Đây là quota
nền tảng, không tự chốt giới hạn file sản phẩm thành 50 MB, không chứng minh
project còn quota hoặc cho phép billing. Không dùng transformation trả phí.

SDK cài sẵn `@supabase/storage-js` 2.119.2, source
`src/packages/StorageFileApi.ts` dòng 332–367 ghi signed upload URL dùng
không cần xác thực thêm, valid 2 giờ; uploadToSignedUrl không yêu cầu quyền
objects RLS. Do đó không dựa vào khóa account/RLS để hứa thu hồi link cũ.
Chưa chạy thử Cloud; đây là đối chiếu contract/source, không phải acceptance.

**Owner chọn A ngày 2026-12-03:** thay signed upload bằng upload trực tiếp dùng
JWT vào private staging, policy kiểm active/admin/ownership lúc ghi; Spring
vẫn validate và publish bản sạch sau đó. Không giữ ngoại lệ signed link
còn ghi được sau khóa cho luồng upload mới.

Policy nguồn nháp đề xuất tên `gmf-staging` (private) và `gmf-public`
(public, server-only write). Chưa tạo bucket hoặc chốt tên môi trường Cloud.
PNG/JPEG validator local không dùng Image Transformations hoặc package mới;
owner sau đó duyệt giới hạn JPEG/PNG 5 MiB (5.242.880 byte), 20 megapixel.
Ảnh public thuộc Catalog, không xóa theo uploader; xóa tài khoản chỉ dọn
staging riêng. Cleanup/recovery và kiểm quota thực vẫn chưa hoàn tất.

### GRAB-9 recovery operator — local, chưa được phép chạy trên Cloud

`AdminRecoveryMain` là entry point tường minh, không controller hoặc job.
SQL13 inspector trả execution capability cho nội bộ; không log JSON thô,
token hoặc credential. CLI chỉ in domain/request/action/status và cờ tối
thiểu, không email/nội dung comment/object bytes.

Sau build package, mẫu chạy bằng Spring Boot PropertiesLauncher:

```powershell
java '-Dloader.main=vn.grabmefood.admin.AdminRecoveryMain' -cp backend/target/grabmefood-backend-0.0.1-SNAPSHOT.jar org.springframework.boot.loader.launch.PropertiesLauncher catalog <operation-uuid>
```

Mặc định chỉ dry-run. Confirm thêm `--confirm --executor-quiescent`; **không
được dùng flag này chỉ vì request timeout hoặc đọc Auth một lần**. Operator
phải dừng/drain mọi executor cũ và giải quyết request provider đang bay để
chứng minh không còn request trễ. Nếu chưa đủ bằng chứng: giữ partial.
Không auto-reclaim/lease và không có Auth ban/unban/delete trong CLI.

Confirm account-delete kiểm staging trước DB completion; lock/unlock chỉ
hoàn tất nếu DB xác nhận Auth đã khớp hành động gốc. Catalog apply/cleanup/
finish chỉ theo receipt và allowlist key, không upload lại bytes từ CLI.
Thiếu upload đã validate hoặc trạng thái Auth không khớp thì không tự tạo
kết quả; vẫn cần xử lý nguyên nhân theo quyền riêng.

Config cần URL/public key/server credential và hai bucket `gmf-staging`,
`gmf-public` đúng bản nháp. Không có default hoặc thay `.env`. Mẫu trên chưa
là quyền thao tác Cloud; credential và kế hoạch quiescence/test/cleanup cần
owner duyệt trước chạy thật.

## GRAB-9 — trạng thái kiểm Cloud 2026-12-06

Owner đã duyệt và thực hiện SQL09–14, bucket config (ledger SQL15) và SQL16
admin comment SELECT. Đã cấp credential qua User environment trên máy;
agent chỉ nạp vào process Spring/test, không sửa `.env` hoặc in secret.
Không truyền server credential vào process frontend/Chrome của harness mới.

Transport dùng một pool Java dùng chung, connect15s/read30s hữu hạn; không
retry application lệnh ghi/Auth. Browser private request15s và proxy30s có
thể timeout trước backend: đọc lại đúng receipt, không coi đó là rollback,
không auto cleanup staging khi chưa rõ kết quả. Mạng tới Cloud có thể vẫn
timeout; tăng budget không là cam kết không bao giờ 503.

Harness Cloud opt-in (Spring/frontend build trước):

```powershell
$env:GMF_TEST_USERS_FILE = '<file-secret-ngoai-repo>'
$env:GMF_GRAB9_ALLOW_CLOUD_FIXTURES = '1'
node database/checks/grab9-cloud-browser.mjs
```

Script tự chạy Spring/SSR/Chrome, dùng bài/quán/comment fixture mới và dọn
đúng ID, không tạo/xóa tài khoản. Lỗi chưa rõ kết quả giữ state ngoài repo.
Kiểm hard-delete chỉ dùng `grab9-cloud-lifecycle.mjs` khi **được duyệt riêng**
và có `GMF_GRAB9_ALLOW_NEW_USER_DELETE=1`; script tạo tài khoản synthetic
confirmed, không gửi email, rồi xóa chính user đó qua Spring. Cần Spring
đang chạy trỏ Cloud ở `127.0.0.1:4399`. Không dùng tài khoản b làm đích xóa.

SQL13/14 recovery đã kiểm dry-run/cancel cho fixture sau dừng executor;
không có Cron/reclaim tự động. Retention chỉ có callable purge, chưa bật job.
Evidence và các giới hạn: [GRAB-9](evidence/grab9-local-2026-12-03/README.md).
