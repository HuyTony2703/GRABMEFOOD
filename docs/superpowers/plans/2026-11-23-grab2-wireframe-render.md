# GRAB-2 Wireframe Render Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Create a static, low-fidelity, responsive visual atlas of the approved GRAB-2 wireframes for owner review.

**Architecture:** One self-contained HTML document with inline CSS and semantic sections, rendering the approved public, personal and admin screen groups. No JavaScript or runtime dependencies. Capture desktop/mobile screenshots from the existing Chrome installation and inspect them before reporting.

**Tech Stack:** HTML5, CSS3, existing Chrome headless/CDP only; Python 3 standard library for structural checks if needed.

**Spec:** `docs/superpowers/specs/2026-11-23-grab2-wireframe-render-design.md`; source content: `docs/superpowers/specs/2026-11-23-grab2-wireframes.md`.

## Global Constraints

- Render only approved text wireframes; keep all unresolved details labeled OPEN QUESTION/TBD.
- Grayscale only; system fonts; placeholders only; no real restaurant/food imagery, logos or unlicensed assets.
- Static visual artifact only: no JavaScript, package installation, route/API/Auth/runtime data or product behavior.
- Preserve existing dirty/staged/untracked work. No Jira/Cloud writes and no stage/commit/push.
- Screenshots evidence only for this static atlas; do not claim GRAB-2 Done or product accessibility acceptance.

## Review Focus

- All screen groups and important states from the approved wireframes appear in the atlas.
- Mobile widths reflow without horizontal overflow, particularly admin tables and collection controls.
- Keyboard focus remains visible and follows semantic DOM order for any in-page navigation.
- Labels distinguish confirmed requirements, pending proposals, and TBD items; no visual placeholder looks like real venue data.
- Contrast claims are scoped to measured rendered text/boundaries, not a full accessibility audit.

---

### Task 1: Build and inspect the static wireframe atlas

**Files:**
- Create: `docs/evidence/grab2-wireframe-render-2026-11-23/index.html`
- Create: `docs/evidence/grab2-wireframe-render-2026-11-23/desktop-1280x900.png`
- Create: `docs/evidence/grab2-wireframe-render-2026-11-23/desktop-full.png`
- Create: `docs/evidence/grab2-wireframe-render-2026-11-23/mobile-390x844.png`
- Create: `docs/evidence/grab2-wireframe-render-2026-11-23/mobile-full.png`
- Create: `docs/evidence/grab2-wireframe-render-2026-11-23/README.md`

**Interfaces:**
- Consumes: approved wireframe text and design spec.
- Produces: self-contained static HTML atlas with screen group sections and screenshot evidence.

- [x] **Step 1: Run pre-implementation structural assertions**
  Assert the target HTML is absent and the approved wireframe source contains PUBLIC, PERSONAL, ADMIN, required-state and traceability sections. This establishes a failing check before writing the artifact.

- [x] **Step 2: Create the HTML/CSS atlas**
  Include public discovery, restaurant/dish, editorial, auth, saved/collection/random, comments/notifications, and admin views; include desktop/mobile responsive behavior and inline state/decision labels. Keep copy as neutral placeholders where exact copy remains unapproved.

- [x] **Step 3: Run structural assertions**
  Confirm semantic landmarks/headings, all screen-group sections, no `<script>`, no external URLs/assets, and viewport metadata.

- [x] **Step 4: Render at desktop and mobile sizes**
  Use existing Chrome headless/DevTools Protocol only. Save captures at 1280×900 and 390×844; record exact commands/browser version in a small README beside the screenshots only if needed for reproducibility.

- [x] **Step 5: Inspect rendered evidence**
  Open captures; check they show the expected atlas, no blank/cropped capture, no horizontal overflow at either viewport, visible keyboard focus on all in-page links, and contrast for grayscale text/boundaries. A mobile focus clipping issue was found and fixed by adding scroll padding/margins to the horizontal nav; recaptured and rechecked all five links.

- [x] **Step 6: Verify scope and Git hygiene**
  Run `git diff --check`, validate internal links, inspect only this task's files and current status. Do not stage or alter existing staged work.
