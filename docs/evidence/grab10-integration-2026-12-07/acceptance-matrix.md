# GRAB-10 — Ma trận requirement và bằng chứng

Ngày 2026-12-07; không dùng số check tổng để suy ra toàn bộ acceptance đạt.
Nguồn requirement: `docs/PRD.md`; business rules: `docs/DOMAIN.md`.

| Requirement | Evidence đã chạy | Giới hạn |
| --- | --- | --- |
| REQ-EXP-01..03 | grab6 browser37; public route HTTP/state trong grab10 a11y; catalog/SSR unit | Cloud public có lúc 503; không coi trang lỗi là route đạt |
| REQ-EXP-04 | grab6 browser37 iframe/link/fallback | Không kiểm pixel provider trong headless |
| REQ-CNT-01..03 | grab6 browser; grab9 browser45 admin; media provenance/alt | Không thêm provider hay sao chép asset mới |
| REQ-UX-01 | grab6/10 browser VI/EN; SSR/catalog tests | Không dịch bình luận |
| REQ-UX-02 | grab10 public632; local browser7/8/9; authenticated private125 | Viewport emulation; zoom proxy không phải browser zoom thật |
| REQ-UX-03 | HTTP/route-state/metadata 632 checks, entry-server regression test | Không cam kết indexing; description demo rỗng dùng fallback |
| REQ-AUTH-01 | Auth password thật A/B/admin; settings email=true, Google=true, autoconfirm=false; UI/contract tests | **Chưa E2E hộp thư xác thực/reset hoặc Google consent — cần thao tác owner** |
| REQ-AUTH-02 | cross-module45 guest public + 3 guest write/API deny; public SSR | Private UI cần xác thực không lấy guest entry làm evidence |
| REQ-SAV-01 | journey27/cross-module45; cross-owner GET/PATCH/DELETE/POST hai chiều sau save; RLS32 | Negative assertion bắt buộc baseline 200/array và own collection; hậu kiểm không đổi sau denial |
| REQ-SAV-02 | replay SQL + CollectionService tests | Kiểm database/local cùng integration saved target, không chạy mọi tổ hợp UI Cloud |
| REQ-RND-01..02 | journey27/cross-module45 + replay + CollectionService tests | Không phải thống kê tính ngẫu nhiên |
| REQ-RND-03 | grab9 lifecycle43 + replay + random tests | Local và Cloud phân biệt theo evidence |
| REQ-COM-01..03 | grab8 Cloud Auth26/Spring16, cross-module45, grab9 moderation45 | Cloud target restaurant và local dish contract, không coi mọi tổ hợp là browser Cloud |
| REQ-NOT-01 | replay SQL notification groups; grab8 Auth26; grab9 lifecycle43 | Không load-test worker/job |
| REQ-NOT-02 | grab8 Realtime9/browser18 + cross-module45 reply event | Hai tab/reconnect; chưa nhiều thiết bị hay offline dài |
| REQ-NOT-03..04 | grab8 Auth26/Spring16/browser18 + cross-module45 mark-read | RLS A/B; không phải perf/pagination stress |
| REQ-ADM-01 | grab9 browser45 + authenticated private125 + admin/backend tests | Source module monolith, không năm service |
| REQ-ADM-02..03 | grab9 lifecycle43, browser45, replay/race local | Concurrent Cloud chưa chạy; publish/receipt fault injection ở browser |
| REQ-ADM-04 | grab10 locked17 + ban/unban9; replay account race local | Không xóa A/B/admin thật; khóa chỉ B, đã mở lại |
| REQ-ADM-05 | grab9 lifecycle43 synthetic identity + local account/recovery tests | Chỉ xóa fixture synthetic đã duyệt; không chạy operator recovery Cloud |

## Ma trận deny/recovery theo surface

| Rủi ro | Assertion/evidence cụ thể |
| --- | --- |
| Guest mutation | `guest /api/collections denied`, `guest /api/comments denied`, `guest /api/random denied` trong cross-module45 |
| A/B ownership | `A→B` và `B→A cross-owner GET/PATCH/DELETE/POST denied` trong journey; baseline own list bắt buộc hợp lệ |
| Locked stale JWT | `grab10-cloud-locked.mjs`: collections GET/POST, random POST, notifications GET/read-all, comments POST →401; Data API private reads empty/writes403; public200; unlock/login phục hồi |
| Hidden comment payload | grab9 browser45: ordinary hidden comment SELECT empty, public comment route refuses hidden target; active admin moderation được phép, không edit tác giả khác |
| Hidden/deleted save/random | grab9 lifecycle43: unavailable marker, hide/republish, restaurant/dish delete cascade; replay/random tests kiểm không trả unavailable payload |
| Notification target deleted | cross-module45: removal notice `target_path=null`; grab8 Spring16 reply/removal resolution |
| POST commit, response lost | grab9 browser45 fault injection + refresh receipt, không gọi lại publish; 4 regression journey cleanup/list/lost-create/side-effect denial |
| Auth mutation không replay | locked17 ghi lock/unlock request ID trước lệnh; reconcile GET receipt; uncertain/partial là fail/manual recovery; local account/recovery tests |
| Migration/recovery | replay12 + hai race PostgreSQL local; operator Cloud không được chạy và không ghi là đã chạy |

Không tuyên bố WCAG AA toàn ứng dụng: contrast là heuristic, không có Narrator;
modal demo không được mount vào route sản phẩm nên unit close/focus không chứng
minh Escape browser sản phẩm. Owner đã chọn “Duyệt Done có giới hạn” ngày
2026-12-07; Jira comment10195, transition41 trả Done. Các giới hạn vẫn giữ nguyên,
không biến thành kết quả test đạt và không cấp quyền release.
