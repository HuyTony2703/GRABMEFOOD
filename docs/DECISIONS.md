# Quyết định hiện hành — GrabMeFood

**Kiến trúc (nhóm xác nhận 2026-11-27):** bỏ hướng năm microservices, chuyển
sang một ứng dụng Spring Boot và một project Supabase. Giữ frontend React/Vite;
không tái sử dụng backend/SQL của phương án cũ. Làm lại database nghiệp vụ
từ đầu, kết nối bằng Supabase Data API. Có thể chia module và schema theo miền
nghiệp vụ nhưng chỉ có **một** backend process/deployment.

**Phạm vi dọn:** nhóm yêu cầu xóa vĩnh viễn mã backend/proof cũ kể cả chưa
commit, không sao lưu; giữ frontend. Giữ project Supabase và nền tảng
Auth/Storage; dọn đối tượng ứng dụng cũ theo inventory, không xóa migration
history để giả như các thay đổi Cloud chưa từng diễn ra. Jira phải phản ánh
kiến trúc hiện hành, không sửa lịch sử issue thành bằng chứng sản phẩm mới.

**Giữ nguyên phạm vi nghiệp vụ** và các requirement ID ở [PRD](PRD.md), rule ID
ở [DOMAIN](DOMAIN.md); quyết định về UI ở [DESIGN](../DESIGN.md) và
[APP-FLOWS](APP-FLOWS.md) không tự đổi theo kiến trúc. Đặc biệt giữ quyền dữ
liệu riêng, chặn user bị khóa ở phiên cũ, tiến trình xóa trung thực, recipient
notification và nội dung public/hidden.

**Chưa chốt:** schema, grants/RLS, API/RPC mới, đường thao tác admin, cấu hình
hosting miễn phí, migration/recovery, Auth hook Dashboard và acceptance thực
tế sau khi chuyển đổi. Không tuyên bố GATE-01 của hướng cũ “đã đạt”; phép thử
quyền mới phải được thiết kế theo surface mới. Không tự đóng Jira Done.

**GRAB-5 (owner duyệt 2026-11-27):** dùng bảng trong schema `public` với
grants/RLS từng bảng; marker saved item chỉ giữ `target_kind`, `target_id`,
`saved_at`, không FK tới nội dung và không giữ payload bị ẩn/xóa; thao tác
thường dùng JWT người dùng theo RLS, credential đặc quyền chỉ dùng cho thao tác
admin đã xác minh người gọi. Agent chốt theo uỷ quyền: thông báo sinh đồng bộ
trong cùng transaction, retention 90 ngày, không có bảng lịch sử save/un-save.
Owner xác nhận Auth hook cũ đã tắt trên Dashboard. SQL nguồn ở
`database/migrations/`; ngày 2026-11-27 đã áp migration + seed catalog
public/hidden, owner tạo 3 tài khoản test, và kiểm Auth/RLS A/B thật đạt
**39/39** (A/B, saved marker, comment, notification, admin, locked token cũ).
Dữ liệu test đã dọn; secret file đã xóa. Owner đã duyệt GRAB-5 **Done** và
Jira đã cập nhật; còn nợ replay trên baseline Cloud thứ hai, tranh chấp admin cuối,
sinh thông báo tự động và xóa tài khoản nhiều bước.

**GRAB-6 (owner đã nghiệm thu Done):** public SSR
đọc Data API trực tiếp bằng publishable key, không qua Spring cho public
read. Owner giao agent tự chọn quán tham chiếu và asset, không cần review
từng ảnh. Đã dùng minh họa gốc local với nhãn không phải ảnh thực tế;
Google Maps consumer embed không cấu hình billing/API key riêng. Schema
chỉ bổ sung `image_key` theo migration `20261127141928`; seed và nguồn
ở [asset evidence](evidence/grab6-public-ssr-2026-11-27/ASSETS.md).
Không coi nội dung demo là thực đơn/giá/tình trạng hoạt động đã xác minh.
Owner đã xác nhận nghiệm thu sau lượt chạy lại browser 37 kiểm/0 lỗi và
cho phép chuyển Jira Done. Không suy ra hệ thống riêng/admin đã tích hợp.

## Supabase-first và nghiệm thu GRAB-8 (owner duyệt 2026-12-03)

- Owner duyệt evidence GRAB-8 và giao hoàn tất task; nguồn bằng chứng:
  [Cloud](evidence/grab8-cloud-2026-12-02/README.md) và
  [plan hiện hành](superpowers/plans/2026-11-28-grab8-community-notifications.md).
  Luồng Catalog admin end-to-end thuộc GRAB-9, không xác nhận hồi tố đã chạy.
  Jira GRAB-8 đã chuyển Done ngày 2026-12-03 (comment evidence `10161`).
- Quản trị tài khoản chọn phương án kết hợp: Spring điều phối Supabase Auth
  Admin API để ban/unban/xóa; trạng thái ứng dụng + RLS vẫn chặn JWT cũ.
  Không chọn chỉ ban Auth (không đủ chặn access token cũ) hoặc chỉ khóa DB
  (không chặn đăng nhập Auth). Không thay luật BR-ACC-01..09.
- Hướng tích hợp được duyệt, chưa triển khai: kiểm admin thật và bảo vệ admin
  cuối; chặn trước, theo dõi tiến trình nhiều bước, xử lý dữ liệu/Storage và
  xóa Auth, retry an toàn; không báo complete khi còn bước lỗi.
  Chi tiết contract và bảo mật nằm ở API/SECURITY, không tạo spec song song.
- Ưu tiên Storage signed upload theo luồng staging/validate/public đã có;
  đưa Cron dọn thông báo quá 90 ngày vào thiết kế vận hành. Chưa tạo bucket,
  job hay cấp credential; phải kiểm hạn mức miễn phí và duyệt Cloud riêng.
- MFA, thu hồi phiên độc lập và full-text search vẫn là gợi ý chờ chọn;
  không tự mở rộng sản phẩm hoặc thêm Edge Functions trùng Spring.

## Câu hỏi mở cần quyết định trước khi triển khai phần liên quan

**GRAB-9 — Storage upload (owner chọn A, 2026-12-03):** upload bằng JWT vào
private staging, Storage RLS kiểm active/admin/ownership lúc ghi; Spring
validate rồi công khai. Thay hướng ưu tiên signed upload vì capability đã
cấp có thể còn dùng trong 2 giờ sau khóa. Không đổi yêu cầu staging/public,
không cấp quyền tạo bucket/policy hoặc upload Cloud. Hạn byte/pixel/định dạng
sản phẩm chưa tự trở thành quyết định từ lựa chọn phương thức upload.

**GRAB-9 — công khai lại quán (owner chọn A, 2026-12-03):** giữ trạng thái
riêng của món, không bật toàn bộ món và không bắt bật lại từng món vốn public.
Quy tắc nguồn chuẩn: BR-LIFE-06 trong DOMAIN. Quyết định này không chốt
retention marker hoặc quyền thay đổi Cloud.

**GRAB-9 — retention khi xóa tài khoản (owner duyệt 2026-12-03):**
BR-ACC-06 trong DOMAIN là nguồn chuẩn: xóa notification riêng của user;
notification của người khác giữ theo 90 ngày; biên nhận tối thiểu không có
email/nội dung comment được dọn 30 ngày sau complete. Chưa cấp quyền bật
Cron, xóa user hoặc áp migration; tiến trình chưa hoàn tất vẫn cần thiết
kế retry và xử lý tồn đọng, không giả định tự xóa sau 30 ngày.

**GRAB-9 — quyền lifecycle (owner “duyệt toàn bộ”, 2026-12-03):** duyệt
triển khai/kiểm local việc đóng RPC đổi state cũ cho authenticated, thay bằng
reservation có receipt và completion chỉ server. Không coi đây là quyền áp
Cloud: câu hỏi đã tách rõ cổng Cloud riêng. Nguồn contract ở API, SQL nháp
`20261203_10_account_operations.sql`. Không bật Cron hoặc cấp credential từ
phê duyệt này.

**GRAB-9 — giới hạn ảnh và ownership (owner duyệt 2026-12-03):**
chỉ JPEG/PNG, tối đa 5 MiB (5.242.880 byte) và 20.000.000 pixels/ảnh.
Ảnh đã publish thuộc Catalog, không xóa theo tài khoản người upload;
xóa tài khoản chỉ dọn staging riêng. Không đồng nghĩa duyệt tạo bucket,
áp migration, upload/test Cloud hoặc nghiệm thu GRAB-9.

**GRAB-9 — gói lifecycle tiếp theo (owner duyệt 2026-12-04):** registry ảnh/
receipt publish, receipt/freeze xóa Catalog và recovery server-only như gói
thiết kế cuối mục Storage ở API.md được triển khai/kiểm local. Client không
complete/cleanup; không auto-expire claim Auth bất định. Không cấp quyền áp
migration, tạo bucket/config/credential hoặc test dữ liệu trên Cloud.

**Quy trình/skills (owner duyệt 2026-11-28):** áp dụng
[phân vai trong AGENTS](../AGENTS.md#skill-workflow) vào Jira GRAB-6..10 và
plan hiện có. Superpowers điều phối thực hiện; UI UX Pro Max tra cứu UX khi
cần; Impeccable phục vụ triển khai/review UI. Spec Kit có artifact lịch sử
nhưng CLI bị Application Control chặn, chưa khôi phục làm nguồn hiện hành.
Không đổi requirement/rule/dependency/acceptance/status, không xác nhận hồi
tố công cụ đã chạy và không tạo bộ spec/task thứ hai.

**GRAB-9 — cổng Cloud bổ sung (owner duyệt trong phiên 2026-12-04..06):**
duyệt áp SQL09–14, tạo bucket/policy; sau đó cấp User environment cho Spring
test. Đích Auth ban/unban là test b, không xóa b. Owner duyệt riêng tạo một
Auth fixture synthetic mới và hard-delete chính fixture đó để kiểm cleanup;
đã kiểm thật và dọn fixture. Không cấp quyền deploy/commit/push hoặc bật job.

**GRAB-9 — moderation hidden (owner duyệt 2026-12-06):** bổ sung SELECT
comments cho admin active và surface Spring/UI moderation target đang ẩn;
không mở quyền cho ordinary/anon hoặc cho admin sửa lời người khác.
SQL16 đã apply và kiểm Cloud/browser. Contract nguồn ở API/SECURITY.
Không tự coi đây là nghiệm thu GRAB-9; evidence ở plan/README GRAB-9.

**GRAB-9 — owner nghiệm thu 2026-12-06:** đã duyệt evidence và chuyển Jira
Done sau Cloud browser45, lifecycle43, ban/unban9; local Maven198 (1skip),
Vitest167+8proxy, replay12 và hai race local. Owner chấp nhận giới hạn race
PostgreSQL local (chưa Cloud concurrent), network có thể503, ops recovery
không auto-replay/reclaim Auth, chưa Cron/deploy. Jira transition41 đã trả
Done, comment evidence10194. Không cấp quyền commit/push/merge/release.
Nguồn chi tiết: [evidence GRAB-9](evidence/grab9-local-2026-12-03/README.md).

**GRAB-10 — owner nghiệm thu có giới hạn 2026-12-07:** owner chọn “Duyệt Done
có giới hạn” sau review kết quả và nội dung Jira dự kiến. Comment10195 đã tạo,
transition41 trả Done. Maven package198/0fail/0error/0skip, frontend170+proxy8,
regression9; public browser632, private browser125, cross-module45, locked17;
replay12 và hai race PostgreSQL local. Hậu kiểm Cloud sạch, giữ3 Auth user gốc,
1 active admin,0 locked/operation dang dở. Google consent và thư verification/
reset chưa E2E; zoom chỉ proxy, contrast heuristic/chưa Narrator/full WCAG,
race/recovery mới local, chưa load/quota usage/Cloud concurrent. Owner chấp nhận
giới hạn nhưng không cấp quyền commit/push/merge/deploy/release/billing/Cron.
Không thay requirement/dependency và không gọi phần chưa kiểm là đạt.
Nguồn: [evidence GRAB-10](evidence/grab10-integration-2026-12-07/README.md),
[ma trận nghiệm thu](evidence/grab10-integration-2026-12-07/acceptance-matrix.md).

Đã bổ sung liên kết quy ước vào 9 plan hiện có và checklist GRAB-6 trong
API; đã đọc lại Jira GRAB-6..10 sau cập nhật: mỗi issue có một mục workflow,
nội dung phạm vi/dependency/acceptance cũ giữ nguyên (không tính chuẩn hóa
khoảng trắng của Jira), khi đồng bộ status vẫn To Do; GRAB-6 chuyển Done sau
khi owner nghiệm thu riêng. Không cài/khôi phục Spec Kit.

- **Nội dung/UX:** quy tắc gán khu vực và xử lý chồng lấn; copy VI/EN,
  fallback bản đồ và thông báo khi đích đã xóa. Nguồn chi tiết: [PRD](PRD.md),
  [APP-FLOWS](APP-FLOWS.md), [DESIGN](../DESIGN.md).
- **Dữ liệu cá nhân:** trường marker tối thiểu, retention, xử lý công khai lại
  và mục từng bị ẩn riêng; xác suất random và trường hợp ẩn/xóa đồng thời.
  Nguồn: [DOMAIN](DOMAIN.md), BR-LIFE-05..06 và BR-RND-05.
- **Thông báo:** cách chứng minh user đã lưu tại cả thời điểm sự kiện và gửi,
  trường hợp bỏ lưu/lưu lại, delivery/retry và retention.
  Nguồn: [DOMAIN](DOMAIN.md), BR-NOT-11.
- **Quyền/kiến trúc mới:** schema, grants/RLS, hợp đồng Data API/RPC và Spring,
  quyền admin, Auth hook, migration/replay, hosting miễn phí; chưa có proof
  thực tế cho luồng mới. Nguồn: [DATABASE](DATABASE.md), [API](API.md),
  [SECURITY](SECURITY.md), [OPERATIONS](OPERATIONS.md).

Đây là danh mục truy vết, không phải phê duyệt giải pháp hoặc acceptance đã đạt.

## Quyết định nghiệp vụ và trình bày vẫn còn hiệu lực

Chỉ giữ các mã quyết định có nội dung còn áp dụng và được nêu trực tiếp ở đây.
Không phục hồi DEC-001..023 hoặc suy diễn nội dung từ các mã không còn nguồn;
tham chiếu cũ không còn phù hợp phải bỏ. PRD và DOMAIN là nguồn chuẩn cho
yêu cầu và business rules; bảng dưới đây không tạo thêm yêu cầu mới.
Hướng vận chuyển kỹ thuật trong bản lịch sử **không** còn hiệu lực.

| ID | Phần tiếp tục áp dụng |
| --- | --- |
| DEC-035 | Không tự thông báo cho chính mình khi reply; chống trùng do nhiều bộ; broadcast chỉ user active. |
| DEC-037 | Chặn hiển thị/sử dụng trước; khi xóa cần trạng thái đang xử lý và xác nhận đủ bước trước khi báo xong. |
| DEC-045 | Mỗi lần lưu chọn một bộ phù hợp loại; cùng mục có thể lưu vào nhiều bộ qua thao tác riêng. |
| DEC-046 | Random theo tất cả mục đã lưu hoặc mục tự chọn; không có mode theo một bộ. |
| DEC-047 | Thao tác admin nguy hiểm cần xác nhận, nêu tác động và thể hiện pending/partial/complete trung thực. |
| DEC-048 | Sau đăng nhập quay về trang trước, user tự xác nhận lại thao tác, không tự gửi. |
| DEC-049 | Atlas wireframe low-fi được chọn làm đầu vào bước thiết kế tiếp theo. |
| DEC-050 | Mobile được biểu diễn bằng responsive reflow. |
| DEC-051 | Giữ Bình luận & thông báo thành section riêng trong tài liệu. |
| DEC-052 | Dialog lưu mẫu chọn một bộ phù hợp loại. |
| DEC-054 | Dùng danh sách thông báo thay vì panel trong bước thiết kế. |
| DEC-055 | Các hướng trình bày wireframe được duyệt, không tự duyệt copy cuối. |
| DEC-057 | Giữ atlas làm điểm xuất phát, copy VI/EN chưa chốt. |
| DEC-059 | Discovery low-fi giữ nút tìm, nhãn kết quả, bố trí card. |
| DEC-060 | Có xác nhận phạm vi người nhận trước broadcast admin. |
| DEC-061 | Checklist acceptance còn thiếu là truy vết, không phải kết quả test. |
| DEC-062 | Layout/copy chưa chốt và OQ/TBD vẫn mở. |
| DEC-063 | GRAB-2 nghiệm thu artifact thiết kế; test sản phẩm thuộc milestone sau. |
| DEC-064 | Discovery ba cột desktop, một cột mobile; editorial sau kết quả. |
| DEC-065 | Thẻ kết quả có affordance lưu. |
| DEC-066 | Empty/error riêng, error có retry; copy cuối chưa chốt. |
| DEC-067 | Random theo thứ tự chọn loại, tập mục, bắt đầu, kết quả. |
| DEC-068 | Notification row có preview, read state và timestamp placeholder. |
| DEC-069 | Bộ sưu tập có hai tab Quán/Món trong low-fi. |
| DEC-070 | Nút sửa/xóa của tác giả; reply thụt một cấp. |
| DEC-071 | Admin content: danh sách rồi editor minh họa. |
| DEC-072 | Chi tiết quán: tên/địa chỉ, gallery/map, giới thiệu, món, bình luận. |
| DEC-073 | Chi tiết món: quán cha, tên/lưu, ảnh, mô tả/giá, bình luận. |
| DEC-074 | Bài viết/tuyển chọn có danh sách chung và trang chi tiết theo loại. |
| DEC-075 | Entry Auth gồm email, đăng ký, Google và recovery link. |
| DEC-076 | Admin account action có danh sách và dialog pending/partial/retry. |
| DEC-077 | Xóa bình luận/broadcast cần dialog xác nhận tác động/phạm vi. |
| DEC-078 | Affordance quản lý tại từng bộ sưu tập; thao tác cụ thể chưa chốt. |
| DEC-079 | Khi map embed lỗi dùng placeholder và link Google Maps hợp lệ. |
| DEC-080 | Copy state/CTA VI/EN chưa chốt, không chỉ dùng màu để phân biệt. |
| DEC-081 | Editorial sáng, neutral và xanh được chọn để render review. |
| DEC-082 | Render editorial sáng được duyệt làm visual baseline GRAB-2. |
