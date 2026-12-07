# GRAB-2 Visual Baseline Review Implementation Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tạo render review tĩnh để owner đánh giá candidate visual baseline sáng/editorial trước khi quyết định có chấp thuận baseline hay không.

**Architecture:** Chỉ cập nhật static atlas HTML hiện có, tạo lại captures và đồng bộ README evidence. Không sửa frontend app, DESIGN.md tokens hoặc trạng thái baseline; ảnh/copy tiếp tục là placeholder, không thêm dependency.

**Tech Stack:** HTML/CSS tĩnh; Chrome 158.0.8127.38 headless qua CDP; Node built-in WebSocket/fetch nếu cần capture; Python standard library cho assertions.

**Spec:** `docs/superpowers/specs/2026-11-24-grab2-visual-baseline-design.md`

## Global Constraints

- Render phải được gắn nhãn candidate/review; không tuyên bố visual baseline cuối đã duyệt.
- Không tạo high-fidelity mockup, app code, route/API/Auth, logo hoặc asset mới.
- Không dùng ảnh/brand/copy thật chưa có quyền; giữ placeholder và provenance.
- Giữ nguyên Jira To Do, Cloud, mọi thay đổi chưa commit; không stage/commit.
- Chỉ dùng palette/type/layout candidate đã nêu trong DESIGN.md và được duyệt cho render review.

## Review Focus

- Atlas cũ còn grayscale hoặc không thể hiện đúng candidate sáng/editorial — xác nhận rendered regions dùng surface/canvas/text/action tokens đã chọn.
- Accent xanh/đỏ và biên component thiếu tương phản — đo text, controls, state và focus trên render; không suy luận WCAG từ hex.
- Responsive layout có thể tràn khi card/labels dài hoặc viewport hẹp — sweep 320–1440 CSS px và kiểm tra document overflow.
- Placeholder có thể bị hiểu là dữ liệu thật — xác nhận tất cả media/copy minh họa vẫn được đánh dấu.
- Static atlas có thể bị hiểu là product acceptance — ghi rõ evidence chỉ là render tĩnh, không runtime/a11y acceptance.

---

### Task 1: Apply the approved candidate direction to the static atlas

**Files:**
- Modify: `docs/evidence/grab2-wireframe-render-2026-11-23/index.html`

**Interfaces:**
- Consumes: visual candidate tokens and constraints from `DESIGN.md`; approved low-fi structure from the GRAB-2 wireframe and DEC-064..080.
- Produces: self-contained HTML atlas whose styles express the candidate direction, while structure/content remain low-fi.

- [x] **Step 1: Add structural assertions before style changes**
  Verify the atlas contains all screen-group anchors, no scripts/external resources, and the content/decision labels remain present. Save the assertion command/output in session evidence.
- [x] **Step 2: Apply candidate styles only**
  Use `#FFFFFF`, `#F6F7F5`, `#18231C`, `#256044`, `#194A33`, `#B42318`; system sans; body at least 16px; candidate spacing, content width and card radius/image ratio from DESIGN.md. Keep component/flow structure, labels and neutral placeholders.
- [x] **Step 3: Run structural assertions**
  Confirm semantic landmarks, anchors, viewport metadata, no JavaScript or external asset/network references, and explicit review-only labeling.

### Task 2: Render and inspect the candidate

**Files:**
- Create/replace: `docs/evidence/grab2-wireframe-render-2026-11-23/desktop-1280x900.png`
- Create/replace: `docs/evidence/grab2-wireframe-render-2026-11-23/desktop-full.png`
- Create/replace: `docs/evidence/grab2-wireframe-render-2026-11-23/mobile-390x844.png`
- Create/replace: `docs/evidence/grab2-wireframe-render-2026-11-23/mobile-full.png`

**Interfaces:**
- Consumes: styled static atlas from Task 1.
- Produces: screenshot evidence of the candidate at desktop and mobile emulated widths; not product acceptance.

- [x] **Step 1: Capture using existing Chrome 158.0.8127.38 CDP workflow**
  Capture desktop 1280×900/full-page and mobile 390×844/full-page; no dependency installation or external services.
- [x] **Step 2: Inspect all captures**
  Check no blank/cropped output, overflow, unmarked real-looking data, broken contrast/focus cues, or unintended changes to the selected low-fi layouts.
- [x] **Step 3: Verify measurable presentation**
  Sweep 320–1440px for overflow; measure representative text/control/boundary/focus contrast; confirm visible keyboard focus on in-page links. Record exact scope and any failures.

### Task 3: Record evidence and stop for owner review

**Files:**
- Modify: `docs/evidence/grab2-wireframe-render-2026-11-23/README.md`
- Modify: `docs/superpowers/specs/2026-11-24-grab2-visual-baseline-design.md`

**Interfaces:**
- Consumes: captures and observations from Task 2.
- Produces: reproducible evidence notes and a review-ready proposal status; baseline remains pending owner approval of the render.

- [x] **Step 1: Update evidence notes**
  Record browser/version, viewport sizes, capture names, checks/commands actually run, results, and limitations; remove stale statements contradicted by the new render.
- [x] **Step 2: Preserve review gate**
  State that owner must approve the render separately before visual baseline is called approved or high-fidelity mockups begin.
- [x] **Step 3: Run final static checks**
  Run the structural assertions and `git diff --check`; inspect status/diff for scope and unrelated work. Do not claim product acceptance, Jira Done, or baseline approval.
