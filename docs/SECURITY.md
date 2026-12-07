# Bảo mật — ranh giới mới

**Trạng thái:** thiết kế quyền Data API/monolith mới chưa hoàn tất.

Supabase Auth xác thực user; publishable key không phải chứng thực danh tính.
RLS và grants bảo vệ dữ liệu truy cập từ browser; server phải xác minh caller
và trạng thái tài khoản trước thao tác đặc quyền. Secret, service_role và
password chỉ ở server/công cụ quản trị được phép. Không mở dữ liệu user B cho
user A, không cho user tự khai admin hoặc bỏ qua khóa bằng phiên còn hạn.

Không cần chứng minh scope riêng giữa năm service vì kiến trúc đó đã bị bỏ.
Không mặc định một secret rộng là an toàn chỉ vì backend là monolith; xác
minh quyền người dùng và hạn chế surface theo từng luồng. Storage cần policy
upload/ownership; Realtime không thay kiểm quyền khi đọc dữ liệu thật.

Acceptance tối thiểu: Auth/RLS A/B, client không ghi dữ liệu admin, locked user
bị chặn, hidden/deleted không lộ, denied requests không đổi dữ liệu.

## Quản trị tài khoản — hướng được duyệt 2026-12-03

REQ-ADM-04..05, BR-ACC-02..09: browser gọi Spring; Spring xác minh Auth user,
active/admin bằng quyền hiện hành trước khi dùng Auth Admin API. Credential
đặc quyền riêng chỉ ở server, không trả qua client-config, không ghi log;
request người dùng thường vẫn dùng JWT người dùng và RLS.

Ban/unban phía Auth kết hợp trạng thái ứng dụng: không giả định ban, sign-out
hoặc xóa Auth làm access token đã cấp mất hiệu lực ngay. Giữ chặn thao tác
riêng bằng trạng thái/RLS; public vẫn đọc như khách. Mở khóa chỉ báo thành
công sau khi hai phía đồng bộ, không tự phục hồi phiên cũ. Nếu đồng bộ lỗi,
giữ trạng thái chặn và báo partial/retry, không tự mở quyền.

Guard không tự khóa/xóa và admin active cuối phải được kiểm dưới cơ chế
chống cạnh tranh ở DB trước tác dụng phụ Auth. RPC đổi trạng thái hiện có
không phải bằng chứng đã tích hợp Auth Admin; thiết kế GRAB-9 phải rà surface
gọi trực tiếp để không bỏ qua điều phối Spring.

Xóa phải chặn trước, xử lý dữ liệu theo BR-ACC-05..06, xử lý object Storage
nếu có, rồi xóa Auth; lưu tiến trình đủ để retry sau lỗi/timeout. Không coi
soft delete Auth là tính năng khôi phục. Cần duyệt riêng contract/migration
cho tiến trình, credential và thử nghiệm Cloud; chưa có quyền thao tác thật.

## Storage upload — owner chọn A, 2026-12-03

Khảo sát SDK storage-js 2.119.2 xác nhận signed upload URL có hiệu lực 2 giờ,
không yêu cầu xác thực thêm khi dùng. Không tuyên bố tài khoản bị khóa sẽ
làm token upload đã cấp mất hiệu lực ngay. Chặn publish sau khóa chỉ bảo vệ
public content, không chứng minh chặn được ghi staging bằng link cũ.

Owner đã chọn: upload bằng JWT vào staging private, Storage RLS kiểm
`is_active()` + admin + ownership/path; Spring validate và publish theo
quyền thật. Không dùng signed upload cho luồng này. Chưa tạo bucket/policy
Cloud; policy nguồn nháp ở `20261203_11_storage_staging.sql`.

Nháp chỉ cho authenticated active/admin INSERT/SELECT/DELETE staging của
chính mình (`owner_id` + folder auth.uid), tên file UUID.png/jpg/jpeg.
Không có UPDATE/upsert hoặc client ghi public; không có grant anon đọc
metadata private. Phải kiểm schema owner_id và toàn bộ policy hiện hữu khi
trình áp Cloud: policy permissive khác có thể làm yếu giới hạn này.

`CatalogImageValidator` local nhận giới hạn byte/pixel từ caller, giới hạn
đọc stream trước decode, kiểm format thực và dimensions trước đọc pixels,
reject decoder warning rồi re-encode không metadata/tail. Không dùng tên
file hoặc MIME khai báo làm bằng chứng ảnh hợp lệ. Owner đã duyệt JPEG/PNG,
5 MiB và20 megapixel; transport áp các giới hạn này nhưng chưa có endpoint
publish. Transport upload bytes đã làm sạch vào object mới, không copy raw
staging sau lần validate; caller authorization/receipt phải ở orchestration.
Ảnh public thuộc Catalog, không xóa khi xóa uploader. Cleanup tài khoản chỉ
dọn prefix staging sau freeze, list lại xác nhận rỗng trước Auth delete;
không có config bucket thì delete vẫn bị chặn trước reserve.

## Cập nhật triển khai GRAB-9 — 2026-12-06

Owner đã duyệt/applied SQL09–14 và cấu hình hai bucket; SQL16
`20261206_16_admin_comment_read.sql` bổ sung policy SELECT `comments` cho
admin active. Không mở SELECT hidden cho user không phải tác giả hoặc anon;
author-read cũ không thay đổi. Spring chỉ bỏ điều kiện public tại surface
`moderation=true` sau kiểm admin thật. Quyền sửa vẫn chỉ thuộc tác giả.

HTTP transport chia sẻ connection pool, không chia sẻ credentials/cookies:
connect tối đa 15s, read 30s, TLS verification mặc định, không redirect hoặc
application-level retry lệnh ghi/Auth. Timeout/session-change/HTTP denial
sau POST không chứng minh reservation chưa commit; UI giữ operation ID và
không dọn staging/mở lệnh mới chỉ vì đọc receipt bị từ chối. Nếu chưa từng có
receipt, chỉ operator sau quiescence mới xác nhận và dọn đúng fixture/path;
không tự mở lại execution claim.

Evidence tầng local/Cloud và giới hạn:
[GRAB-9](evidence/grab9-local-2026-12-03/README.md). Chưa deploy/release.
