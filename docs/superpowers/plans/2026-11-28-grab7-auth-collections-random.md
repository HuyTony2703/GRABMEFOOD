# GRAB-7 Auth, Collections and Random Implementation Plan

> Thực hiện inline theo executing-plans; owner đã yêu cầu tự xử lý và tiến hành.

**Goal:** REQ-AUTH-01..02, REQ-SAV-01..02, REQ-RND-01..03 hoạt động thật.
**Architecture:** Supabase Auth; private CSR; Spring monolith gọi Data API bằng JWT user.
**Tech Stack:** React/TypeScript/Vite, Java 21/Spring Boot, Supabase.
**Spec:** [API GRAB-7](../../API.md#grab-7--thiết-kế-triển-khai-theo-uỷ-quyền-owner).

## Global Constraints

- [Phân vai skills](../../../AGENTS.md#skill-workflow); không Spec Kit CLI khi bị chặn.
- Giữ thay đổi chưa commit; không commit/push hoặc mở rộng ngoài GRAB-7.
- Owner đã duyệt SDK và sau đó giao tự xử lý GRAB-7; không coi thiếu
  credential/quyền Google Console là đã cấu hình Cloud thành công.
- Không ghi token/email/dữ liệu cá nhân vào evidence.
- Tests mock/local không thay Auth/RLS A/B thật.

## Review Focus

- Callback ngoài origin hoặc lỗi/expired không được tạo phiên giả.
- Locked user với token cũ không đọc/ghi riêng hoặc random được.
- Nhiều bộ chứa cùng mục không tăng trọng số.
- Nội dung ẩn/xóa không lộ payload qua marker hoặc random.
- Logout/account switch không giữ payload của user trước.

### Task 1: Random candidate selection

Files: `backend/src/main/java/vn/grabmefood/collection/RandomCandidates.java`
và `backend/src/test/java/vn/grabmefood/collection/RandomCandidatesTest.java`.
Interface: `eligible(kind, saved, available, selected)` trả ID duy nhất.
- [x] RED: test khác loại, trùng nhiều bộ, chưa lưu, hidden/deleted, tập rỗng.
- [x] GREEN: hàm thuần lấy giao của saved/available/selected theo loại.
- [x] Chạy `.\mvnw.cmd test`, chỉ đánh dấu hoàn tất khi đọc output.

### Task 2: Spring caller and Data API boundary

Files: `backend/src/main/java/vn/grabmefood/collection/` và test tương ứng.
- [x] RED → GREEN: Auth user được xác minh, JWT không hợp lệ/upstream lỗi fail closed.
- [x] Data API giữ JWT user, timeout, phân trang, projection rõ, không log secret.
- [x] Kiểm active/locked Cloud thực (A/B đã kiểm qua Spring và trực tiếp RLS).
- [x] Maven test; live test vắng cấu hình ghi SKIP chứ không PASS.

### Task 3: Collection operations and random endpoint

- [x] RED → GREEN: service CRUD bộ/tên 1..80, save/bỏ lưu đúng loại/bộ và HTTP routes.
- [x] Random dùng SecureRandom trên ID duy nhất; kiểm lại membership/availability.
- [ ] Bổ sung phủ test toàn bộ route/unsave, lỗi Data API và tranh chấp availability.
- [x] Kiểm Cloud locked/ownership; local không thay evidence RLS thật.

### Task 4: Auth and private UI

- [ ] Nạp Impeccable/UI UX Pro Max, bám DESIGN và component hiện hành.
- [ ] RED → GREEN: email/Google/callback/recovery/logout, return path an toàn.
- [ ] RED → GREEN: collection/save dialog/random và loading/error/empty VI/EN.
- [ ] Reset dữ liệu khi logout/chuyển tài khoản; public SSR không chứa phiên riêng.

### Task 5: Acceptance evidence

- [ ] Frontend test/build, Maven test, HTTP/frontend → Spring → Data API.
- [ ] Xin quyền/config riêng cho Google/SMTP hoặc fixture Cloud nếu cần.
- [ ] Auth email/Google/recovery thật; A/B, locked, hidden/deleted, browser hai cỡ.
- [ ] Review cuối, evidence/giới hạn; dừng owner nghiệm thu trước Jira Done.

## Progress

- Đã đọc schema collections/saved_items và policy owner/active của GRAB-5.
- Đã kiểm tài liệu Supabase identity linking; chưa đổi cấu hình Cloud.
- Task 1: 6 test đạt; Task 2 caller boundary: 6 test HTTP local đạt.
  RED là compile failure do class chưa tồn tại, sau triển khai suite GREEN.
- `.\mvnw.cmd test`: 14 tổng, 13 đạt, 1 live Data API smoke SKIP vì thiếu
  môi trường process; 0 failure/error. Có warning Mockito dynamic agent,
  không thay cấu hình để che warning.
- Tiếp tục 2026-11-28: đã có `UserDataApi`, `CollectionService`,
  `CollectionController`; 8 route `/api/collections...` và `/api/random`.
  Service/route test dùng HTTP upstream local; không ghi Cloud.
- Lượt Maven mới: 31 tổng, 30 đạt, 1 live smoke SKIP; 0 failure/error.
  Auth/collection/random được kiểm local, chưa có frontend Auth hay kiểm Cloud GRAB-7.
- Ruling: dùng SDK Supabase chính thức cho frontend Auth thay vì tự viết
  refresh/PKCE — giảm rủi ro phiên/callback; cần owner duyệt cài package.
  Đã tra registry: `@supabase/supabase-js` 2.119.2, MIT, Node >=22.
  Chưa cài; không đổi package.json/lockfile.
- Owner đã duyệt cài SDK; đã chạy
  `npm install --save-exact @supabase/supabase-js@2.119.2` trong `frontend/`:
  npm báo up to date, audit 100 package, 0 vulnerabilities. Đã đọc package.json
  xác nhận version pin 2.119.2; không suy ra kiểm bảo mật toàn hệ thống từ npm audit.
- Đã thêm `account/authClient.ts` và 9 ca test RED→GREEN cho return path,
  password grant lỗi và callback lỗi/expired (request Auth giả lập bằng fetch,
  dùng SDK thật). Client PKCE nhận browser Storage từ caller, không singleton SSR.
  Helper chưa được nối vào UI; không coi là Auth hoạt động end-to-end.
- Frontend lượt mới: `npm test` 68/68 đạt; `npm run build` client/SSR đạt.
- Ruling: giữ workspace hiện tại và checklist này làm ledger theo quyền dự án;
  không tạo worktree tách mất phần GRAB-6 chưa commit, không commit tự động.
- Đã nối AccountProvider/AccountPages/SaveButton, navigation, private SSR shell
  và proxy cùng origin đến Spring; không còn dùng CollectionDemoDialog trên UI
  sản phẩm (giữ file cũ, không tự xóa).
- Đã chạy UI UX Pro Max Python tra accessible authentication; Impeccable đọc
  DESIGN/craft-floor và kiểm ảnh rendered, không chạy binary/detector.
- Review độc lập: 3 Important (UTF-8 chunk proxy, stale random config,
  recovery logout lỗi). Đã thêm regression và sửa; suite cuối frontend
  81 Vitest + 3 proxy test đạt, build đạt.
- Maven với URL/key publishable lấy từ đúng project qua MCP: 31/31, 0 skip.
  Data API smoke thật đạt; không coi các ca HTTP upstream giả lập là RLS Cloud.
- Browser tích hợp local: 20 kiểm/0 lỗi với Chrome/frontend/Spring thật,
  Auth/Data API fixture in-memory; public regression Cloud GRAB-6 37/0.
- Blocker Done: Google provider đọc thật đang false; thiếu OAuth credentials/
  quyền Console và inbox test, chưa kiểm Auth/RLS A/B thật qua luồng mới.
  Chi tiết evidence và bước owner tối thiểu:
  [GRAB-7 evidence](../../evidence/grab7-integration-2026-11-28/README.md).
- Sau owner cấu hình: settings đọc thật Google=true, email=true,
  auto-confirm=false; OAuth PKCE request tới trang Google. Chưa phải consent/
  callback thành công; chưa đọc được danh sách redirect bằng connector hiện có.
- Đã chạy frontend4173 và Spring8080 với URL/publishable key process; config200,
  anonymous private401, account200/no-store. Hai Chrome profile test A/B đã mở;
  chờ owner thao tác Google trực tiếp, không nhận secret trong chat.
- Đã viết `database/checks/grab7-live.mjs`, `node --check` đạt; chờ phiên thật
  trước khi chạy các fixture collections/RLS A/B. Không coi cú pháp đạt là live pass.
- Lượt live tiếp theo đọc được hai session nhưng cùng Auth user: dừng ở
  `distinct-test-users`, chưa tạo fixture Cloud. Không ghi user ID/email vào evidence.
- Owner báo Google tự chọn lại account cũ. Đã thêm `prompt=select_account`
  vào yêu cầu OAuth, regression test thấy thiếu prompt RED rồi GREEN.
  Lượt mới: 82 Vitest + 3 proxy test đạt, client/SSR build đạt. Chờ owner
  chọn account Google B khác A trong cửa sổ kiểm, không cần xóa cookie Google.
- Lượt tiếp theo: cả hai browser có token chưa hết hạn nhưng Auth thật trả
  403 `session_not_found` cho A. Root cause: logout scope global trước đó
  thu hồi các phiên cùng account; không phải bắt owner chọn lại account sai.
  Đã đổi logout thường sang scope local (chỉ phiên hiện tại), kiểm SDK thật
  qua fetch fixture scope=local và session bị gỡ, RED→GREEN.
  Suite frontend 83 Vitest + 3 proxy đạt, build đạt. Chưa tạo fixture Cloud;
  chờ đăng nhập lại A vì phiên đã bị thu hồi không thể phục hồi bằng sửa UI.
- Owner nhận được email nhưng callback hiển thị lỗi tải account. Đã tái hiện
  lỗi callback code không hợp lệ/thiếu verifier làm reject toàn bộ initialize.
  Sửa để giữ client/login form và hiển thị callback error riêng, vẫn không tạo
  session giả, bỏ code khỏi URL. Provider integration test RED→GREEN;
  84 Vitest + 3 proxy đạt, client/SSR build đạt.
  Chưa suy ra trạng thái confirmed của email owner từ screenshot hoặc mock test.
- Owner xác nhận email/password login thành công; recovery email đã nhận.
  Đọc browser B tại `/tai-khoan/khoi-phuc`: không session/verifier nhưng vẫn
  có new-password form. Đã sửa gate: chỉ hiện form đổi password khi signed-in,
  nếu không hiện hướng dẫn xin link mới cùng tab. Test RED→GREEN; frontend
  85 Vitest + 3 proxy đạt, build đạt. Chưa coi recovery thành công.
- Root cause recovery lần nữa (Cloud log): verify 303 nhưng không có
  `POST /token`; verifier PKCE nằm trong sessionStorage của tab gửi, link Gmail
  mở tab mới nên SDK bỏ cuộc trước khi gọi mạng. Đã: (1) verifier PKCE chia sẻ
  qua localStorage trong cùng trình duyệt, session vẫn sessionStorage; (2) chỉ
  mở form đổi mật khẩu khi có phiên recovery thật; (3) thông báo riêng cho
  429 `over_email_send_rate_limit`; (4) xóa `sb_flow_id` khỏi URL sau exchange.
  Test mới RED→GREEN: storage adapter, trang chặn form, provider trao đổi code
  bằng verifier chỉ có ở localStorage. 90 Vitest + 3 proxy đạt, build đạt.
  Chưa kiểm lại bằng email thật vì 2 email/giờ đã dùng hết; chờ cửa sổ reset.
  Giới hạn: khác trình duyệt/thiết bị vẫn cần template `token_hash` (owner quyết).
- Lần owner thử lại 18:26 (giờ VN): recover 200, verify 303, vẫn không có
  `POST /token`; tab Chrome kiểm thử có localStorage rỗng và không có session.
  Kết luận: link được mở ở trình duyệt không có verifier (khác hồ sơ trình
  duyệt đã gửi yêu cầu), nên PKCE không thể hoàn tất; sau đó bấm gửi lại bị 429.
  Đã bổ sung luồng `token_hash` + `verifyOtp({type:'recovery'})` để không cần
  verifier và hoạt động ở mọi trình duyệt/thiết bị; test provider mới đạt,
  91 Vitest + 3 proxy, build đạt. Cần owner duyệt và đổi mẫu email Reset
  Password sang `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`
  trước khi thử lại; chưa đổi cấu hình Cloud nào.
- Recovery hoàn tất thật (2026-11-28): owner duyệt và tự đổi mẫu email Reset
  Password sang `{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`.
  App đổi `token_hash` thành phiên qua `verifyOtp({type:"recovery"})`, không cần
  verifier PKCE nên link mở ở trình duyệt/thiết bị nào cũng được; form đặt mật
  khẩu chỉ hiện khi có phiên recovery thật. Owner đã đặt lại mật khẩu và đăng
  nhập lại thành công. Cloud `auth_logs`: recovery 200, `user_modified` 200,
  login mật khẩu mới 200; lượt đầu 422 `same_password` do mật khẩu mới trùng cũ,
  không phải lỗi link. 91 Vitest + 3 proxy, build đạt. Không ghi token/email/
  mật khẩu vào evidence. Đây là thay đổi cấu hình Cloud duy nhất trong luồng,
  do owner thực hiện sau khi duyệt.
- Lượt Cloud sau A đăng nhập lại: `grab7-live.mjs` đạt 13 kiểm, 0 skip,
  0 cleanupFailures; hai user khác nhau, Auth Google identity xác minh thật.
  Save nhiều bộ, duplicate/wrongkind, random selected/empty/unsaved,
  rename/unsave, private A/B denial và direct RLS đều đạt.
  Fixtures collection của lượt chạy đã dọn; không lưu token/email/user ID.
- Owner cho phép kiểm khóa Cloud; hai Chrome profile đăng nhập admin và user
  test riêng. `node database/checks/grab7-locked-live.mjs` đạt 11/11: token cũ
  bị Spring 401 khi list/create collections và random; Data API không trả
  collection; admin RPC mở khóa trong finally, Spring trả 200 sau mở khóa.
  Không ghi secret/ID/email. Còn trace đầy đủ Google consent/callback nếu
  cần; không chuyển Jira Done khi chưa có owner xác nhận nghiệm thu.
- Owner xác nhận đã đăng nhập Google thành công ở lượt trước và yêu cầu xử lý
  phần còn thiếu để chuyển Done; không bắt lặp lại consent. Lượt cũ đã kiểm
  Google identity từ Auth `/user`; Cloud edge log ngày 2026-11-28 có callback
  OAuth HTTP 302/303 và token HTTP 200 ở mức tổng hợp, không tương quan riêng
  với lượt owner. Ruling: dùng owner confirmation + Auth identity làm bằng
  chứng acceptance Google, giữ caveat không có capture màn hình consent.
  `grab7-live.mjs` kiểm lại bằng admin/user test: 13/13, 0 skip, 0 lỗi dọn;
  lượt mới không là Google proof.
- Owner xác nhận nội dung Jira GRAB-7 (dependency giữ GRAB-5/6 và UI GRAB-2,
  acceptance/evidence/giới hạn capture Google) rồi yêu cầu cập nhật Done.
  Đã thêm comment nghiệm thu và transition Jira GRAB-7 → Done; không commit,
  push hoặc deploy.
