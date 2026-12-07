# GRAB-10 — Nghiệm thu tích hợp frontend + monolith + Supabase

**Ngày chạy:** 2026-12-07. **Target Cloud:** `bdhavbwmxbttymerizvx`.
**Nguồn chuẩn:** PRD, DOMAIN, DESIGN, APP-FLOWS, API, SECURITY, DATABASE,
OPERATIONS và plan `docs/superpowers/plans/2026-12-07-grab10-integration-acceptance.md`.
**Trạng thái:** **GRAB-10 Done**, owner chọn “Duyệt Done có giới hạn” ngày
2026-12-07 sau review evidence. Jira comment10195, transition41 trả `Done`.
Không commit/push/deploy, không bật billing/Cron.

## 1. Đối chiếu dependency và phạm vi

- Jira GRAB-1..9 đều **Done**; GRAB-10 là nghiệm thu tích hợp, không thêm tính năng.
- Không dùng năm process hoặc mã backend đã xóa; chỉ một Spring Boot + frontend
  React/Vite/SSR + một project Supabase.
- Không đổi requirement/rule/acceptance. Các TBD trong DECISIONS giữ nguyên.
- Truy vết đầy đủ 29 requirement và từng deny/recovery surface ở
  [acceptance-matrix.md](acceptance-matrix.md); REQ-AUTH-01 còn phần cần owner thao tác.

## 2. Kết quả theo tầng

### Tĩnh và tài liệu

- `git diff --check` sạch; không có secret/token/email trong tài liệu hoặc JSON evidence.
- Rà `git status` chỉ thấy thay đổi đang làm và file owner chưa commit; không
  reset/xóa thay đổi của owner.

### Build/test local

| Lệnh | Kết quả |
| --- | --- |
| `backend/.\mvnw.cmd -q package` | **198 tests, 0 failures/errors, 0 skipped** |
| `frontend/npm test` | **170 Vitest (28 file) + 8 proxy pass** |
| `frontend/npm run build` | TypeScript + client/SSR pass |
| `node --test database/checks/grab10-harness.test.mjs database/checks/grab10-a11y-contract.test.mjs` | **9/9**, đã thấy RED trước sửa và GREEN sau sửa |

Lượt Maven kiểm cuối chạy 198/198 xanh nhưng repackage ban đầu bị Windows giữ
JAR đang phục vụ integration; không gọi lượt package đó là pass. Kết quả package
sau dừng backend đã pass: **198 tests, 0 failures/errors/skipped**.

### Replay/migration local

Chạy trên PostgreSQL 17 local, DB rỗng, theo `database/README.md`:

| Lệnh | Kết quả |
| --- | --- |
| `.\database\checks\grab9-replay-local.ps1` | **12/12 nhóm SQL pass** |
| `... -Race catalog` | 1 commit/1 fail-closed, mutex giữ |
| `... -Race account` | 1 commit/1 denial hoặc serialization failure; còn 1 admin active |

Đây là schema/trigger/policy thật trên PostgreSQL local, **không phải** replay
trên baseline Cloud hiện tại và **không phải** race đồng thời trên Cloud.

### Browser local (fixture)

| Harness | Kết quả |
| --- | --- |
| `grab7-browser-local.mjs` | 20/20: collections/save/random/locked |
| `grab8-browser-local.mjs` | 16/16: comment/notification/bell |
| `grab9-browser-local.mjs` | 29/29: admin catalog/storage/moderation |

Các harness này dùng HTTP fixture in-memory, chỉ chứng minh Chrome → proxy →
Spring; **không** chứng minh Auth/RLS/Storage Cloud.

### Cloud — public, Auth/RLS, Data API

| Harness | Kết quả |
| --- | --- |
| `grab6-browser.mjs` (public SSR, đọc Cloud) | **37/37** route/metadata/map/responsive |
| `grab10-browser-a11y.mjs` | **632/632** public/guest-entry heuristic + HTTP/route-state + SEO (mục 3) |
| `cloud-auth-rls.mjs` | 32/39; 6 lỗi luồng lock cũ + 1 seed notification thiếu (mục 4) |
| `grab9-dec06-auth.mjs` (Spring 4399) | **9/9** ban/unban b; JWT cũ inactive; login lại OK |
| `grab10-cloud-journey.mjs` (Spring 4399) | **27/27** A/B collections, save, random, mutation isolation và cleanup read-back |
| cùng harness với `GMF_GRAB10_CROSS_MODULE=1` (frontend proxy 4396 → Spring4399) | **45/45** guest → A save/random/comment → B reply → A Realtime/read → admin moderation + cleanup |
| `grab10-cloud-locked.mjs` | **17/17** JWT cũ bị từ chối Spring/Data API; public vẫn đọc; unlock/login phục hồi |
| `grab10-private-browser.mjs` | **125/125** authenticated collections/random/inbox/admin, 4 viewport, keyboard/labels/overflow |
| `grab8-cloud-auth.mjs` | **26/26** comment/reply/notification/RLS A/B/admin |
| `grab8-cloud-spring.mjs` | **16/16** API Spring, target_path, mark-read, admin guard |
| `grab8-cloud-realtime.mjs` | **9/9** Realtime 2 tab + RLS |
| `grab8-cloud-browser.mjs` | **18/18** Chrome 2 tab, bell/inbox, reconnect |
| `grab9-cloud-browser.mjs` | **45/45** admin Catalog/Storage/moderation/receipt |
| `grab9-cloud-lifecycle.mjs` | **43/43** A/B, hide/republish, hard-delete fixture, cleanup, stale JWT |

Hai ca lỗi 403 trong `grab9-cloud-browser.mjs` là fault injection tại browser sau
khi POST đã commit và khi đọc receipt; không phải thu hồi quyền admin thật.

`grab7-live.mjs`/`grab7-locked-live.mjs` (GRAB-7) không chạy lại vì harness đó
giả định trạng thái tài khoản/fixture từ thời GRAB-7. Hành trình collections →
save → random → A/B isolation trên Cloud được chạy lại bằng
`grab10-cloud-journey.mjs` (14/14), còn khóa tài khoản bằng
`grab9-dec06-auth.mjs` (9/9). `grab8-cloud-locked.mjs` cũ không chạy lại vì dùng
RPC đã đóng; thay bằng `grab10-cloud-locked.mjs` (17/17) qua receipt/Auth Admin.
Ma trận nêu chính xác private endpoint đã kiểm, không tuyên bố mọi endpoint có thể có.

### Hậu kiểm Cloud

Sau khi dọn đúng ID/`startedAt` của các run hôm nay:

```
storage_objects=0   comments=0   notifications=0   collections=0   saved_items=0
auth_users=3        active_admins=1   locked=0
fixture restaurants/articles/collections/users=0
unfinished account/catalog operations=0
```

Ba Auth user ban đầu còn nguyên; b đã mở khóa; không xóa A/B/admin thật. Chỉ
hard-delete một user synthetic mới được owner duyệt trong `grab9-cloud-lifecycle`.

## 3. Accessibility/responsive/SEO — harness mới

`database/checks/grab10-browser-a11y.mjs` chạy Chrome thật trên 13 route public
và entry private, tại 1280×900, 1440×1000, 390×844, cộng zoom 200% proxy (640 CSS px):

- Không horizontal overflow; đúng một `h1`; không nhảy cấp heading; có landmark.
- Input/select/textarea có label thật (không chỉ placeholder); control có accessible name.
- Ảnh có `alt`; iframe có `title`; ngôn ngữ tài liệu đúng VI/EN.
- Contrast là heuristic trên các tag đã quét bằng computed foreground/background,
  không là chứng nhận WCAG: chưa blend alpha, background image và mọi loại text.
- Keyboard Tab: focus visible (outline 3px/box-shadow) và không bị sticky header che.
- Emulate `prefers-reduced-motion: reduce`: preference được nhận, không còn animation
  chạy và form control có `transition-duration: 0s`.
- `title`/`description`/`og:title`/canonical cho route 200; 404 không cần canonical.

Kết quả: **632 checks, 0 failures** (`a11y-results.json`), gồm HTTP status thật
qua CDP Network và kind/status của SSR page; 503 không thể được tính là restaurant.
`aria-labelledby` phải trỏ tới text không rỗng; heading order dùng cấp liền trước.

Supplemental private browser: **125/125**, đăng nhập A/admin thật, collections/
random/notifications/admin tại 390/1280/1440 và proxy640. Tab28 + ShiftTab12 mỗi
route/viewport kiểm focus indicator/visible/unobscured; collections/inbox empty
state thật, admin list tải thành công ở cả bốn viewport. Đã xem screenshot
`private-admin-390.png` và `private-collections-1280.png`; không đổi visual baseline.
Lượt đầu admin503 được kiểm error state, **không** tính là loaded-admin; lượt cuối
đã thêm assertion admin list tải thật và đạt. `private-admin-retry-640.png` giữ
ảnh error-state lịch sử, không phải screenshot lượt cuối. 640 CSS px chỉ proxy,
không phải browser zoom200% thật; chưa Narrator hay chứng nhận WCAG.

Hai điểm không thể kiểm trong harness SSR vì không có route mount: focus trap/restore
của `CollectionDemoDialog` được kiểm bằng Vitest + Testing Library
(`CollectionDemoDialog.test.tsx`, 2 test: Tab/Shift+Tab giữ trong dialog, đóng trả
focus về opener). Test tự gọi `.close()` nên **không chứng minh Escape native**;
component demo này không được mount vào route sản phẩm. Trạng thái “chưa đọc”
không chỉ dùng màu được chứng minh ở
`NotificationBell.test.tsx` (accessible name `Notifications, 1 unread`) và
`NotificationsPage` (`role="status"` + `data-unread`), cộng check bell trong
`grab8-cloud-browser.mjs` (18/18).

### Phát hiện và sửa trong lượt này

- **Dish thiếu meta description khi `description_*` rỗng:** thêm fallback mô tả
  không rỗng trong `frontend/src/entry-server.tsx`; test mới trong
  `entry-server.test.ts` (RED là 3 check SEO dish fail trước sửa, GREEN sau sửa).
- **Harness ban đầu báo sai label/focus/canonical:** label dùng `htmlFor` không
  nằm trong `<label>` bao ngoài; link trong chính sticky header không phải “bị che”;
  404 không cần canonical. Đã sửa assertion, không sửa sản phẩm cho ba điểm này.
- **Dữ liệu seed cũ:** dish demo `30000000-...-0001` có `description_vi/en` rỗng.
  Metadata nay có fallback; nội dung mô tả hiển thị của seed cũ vẫn là nợ dữ liệu
  demo, không tự sửa Cloud khi chưa xin phép.

## 4. Ruling khi harness cũ không còn khớp contract

`cloud-auth-rls.mjs` (GRAB-5) dùng RPC `admin_set_account_state` để khóa/mở.
GRAB-9 đã đóng RPC đổi trạng thái cho `authenticated` và thay bằng reservation
receipt + Auth Admin. Vì vậy 6 check lock/unlock của harness cũ trả 403/không đổi
trạng thái. Check thứ 7 (`B notification seed present`) là precondition: harness
giả định có sẵn một notification của B, nhưng cleanup cuối GRAB-5/GRAB-8 đã xóa
hết nên không có seed. **32/39 check A/B/RLS còn lại pass** và không có tài khoản
nào bị khóa. Luồng khóa/mở hiện hành được chứng minh bằng `grab9-dec06-auth.mjs`
(9/9) và `grab9-cloud-lifecycle.mjs` (43/43). Không sửa Cloud hay hạ quyền để làm
harness cũ xanh.

## 5. Giới hạn chưa kiểm / chưa đạt

- **Race admin cuối/Catalog** mới chạy PostgreSQL local/schema thật; chưa chạy
  đồng thời trên Cloud với admin thật.
- **Mạng Cloud không ổn định:** nhiều lượt gặp `UND_ERR_CONNECT_TIMEOUT`/503;
  các harness được chạy lại sau khi mạng hồi. Không coi timeout là rollback;
  không auto-replay lệnh Auth/ghi.
- **Email verification, Google OAuth, password recovery email, SMTP** chưa được
  kiểm end-to-end trong lượt này (cần hộp thư/consent Google); chỉ kiểm UI/contract.
- **Realtime** đã kiểm 2 tab và reconnect trong harness; chưa kiểm mất mạng dài,
  nhiều thiết bị, thứ tự/pagination.
- **Map provider** trong headless bị chặn/abort; đã kiểm iframe `title`, link
  Google Maps đúng quán và fallback, không kiểm pixel bản đồ thật.
- **Migration replay trên baseline Cloud** và **recovery Cloud** chưa chạy lại;
  recovery CLI mới kiểm dry-run/cancel local ở GRAB-9.
- **Load, concurrent browser thật, screen reader (Narrator)** chưa kiểm.
- Không bật Cron purge 90 ngày, không deploy/release, không bật billing.
- Tồn tại cảnh báo advisor/performance đã ghi ở GRAB-9; không tự sửa Cloud ngoài phạm vi.

### Quota miễn phí — kiểm nguồn chính thức 2026-12-07

[Supabase Pricing](https://supabase.com/pricing) được đọc lại: Free gồm DB500MB,
Storage1GB, 50.000 MAU, egress5GB + cached egress5GB, Realtime200 peak connections/
2 triệu messages/tháng, 2 active projects; có thể pause sau 1 tuần không hoạt động.
Free không có automatic backup/PITR. Không bật billing hay dựa vào nâng gói tự động.

SQL snapshot đúng project: `pg_database_size(current_database())=14218931` byte,
Storage objects=0. Đây là kích thước DB hiện tại, không phải tổng invoice/egress/
MAU/Realtime usage; chưa truy cập dashboard usage hoặc stress-test quota.

## 6. Artifacts

- `a11y-results.json` — 632 check public/guest entry heuristic/responsive/SEO.
- `cloud-journey-results.json` — 45 check cùng phiên xuyên module và cleanup.
- `locked-results.json` — 17 check locked stale JWT, lock/unlock request ID.
- `private-browser-results.json`, `private-*.png` — 125 check browser authenticated;
  ảnh đã mask thông tin tài khoản, Chrome profile riêng đã dọn.
- `acceptance-matrix.md` — requirement → evidence/giới hạn, deny/recovery surface.
- Harness nguồn: `database/checks/grab10-browser-a11y.mjs`,
  `database/checks/grab10-cloud-journey.mjs`; test dialog:
  `frontend/src/catalog/CollectionDemoDialog.test.tsx`.
- Log lệnh đầy đủ nằm ngoài repo tại thư mục temp của phiên; không chứa secret.
- Skills: đã nạp Impeccable và chạy binary có sẵn `context --target
  frontend/src/account/AccountPages.tsx`; detector ba source AccountPages/AdminPage/
  NotificationsPage trả `[]`. Không tải/cài binary, không coi detector là rendered
  acceptance. UI UX Pro Max đã chạy Python query `focus not obscured --domain ux`;
  kết quả đúng Web, phân biệt AA partially visible với AAA fully visible. Không
  sinh design system khác. Spec Kit vẫn bị Application Control chặn, không chạy.

## 7. Kết luận

Review phát hiện false-positive cleanup/isolation/route/label/heading; đã sửa bằng
test hồi quy và chạy lại Cloud/browser. Journey nay kiểm HTTP/schema/own list, mutation
hai chiều, cleanup từng DELETE/read-back và đối soát exact run sau lost response.
Không tự replay mutation/Auth. Lượt cross-module đầu gặp guest503 (43 check, 1fail),
đã cleanup; lượt mới UUID khác 43/43, sau thêm hậu kiểm side-effect denial là45/45.
Không xóa lịch sử lỗi mạng khỏi báo cáo.

Hậu kiểm Cloud sau các run mới: collections/saved/comments/notifications/Storage=0,
3 Auth user ban đầu, 1 admin active, 0 locked, 0 operation dang dở.
Owner đã chấp nhận các giới hạn công bố và duyệt chuyển Jira Done; không gọi
REQ-AUTH-01 Google consent/email delivery là đã E2E đạt, không tuyên bố full WCAG
hoặc Cloud recovery/concurrency đã kiểm. Nghiệm thu có giới hạn này không là
quyền deploy/release và không thay đổi requirement/dependency.
