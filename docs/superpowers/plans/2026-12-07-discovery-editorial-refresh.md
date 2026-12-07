# Discovery editorial refresh — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: use `executing-plans` inline. Checklist is the ledger; do not commit without owner approval.

**Goal:** Trang khám phá mẫu có chất lượng trình bày editorial, giữ nhận diện sáng/xanh GrabMeFood, hành vi tìm/lọc/lưu và quyền dữ liệu hiện có.
**Architecture:** React SSR nhận catalog/biên tập public đã lọc từ resolver; component trình bày các phần hero, quán, bài viết; CSS responsive dùng tokens đang có. Chỉ sử dụng ảnh minh họa gốc đã có quyền và nhãn không phải ảnh quán thật. Không thêm tính năng/nguồn dữ liệu Cloud mới.
**Tech Stack:** React/TypeScript/Vite, CSS; tests Vitest + browser hiện có.
**Spec:** Thiết kế ngắn được owner duyệt trong hội thoại 2026-12-07: giữ baseline DESIGN.md, nâng bố cục/ảnh/nhịp biên tập, nội dung demo rõ nhãn, duyệt trang khám phá chạy thật trước khi mở rộng.

## Global Constraints
- Không sao chép ảnh/bài viết/logo/badge/layout từng pixel Michelin; ba URL chủ dự án cung cấp chỉ là tham chiếu trải nghiệm.
- Không thay visual baseline, business rules, backend/API/RLS, không ghi Cloud, không cài dependencies; không commit/push/deploy.
- Giữ accessible VI/EN, responsive 390/1280/1440, error/empty/search, metadata SSR và nhãn minh họa.
- Main đang có thay đổi chưa commit; chỉ chỉnh file đúng lát cắt, không reset các thay đổi khác.

## Review Focus
- Search/area filter khi có query phải giữ kết quả thật, không đưa gợi ý biên tập giả vào kết quả.
- Không hiện bài viết/ảnh ẩn hoặc dữ liệu không có provenance; không biến ảnh minh họa thành ảnh quán.
- Không làm CTA lưu, locale, URL shareable hoặc trạng thái rỗng mất chức năng.
- Trang lỗi/empty không có hero/card giả gợi nhầm có dữ liệu thật.
- Heading/alt/keyboard/contrast và overflow ở 390/1280/1440 phải còn dùng được.

## Task 1 — Contract SSR và biên tập

**Files:** `frontend/src/catalog/catalogPage.ts`, `frontend/src/App.tsx`, `frontend/src/catalog/CatalogDiscovery.tsx`; tests tương ứng.
**Interface:** Resolver discovery trả danh sách public article preview `{title,href,media?}`; App truyền cho CatalogDiscovery; không đổi private routes.
- [x] Viết test fail: discovery hiển thị đúng link/ảnh/credit article public; không bịa bài khi rỗng, giữ query/locale.
- [x] Chạy Vitest thấy fail do thiếu UI/prop.
- [x] Implement truyền article public và render module biên tập; giữ SSR serialization nhất quán.
- [x] Targeted + full frontend tests pass.

## Task 2 — Composition editorial trang khám phá

**Files:** `frontend/src/catalog/CatalogDiscovery.tsx`, `frontend/src/styles.css`, tests.
**Interface:** CSS scoped dưới `.discovery`, không đổi tokens baseline.
- [x] Test fail cho link article/nhãn ảnh; test search/empty cũ giữ nguyên.
- [x] Chạy targeted tests RED cho module article.
- [x] Tổ chức hero, search, restaurant cards, editorial module; dùng ảnh dự án có sẵn với credit, không fake ảnh quán.
- [x] Targeted tests GREEN; build client/SSR.

## Task 3 — Render review và điểm dừng

**Files:** evidence đúng task nếu cần, không thay tài liệu baseline trước review.
- [ ] Chạy browser thật desktop1280/1440, mobile390, kiểm overflow/keyboard/alt/heading, VI/EN, SSR public. Chưa thực hiện browser pass.
- [x] Chạy frontend npm test + build, git diff --check và rà assets mới không có secret/ảnh bên ngoài thiếu quyền.
- [ ] Trình owner trang khám phá chạy thật và các giới hạn ảnh/nội dung; **chờ owner duyệt trước khi mở rộng các route khác**.
