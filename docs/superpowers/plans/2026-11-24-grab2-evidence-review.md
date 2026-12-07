# GRAB-2 Evidence Review Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** Use `executing-plans` to complete this read-only review task-by-task. No Jira writes or product implementation.

**Goal:** Reconcile GRAB-2's static render evidence against the approved wireframe, PRD acceptance, and the Jira acceptance already recorded, then document only verified evidence and remaining owner-review gaps.

**Architecture:** Audit the approved source documents, current atlas, screenshots, and existing evidence README. Use local static checks against current files. Record findings in the existing GRAB-2 progress sections, not a duplicate spec.

**Tech Stack:** Markdown, Python standard library, existing Chrome/Node only if an additional local render check is required.

**Spec:** `docs/superpowers/specs/2026-11-23-grab2-wireframes.md`; render constraints: `docs/superpowers/specs/2026-11-23-grab2-wireframe-render-design.md`; acceptance: `docs/PRD.md`, `docs/APP-FLOWS.md`, Jira acceptance observed in the prior task context.

## Global Constraints

- Do not change product requirements, UI decisions, visual baseline, OQs, Jira, or Cloud.
- Do not claim GRAB-2 Done; preserve owner review as an explicit gate.
- Keep all existing dirty/untracked work intact; do not stage/commit/push.
- Separate static document/render checks from actual product, API/Auth/RLS/service, and migration verification.
- No package/tool installation or Atlassian Artifact upload.

## Review Focus

- Coverage of every approved public, personal, community, notification, and admin screen/state.
- Correct traceability to REQ IDs and no accidental promotion of proposals/TBD to decisions.
- Responsive render evidence does not imply mobile usability beyond tested viewport/layout conditions.
- Keyboard and contrast evidence accurately state what was actually tested, including navigation overflow and boundary contrast.
- Consistency between evidence README, source wireframe checklists, DECISIONS, and B1 status.

---

### Task 1: Reconcile the artifact and its claims

**Files:**
- Read: `docs/PRD.md`, `docs/APP-FLOWS.md`, `docs/DECISIONS.md`
- Read: `docs/superpowers/specs/2026-11-23-grab2-wireframes.md`
- Read: `docs/evidence/grab2-wireframe-render-2026-11-23/index.html`
- Read: `docs/evidence/grab2-wireframe-render-2026-11-23/README.md`
- Modify only if needed within approved static-render scope: `docs/evidence/grab2-wireframe-render-2026-11-23/index.html`
- Modify only if needed: `docs/evidence/grab2-wireframe-render-2026-11-23/README.md`

**Interfaces:**
- Consumes: approved wireframe source, PRD requirements, existing static screenshots and recorded browser observations.
- Produces: a requirement-to-artifact/evidence matrix and internally consistent scope statements.

- [x] Compare each traceability row in the source wireframe to the atlas sections and identify missing/partial coverage without inventing new screens; record the matrix in the evidence README.
- [x] Verify evidence claims against existing records; correct contradictions such as “all five Tab links” versus “first Tab only.”
- [x] Rerun HTML structure/screenshot dimension, responsive sweep, keyboard navigation, and contrast checks; fix atlas-only issues found within approved scope and recapture if necessary.
- [x] Record gaps: owner visual review, proposal/TBD disposition, edge cases, bilingual/long-content, zoom, and any untested contrast boundaries.

### Task 2: Update progress at the source of truth

**Files:**
- Modify: `docs/DECISIONS.md` GRAB-2 progress section
- Historical plan only; use current `docs/DECISIONS.md` and Jira instead of the retired baseline ledger.

**Interfaces:**
- Consumes: verified matrix from Task 1.
- Produces: concise consistent status with evidence paths and explicit blockers.

- [x] Mark only evidence-supported checks complete; keep owner review and any unrun checks open.
- [x] Ensure both documents state Jira unchanged and GRAB-2 is not proposed Done.
- [x] Run `git diff --check`, inspect only relevant diffs, and check `git status --short` to ensure pre-existing work is preserved.
