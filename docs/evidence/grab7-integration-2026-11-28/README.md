# GRAB-7 — owner nghiệm thu, Jira Done (2026-11-28)

## Quyền và phạm vi

Owner đã duyệt SDK và giao tự xử lý GRAB-7 tới mốc hoàn tất. Không mở rộng
GRAB-8, deploy, phát sinh phí hoặc commit/push. Chưa thay Auth/SMTP/SQL Cloud.
Không đồng nhất uỷ quyền thực hiện với bằng chứng nghiệm thu đã đạt.

## Kết quả đã chạy 2026-11-28

| Tầng | Lệnh/công cụ | Kết quả và giới hạn |
| --- | --- | --- |
| Frontend | `npm test` tại frontend | 91 Vitest + 3 Node proxy test đạt |
| Build frontend | `npm run build` | TypeScript, client và SSR đạt |
| Backend | `.\mvnw.cmd test` tại backend với URL/publishable key trong process | 31/31 đạt, 0 skip; DataApiSmokeTest gọi Data API thật |
| Backend package | `.\mvnw.cmd package` | JAR Spring Boot build đạt; tại lượt package live smoke skip vì process đó chưa có cấu hình |
| Browser tích hợp local | `node ../database/checks/grab7-browser-local.mjs` tại frontend | 20 kiểm/0 lỗi; Chrome → frontend proxy → Spring JAR thật → Auth/Data API fixture in-memory |
| Public regression Cloud | `node ../database/checks/grab6-browser.mjs` với URL/key process | 37 kiểm/0 lỗi; public SSR/Data API Cloud thật, không chứng minh private Auth/RLS |
| Cấu hình Auth Cloud | GET `/auth/v1/settings` trên project đã xác minh qua MCP | HTTP 200; email enabled, signup enabled, email auto-confirm false, **Google false** |
| Tĩnh | `git diff --check` | Không lỗi whitespace; có cảnh báo LF/CRLF |

`local-browser-results.json` ghi các bước login SDK với fixture, quay lại
collections, tạo bộ, chọn một bộ để lưu, random mục đã lưu, ẩn target loại
khỏi random, marker không payload, rename, bỏ lưu, xác nhận/xóa bộ và khóa
phiên đang mở. Có 28 GET và 5 write request từ Spring tới fixture.
Không có request ghi Cloud hoặc account thật trong script local.

Đã xem ảnh login desktop/mobile, collections mobile và random desktop.
Ảnh tại 1280×900 và 390×900; script kiểm không tràn ngang. Không tuyên bố audit
WCAG đầy đủ hoặc kiểm screen reader chỉ từ ảnh.

## Review và sửa

Review độc lập phát hiện 3 Important:

1. Proxy decode UTF-8 từng chunk làm hỏng tên tiếng Việt: test tái hiện
   `Phở` → ký tự thay thế; gom Buffer, decode fatal một lần; test đạt.
2. Random response cũ có thể không khớp cấu hình mới: test tái hiện control
   vẫn enabled khi request pending; vô hiệu hóa loại/tập/checkbox lúc pending;
   test đạt.
3. Recovery bỏ qua lỗi revoke session: dùng luồng logout chung, xóa session
   local khi revoke remote lỗi và không báo hoàn tất sai; test đạt.

Rà bổ sung: callback code/token không còn serialize vào SSR bootstrap;
private HTML no-store/no-referrer; cancelled callback có thông báo và retry.
Test RED→GREEN cho bootstrap và cancelled callback; HTTP/browser kiểm header thật.

## Khôi phục mật khẩu thật đã hoàn tất (2026-11-28)

Owner đã duyệt và tự đổi mẫu email **Reset Password** trên Supabase sang liên kết
`{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery`. Sau đó owner gửi
yêu cầu và đặt lại mật khẩu thành công. Cloud `auth_logs` ghi nhận: gửi recovery
200, `user_modified` 200 (đổi mật khẩu), rồi đăng nhập bằng mật khẩu mới 200.
Lượt đầu trả `same_password` 422 vì mật khẩu mới trùng mật khẩu cũ — không phải
lỗi liên kết. App xử lý `token_hash` bằng `verifyOtp({type:"recovery"})`, không
cần PKCE verifier, nên link hoạt động trên mọi trình duyệt/thiết bị. Không có
token, email hay mật khẩu nào được ghi vào evidence.

Email xác thực đăng ký và đăng nhập email/mật khẩu đã do owner xác nhận thành
công trước đó. Google: phiên Google thật đã được xác minh qua Auth `/user` và
hai user A/B khác nhau đã dùng trong 13 kiểm Cloud.

## Lịch sử blocker (đã xử lý)

**Recovery lỗi sau khi xác nhận mật khẩu — root cause đã xác định (2026-11-28):**
Cloud log cho thấy link được Supabase `verify` chấp nhận (303) hai lần cho cùng
một token, nhưng **không có request `POST /auth/v1/token?grant_type=pkce` nào**
từ browser. Nguyên nhân: PKCE verifier của luồng quên mật khẩu chỉ nằm trong
`sessionStorage` của tab gửi yêu cầu; link email (Gmail mở tab mới) không có
verifier nên SDK dừng trước khi gọi mạng. Giao diện cũ vẫn hiện form đổi mật
khẩu nên thao tác chắc chắn thất bại. Đã sửa: verifier PKCE dùng `localStorage`
dùng chung tab trong cùng trình duyệt, session vẫn ở `sessionStorage`; chỉ hiện
form đổi mật khẩu khi phiên khôi phục thật (`recovery`), và báo riêng lỗi
`over_email_send_rate_limit`. 91 Vitest + 3 proxy đạt, build đạt.
Giới hạn còn lại: link mở ở trình duyệt/thiết bị khác vẫn không thể dùng PKCE;
muốn hỗ trợ cần đổi template email sang `token_hash` (owner đã duyệt và đổi).
Các lần gửi dồn dập bị 429 do giới hạn tần suất ngắn giữa hai email, không phải
giới hạn một giờ.

**Lượt thử 18:26 (giờ VN) và hướng xử lý cross-browser:** Supabase nhận
`/recover` 200 và `/verify` 303, nhưng vẫn không có `POST /token`; tab Chrome
kiểm thử có localStorage rỗng. Nghĩa là link được mở ở trình duyệt/hồ sơ khác
với nơi gửi yêu cầu, nên verifier PKCE không tồn tại ở đó — đúng giới hạn của
PKCE, không phải lỗi nhập mật khẩu. App đã hỗ trợ thêm luồng `token_hash`:
`/tai-khoan/khoi-phuc?token_hash=...&type=recovery` gọi
`verifyOtp({type:'recovery'})`, không cần verifier, hoạt động trên mọi trình
duyệt/thiết bị; đã có test provider (91 Vitest + 3 proxy đạt, build đạt).
Owner đã duyệt, đổi mẫu email Reset Password và đặt lại mật khẩu thành công
(xem mục đầu); phương án không đổi Cloud là gửi và mở link trong cùng hồ sơ
trình duyệt không còn cần thiết.

**Lượt Cloud trước (sau khi owner đăng nhập lại A):** `grab7-live.mjs` đạt
**13 kiểm, 0 skip, 0 lỗi dọn fixture**. Khi đó đã xác minh hai Auth user khác
nhau, A có Google identity; frontend proxy → Spring →
Data API thật tạo/đổi tên/xóa bộ, save nhiều bộ/duplicate/wrong kind, bỏ lưu
đúng bộ, random selected/empty/unsaved, A/B denial và direct RLS denial.
Chỉ các collection fixture của lượt chạy được tạo rồi dọn; không ghi token,
email hoặc user ID vào báo cáo. Recovery đã được nghiệm thu riêng ở mục đầu.

**Lượt kiểm lại 2026-11-28:** chạy `node ../database/checks/grab7-live.mjs`
tại `frontend/` bằng hai phiên khác nhau (admin + user test): 13/13, 0 skip,
0 lỗi dọn fixture; file `live-results.json` phản ánh lượt mới nhất. Phiên A
của lượt này là admin, **không** được dùng làm bằng chứng đăng nhập Google.
Lượt trước đã xác minh Google identity từ Auth `/user`; owner xác nhận trực
tiếp đã đăng nhập Google thành công. Log Supabase trong ngày ghi nhận tổng
17 callback OAuth thành công (13 HTTP 302, 4 HTTP 303) và 25 lần cấp token
HTTP 200; số tổng hợp này không liên kết duy nhất với lượt của owner và
**không thay cho bản ghi màn hình consent**. Acceptance dùng xác nhận của
owner cùng phiên Google identity thật, không tuyên bố có capture consent.

**Locked user trên Cloud (owner duyệt chạy lại):** chạy
`node database/checks/grab7-locked-live.mjs` với hai Chrome profile test đã
đăng nhập trực tiếp; **11/11 kiểm đạt**, gồm admin thực có quyền, user test
khác admin và không có quyền admin, token cũ bị Spring từ chối list/create
collection và random, Data API trực tiếp không trả collection riêng. RPC admin
đã mở khóa trong `finally`; xác minh target lại đọc collections qua Spring
HTTP 200. Không ghi token/email/user ID vào output. Phép thử Data API trực
tiếp trên tập hiện có không chứng minh trường hợp dữ liệu riêng có sẵn khi khóa;
Spring 401 mới là bằng chứng chặn request riêng trong luồng GRAB-7.

Đã sửa OAuth `prompt=select_account` để đổi account thuận tiện. Đã sửa logout
thường từ global sang local sau khi Auth trả `session_not_found` ở A do logout
B cùng account trước đó thu hồi các phiên. Suite frontend sau sửa:
83 Vitest + 3 proxy test đạt, client/SSR build đạt.
Google identity/session đã kiểm thật; chưa có capture trace đầy đủ consent/
callback. Các ghi chú thiếu session và Google tắt phía dưới là mốc trước.

**Cập nhật sau khi owner cấu hình Google:** đã đọc lại đúng project:
`/auth/v1/settings` HTTP 200, Google **true**, email true và
`mailer_autoconfirm=false`. Request OAuth PKCE với challenge hợp lệ tới được
trang đăng nhập Google; chưa chứng minh consent/callback hoặc allowlist của
từng redirect. Owner báo đã cấu hình redirect; cần callback thực để xác minh.
Mục Google tắt bên dưới là trạng thái **trước cập nhật**, không còn blocker
cấu hình bật/tắt hiện tại.

- Tại mốc trước Google provider **tắt**. Connector hiện có không cung cấp thao tác
  cấu hình Auth/provider; chưa có Google OAuth Client ID/Secret qua kênh được
  phép và agent không có quyền truy cập Google Console/inbox của owner.
- Email đăng ký → xác thực → đăng nhập email/mật khẩu: owner đã xác nhận thành
  công (callback lỗi hiển thị trước đó đã sửa; không cần đăng ký lại).
  Google: provider bật, phiên Google thật đã xác minh qua Auth `/user`; chưa có
  capture trace đầy đủ màn hình consent/callback.
- Recovery email/link thật: owner đã đặt lại mật khẩu thành công bằng luồng
  `token_hash`; log Cloud có `user_modified` và login mật khẩu mới (xem mục đầu).
- A/B: 13 kiểm Cloud qua frontend → Spring → Data API, gồm chặn truy cập chéo và
  RLS trực tiếp; hai Auth user khác nhau.
- Locked Cloud: chưa chạy lại trong lượt này; xem ghi chú evidence GRAB-5.
- Chưa nghiệm thu GRAB-7 hoặc chuyển Jira Done; chờ owner xác nhận.

Đã khởi động lại frontend local cổng 4173 vì process cũ trả
`/api/client-config` 503; đúng app hiện trả config 200 và trỏ đúng project.
Spring cổng 8080 đã chạy; GET private qua proxy khi chưa đăng nhập trả 401;
account HTML 200 với `Cache-Control: no-store`.

Đã mở hai Chrome profile kiểm thử riêng (không hồ sơ cá nhân):
A cổng debug 9372 với UI VI, B 9373 với UI EN. Cần owner đăng nhập hai tài
khoản test khác nhau trực tiếp trong browser, không gửi credential/token
trong chat. Script `database/checks/grab7-live.mjs` đã kiểm cú pháp, **chưa
chạy live** khi chưa có phiên được xác nhận. Script chỉ tạo/dọn collection
fixture của chính lượt chạy; không lưu token, email hoặc user ID vào evidence.

## Cấu hình cần owner thực hiện trực tiếp (không gửi secret trong chat)

Nguồn Cloud chính thức đã đọc:
https://supabase.com/docs/guides/auth/social-login/auth-google .
Không áp dụng cấu hình Docker/self-hosting cho project Cloud này.

1. Trong Google Auth Platform tạo/chọn OAuth Client loại **Web application**.
   Origin local dùng nhất quán `http://127.0.0.1:4173`.
   Authorized redirect URI:
   `https://bdhavbwmxbttymerizvx.supabase.co/auth/v1/callback`.
   Chỉ scope cơ bản `openid`, email, profile; không bật billing/API tính phí.
2. Supabase Authentication → Sign In / Providers → Google: nhập Client ID
   và Client Secret trực tiếp ở Dashboard, bật provider. Không ghi chúng vào
   frontend, repo hoặc chat; không tắt nonce check.
3. Authentication → URL Configuration: kiểm Site URL/allowlist phù hợp origin
   local. Cho phép callback và recovery VI/EN:
   - `http://127.0.0.1:4173/tai-khoan/callback?lang=vi`
   - `http://127.0.0.1:4173/tai-khoan/callback?lang=en`
   - `http://127.0.0.1:4173/tai-khoan/khoi-phuc?lang=vi`
   - `http://127.0.0.1:4173/tai-khoan/khoi-phuc?lang=en`
   Không dùng redirect wildcard production rộng. Kiểm và giữ URL còn cần
   thay vì xóa cấu hình cũ không rõ chủ sở hữu.
4. Giữ xác thực email; dùng inbox test owner kiểm soát để nhận verification
   và recovery. Không dùng email người khác, không ghi địa chỉ vào evidence.
5. Sau khi bật, agent kiểm lại settings; owner thực hiện consent Google và
   mở email ở cùng browser/tab để giữ PKCE verifier sessionStorage.
   Kiểm A/B và locked trên account test riêng, không tài khoản cá nhân.

## Skills/tooling

- Superpowers: nạp executing-plans, TDD, systematic-debugging, verification,
  requesting-code-review; reviewer đọc mã hiện tại chưa commit.
- UI UX Pro Max: đã chạy Python search `accessible authentication password paste`
  trong domain ux. Kết quả All-platform về password manager/paste áp dụng web;
  form có autocomplete, không chặn paste. Không sinh design system mới.
- Impeccable: context launcher không chạy vì có thể tự tải binary; đọc DESIGN,
  craft-floor và xem rendered screenshots. Không ghi detector đã chạy.
- Spec Kit CLI vẫn bị chặn, không cài/khôi phục/bypass.
