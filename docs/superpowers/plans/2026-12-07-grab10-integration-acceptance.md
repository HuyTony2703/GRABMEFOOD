# GRAB-10 — Integration acceptance plan

> **For agentic workers:** REQUIRED SUB-SKILL: use `executing-plans` (native,
> inline) to execute this plan task-by-task. Steps use checkbox (`- [ ]`).

**Goal:** Nghiệm thu end-to-end frontend React/Vite/SSR + một Spring Boot + Supabase
Auth/Data API/RLS/Storage/Realtime theo PRD, không thêm tính năng và không deploy.

**Architecture:** Public SSR đọc Data API bằng publishable key; private đi qua
frontend proxy cùng origin tới một Spring Boot giữ JWT caller và RLS. Admin
Catalog/Account dùng JWT admin + guard server; Auth Admin chỉ server-side.

**Tech Stack:** React 19/TypeScript/Vite, Java 21/Spring Boot 4.2, PostgreSQL
Supabase Cloud, Chrome headless cho E2E.

**Spec / nguồn chuẩn:** `docs/PRD.md`, `docs/DOMAIN.md`, `DESIGN.md`,
`docs/APP-FLOWS.md`, `docs/API.md`, `docs/SECURITY.md`, `docs/DATABASE.md`,
`docs/OPERATIONS.md`, `docs/superpowers/plans/2026-12-03-grab9-admin-lifecycle.md`.

**Trạng thái:** Task bắt đầu 2026-12-07. Owner đã duyệt hướng và yêu cầu thực thi
đến Done; mọi migration/đổi quyền Cloud phát sinh vẫn phải xin phép riêng.
**Kết thúc:** owner chọn “Duyệt Done có giới hạn” 2026-12-07; comment10195 đã tạo,
transition41 trả **Done**. Checkbox còn mở bên dưới là giới hạn/contract cũ
được công bố và owner chấp nhận, không phải các test đã chạy xanh.

## Global constraints

- Không commit/push/merge/deploy, không bật billing/Cron, không đổi `.env`/MCP.
- Không in hoặc ghi secret/token/email vào evidence.
- Không xóa tài khoản A/B/admin thật; hard-delete chỉ fixture synthetic mới được duyệt.
- Không coi build xanh hoặc unit test là acceptance end-to-end.
- Phân tầng evidence: tĩnh/docs, local build/test, replay local, Data API thật,
  Auth/RLS thật, Spring/frontend thật, Cloud E2E, recovery.
- Không sửa Cloud ngoài phạm vi; fixture Cloud phải dọn đúng ID và hậu kiểm 0 sót.
- Chỉ chạy replay/race trên DB local rỗng; không chạy file replay trên Cloud.

## Review Focus

- Một người dùng chưa đăng nhập phải xem được nội dung public nhưng bị chặn save/
  comment/random bằng cả UI và API, không lộ payload ẩn.
- User A không đọc/sửa dữ liệu riêng của B dù đoán ID; token cũ của tài khoản bị
  khóa bị từ chối trên mọi surface private.
- Nội dung ẩn/xóa không xuất hiện qua search/collection/random/notification; marker
  “Không còn khả dụng” vẫn còn và không mở lại payload.
- Lỗi/timeout không được báo “hoàn tất”; receipt/partial phải trung thực và retry
  không phát lại lệnh Auth.
- Responsive 390/1280/1440, zoom 200%, keyboard/focus, contrast, iframe title và
  alt ảnh đúng locale; không có horizontal overflow hoặc focus bị header che.

---

## Task 1 — Đối chiếu dependency và nguồn chuẩn

**Files:** `README.md`, `docs/DECISIONS.md`, `docs/PRD.md`, `docs/DOMAIN.md`, Jira GRAB-1..10.

- [x] Đọc Jira GRAB-1..9 xác nhận Done; GRAB-10 đang To Do.
- [x] Đối chiếu 29 requirement ID (PRD) và business rule ID (DOMAIN) với surface đã
  triển khai; ghi rõ TBD không tự chốt.
- [x] Rà `git status`/`git diff --check`; xác nhận không có file bất ngờ bị ghi đè
  và không lộ secret.
- [x] Ghi kết quả Task 1 vào evidence README GRAB-10.

## Task 2 — Local build/test/replay/race

**Files:** `backend/`, `frontend/`, `database/checks/grab9-replay-local.ps1`.

- [x] `backend/.\mvnw.cmd -q package`; đếm tests/failures/errors/skipped.
- [x] `frontend/npm test` (Vitest + proxy) và `frontend/npm run build` (client + SSR).
- [x] Bật Docker Desktop; chạy `.\database\checks\grab9-replay-local.ps1` trên DB rỗng.
- [x] Chạy `-Race catalog` và `-Race account`; xác nhận một commit/một fail-closed.
- [x] Ghi lệnh, kết quả và giới hạn (local, không phải Cloud) vào evidence.

## Task 3 — Local integrated browser E2E (fixture)

**Files:** `database/checks/grab6-browser.mjs`, `grab7-browser-local.mjs`,
`grab8-browser-local.mjs`, `grab9-browser-local.mjs`.

- [x] Build frontend/backend trước khi chạy.
- [x] Chạy 4 harness Chrome local; xác nhận public SSR, collections/random,
  comment/notification, admin/moderation cùng pass.
- [x] Ghi số check/fail và xác nhận đây là fixture local, không phải Cloud.

## Task 4 — Accessibility/responsive/SEO integration harness

**Files:** Tạo `database/checks/grab10-browser-a11y.mjs`; evidence mới
`docs/evidence/grab10-integration-2026-12-07/`.

- [x] Viết harness Chrome thật (local fixture/SSR) cho các route public + private.
- [ ] Kiểm 1280/1440/390, zoom 200%, không horizontal overflow; keyboard Tab/focus
  visible không bị sticky header che; dialog focus trap/restore.
- [ ] Kiểm semantic heading/landmark/label, iframe title, alt ảnh, contrast
  computed theo WCAG, reduced motion, không chỉ dùng màu cho unread.
- [x] Kiểm SEO metadata (title/description/OG) và VI/EN trên trang public.
- [x] RED trước khi bổ sung assertion/route còn thiếu; GREEN sau sửa; chạy lại toàn bộ.

## Task 5 — Cloud integrated acceptance

**Files:** harness Cloud hiện có + `database/checks/grab10-cloud-e2e.mjs` nếu cần.

- [x] Nạp credential từ User environment vào process; không in secret.
- [ ] Chạy `cloud-auth-rls.mjs` (A/B/locked/admin) và xác nhận 0 sai.
  Đã chạy 32/39; 6 lỗi contract lock cũ, 1 thiếu seed. Không ghi là 0 sai.
  Ruling: giữ kết quả cũ, thay phần khóa bằng `grab10-cloud-locked.mjs` 17/17,
  notification A/B có fixture thật bằng GRAB-8 Auth26; không mở lại RPC đã đóng.
- [x] Chạy `grab6-browser.mjs` (public SSR Cloud) và xác nhận public read/metadata.
- [x] Chạy `grab7-live.mjs`/`grab7-locked-live.mjs` (collections/random/locked) nếu
  contract còn khớp; ghi rõ nếu thay bằng harness khác.
- [ ] Chạy `grab8-cloud-spring.mjs`, `grab8-cloud-realtime.mjs`,
  `grab8-cloud-locked.mjs`, `grab8-cloud-browser.mjs`.
  Spring16, Realtime9, browser18 pass; locked harness cũ chưa chạy trong lượt này.
  Ruling: locked cũ dùng RPC đã đóng; harness mới 17/17 theo receipt/Auth Admin.
- [x] Chạy `grab9-cloud-browser.mjs` (45) và `grab9-cloud-lifecycle.mjs` (43) chỉ khi
  cờ fixture/hard-delete được bật đúng.
- [x] Chạy một hành trình tích hợp Cloud xuyên module (guest → A save/random/comment
  → B reply → A realtime/mark-read → admin moderation) nếu các harness trên chưa
  chứng minh trong cùng phiên; dùng fixture mới và dọn đúng ID.
  `GMF_GRAB10_CROSS_MODULE=1`: lượt cuối45/45 qua frontend4396 → Spring4399 → Cloud;
  A Realtime reply/mark-read/admin moderation trong cùng phiên, cleanup read-back.
- [x] Ghi từng tầng, số check và giới hạn vào evidence.

## Task 6 — Cleanup Cloud và hậu kiểm

- [x] Dọn notification/fixture theo `startedAt`/ID đã in; dọn Chrome profile của run.
- [x] SQL hậu kiểm: 0 Storage object/fixture/comment/notification/operation dang dở;
  giữ đúng user A/B/admin, 0 account bị khóa ngoài dự kiến.
- [x] Xác nhận `git diff --check` và không secret trong docs/evidence.

## Task 7 — Đóng gói nghiệm thu và Jira

- [x] Tổng hợp evidence README GRAB-10: kết quả từng tầng, giới hạn/quota,
  recovery, điều chưa test.
- [x] Cập nhật plan ledger + `docs/DECISIONS.md` khi owner nghiệm thu.
- [x] Trình owner evidence và giới hạn; chỉ chuyển GRAB-10 Done khi được duyệt
  (owner đã yêu cầu thực thi đến Done; ghi comment evidence trước transition).
- [x] Không đổi dependency/acceptance; không commit/push/deploy.

## Ledger tiếp tục 2026-12-07

- Ruling: không coi tổng các harness riêng là hành trình xuyên module cùng phiên;
  mục tương ứng Task 5 còn mở cho tới khi có evidence đúng phạm vi.
- Ruling: harness khóa RPC cũ không còn khớp contract GRAB-9; ban/unban9 chứng minh
  trạng thái JWT/login, không tự thay thế mọi assertion private của locked harness.
- Task 7: evidence đã soạn; chưa nghiệm thu và chưa chuyển Jira Done.

### Review độc lập — các điểm phải xử lý trước nghiệm thu

- [x] Journey: không bỏ qua DELETE lỗi; hậu kiểm fixture theo run UUID kể cả
  POST commit nhưng mất response; không in `cleaned: true` khi chưa xác minh.
- [x] Journey: isolation bắt buộc HTTP 200 + array schema + own collection,
  kiểm sau khi A có item và kiểm mutation trái quyền hai chiều.
- [x] A11y: xác nhận HTTP status/route marker, không tính trang 503 thành route đạt;
  phân biệt guest entry với UI authenticated.
- [x] A11y: giới hạn contrast là heuristic; kiểm reference `aria-labelledby` hợp lệ.
- [x] Keyboard/zoom/dialog: 10 Tab homepage và viewport proxy không đại diện toàn bộ
  private UI; test jsdom tự gọi close không chứng minh Escape browser.
  Đã bổ sung authenticated browser125, Tab28/ShiftTab12 mỗi route/viewport;
  dialog demo không mount nên N/A, không dùng làm proof Escape. Giữ giới hạn zoom proxy.
- [x] Lập ma trận guest denial/locked/hidden/deleted/timeout → assertion cụ thể;
  không suy ra acceptance từ tổng số check.
- Minor fixed: heading-order dùng cấp liền trước; regression h1,h2,h3,h2,h4 RED→GREEN.
- Minor fixed: liên kết nguồn chuẩn là `DESIGN.md`.

### Verification sau sửa review

- 9 regression Node pass (DELETE503, malformed list, lost response, side effect
  sau denial giả, route503/stale
  route, expected404/private, heading skip, dangling/empty ARIA label).
- Public/guest browser 632/632 (HTTP thật + SSR kind/status), contrast chỉ heuristic.
- Journey core27 và cross-module45 pass; lần cross-module đầu guest503 được ghi
  lại, cleanup rồi chạy fixture UUID mới; không tự replay request cũ.
- Locked17 pass, B đã mở khóa/login được; SQL hậu kiểm 0 private fixture/Storage,
  3 Auth user giữ nguyên, 1 active admin, 0 locked/operation dang dở.
- Frontend170 + proxy8 pass, client/SSR build pass; Maven package198/0/0/0 pass
  sau dừng backend; lượt package trước bị Windows file-lock vì JAR đang chạy.
- Private browser125 pass, admin list thật (không chỉ shell503); public632 pass.
  Chrome profile đã dọn; server restart hủy frontend/Spring chạy nền, không deploy.
- Chưa đóng REQ-AUTH-01 email verification/recovery delivery và Google consent E2E.
  Settings chỉ chứng minh enabled/confirmation required, không thay luồng thật.

### Owner review và đóng Jira

- Owner chọn “Duyệt Done có giới hạn” sau bảng kết quả/giới hạn và nội dung Jira
  dự kiến; đã cho phép comment evidence và chuyển status, không cấp quyền release.
- Comment10195 tạo thành công; transition41 xác nhận statusName=Done.
- Không có deferred minor từ review đầu: hai minor heading/link đã xử lý. Các
  giới hạn lớn giữ trong README/acceptance-matrix, không bị đổi thành test pass.
- Các ruling đã công bố: dùng harness đúng contract thay RPC lock cũ; không suy
  tổng harness thành cùng phiên (đã bổ sung45); contrast/zoom/dialog ghi đúng phạm vi.
  Nếu bỏ qua các giới hạn này khi release, có nguy cơ hiểu sai độ bao phủ kiểm thử;
  owner chỉ duyệt nghiệm thu có giới hạn, chưa duyệt release.
