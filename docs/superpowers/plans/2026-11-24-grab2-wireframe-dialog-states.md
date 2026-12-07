# GRAB-2 Wireframe Dialog States Implementation Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** Use `executing-plans` to implement this approved document-artifact task step-by-step. No product implementation, Jira, or Cloud changes.

**Goal:** Extend the approved low-fi atlas with the owner-selected save-collection and admin-confirmation states, then refresh and verify its evidence.

**Architecture:** Add static illustrative panels to the existing self-contained grayscale HTML atlas. Preserve the existing responsive reflow and section ordering; label all presentation/copy placeholders and do not add JavaScript or real interactive controls. Refresh the screenshots and evidence notes in place.

**Tech Stack:** HTML5/CSS3, Python standard library for structural/contrast assertions, installed Chrome DevTools Protocol capture via Node built-ins (record actual runtime version in evidence).

**Spec:** `docs/superpowers/specs/2026-11-24-grab2-wireframe-dialog-states-design.md`; owner-selected directions: DEC-049..054 in `docs/DECISIONS.md`.

## Global Constraints

- Keep the artifact grayscale and low-fidelity; do not declare visual baseline.
- Save action chooses one suitable collection per operation (DEC-045); no random-by-collection. OQ-07 remains open.
- Admin confirmation shows an impact placeholder and pending/partial/complete examples (DEC-047); exact copy/contracts remain open.
- Keep notification list and responsive mobile reflow; no new route, URL, interaction, JavaScript, dependency, product code, API, Auth, or runtime data.
- Preserve all pre-existing working-tree changes. Do not stage, commit, push, update Jira, upload artifacts, or modify Cloud.
- After implementation, report only evidence actually produced; GRAB-2 remains pending owner review and acceptance.

## Review Focus

- Dialog examples are clearly illustrative and cannot be mistaken for working product controls.
- Save dialog does not imply multi-select within one operation or random-by-collection.
- Admin impact remains placeholder; progress examples do not claim completion without confirmation.
- Existing notification list and mobile reflow remain present.
- Updated screenshots and evidence notes correspond to the final HTML.

---

### Task 1: Extend and verify the low-fi atlas

**Files:**
- Modify: `docs/evidence/grab2-wireframe-render-2026-11-23/index.html`
- Modify: `docs/evidence/grab2-wireframe-render-2026-11-23/README.md`
- Refresh: `docs/evidence/grab2-wireframe-render-2026-11-23/desktop-1280x900.png`
- Refresh: `docs/evidence/grab2-wireframe-render-2026-11-23/desktop-full.png`
- Refresh: `docs/evidence/grab2-wireframe-render-2026-11-23/mobile-390x844.png`
- Refresh: `docs/evidence/grab2-wireframe-render-2026-11-23/mobile-full.png`
- Historical plan only; current decision/acceptance source is `docs/DECISIONS.md` and Jira. Do not apply this plan verbatim.

**Interfaces:**
- Consumes: current static atlas and DEC-045/047/049..054.
- Produces: same atlas with two new annotated illustrative states and refreshed browser evidence.

- [x] **Step 1: Write/run failing structural assertions** for a save-collection dialog example, an admin-confirmation example with placeholder impact and pending/partial/complete states, preserved notification list/mobile reflow, and no scripts/external assets. The assertions failed first because the examples were absent.
- [x] **Step 2: Add the two static examples** in the relevant existing PERSONAL and ADMIN groups; mark all proposed labels/placeholders clearly; do not add behavior or close OQs.
- [x] **Step 3: Run the structural assertions** and the existing static checks for semantic landmarks, internal anchors, no external resources, and the existing boundary-contrast floor.
- [x] **Step 4: Render and inspect** desktop 1280×900 and mobile 390×844 viewport/full-page screenshots with existing Chrome; verify no document overflow and all six focusable links remain visible with keyboard focus.
- [x] **Step 5: Update evidence/status notes** with only the new rendered checks; keep owner review, zoom/text-scaling, bilingual/long-copy, and product behavior limitations explicit.
- [x] **Step 6: Run final verification**: static checks, screenshot dimensions, `git diff --check`, relevant-diff review, and `git status --short`; preserve all unrelated changes and do not stage/commit.
