# GRAB-2 Wireframes Implementation Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Produce a review-ready, low-fidelity wireframe document for the confirmed GrabMeFood user flows without turning proposals or open questions into product decisions.

**Architecture:** Keep all deliverables in one Markdown document beside the approved design spec. Organize by actor/flow and show desktop/mobile text wireframes, key states, requirement traceability, and explicit decision labels. Cross-reference source docs rather than duplicating their business rules.

**Tech Stack:** Markdown and ASCII/text wireframes only; no app code, packages, visual assets, or external tools.

**Spec:** `docs/superpowers/specs/2026-11-23-grab2-wireframes-design.md`

## Global Constraints

- Sources of truth are `docs/PRD.md`, `docs/DOMAIN.md`, `docs/APP-FLOWS.md`, `docs/DECISIONS.md`; `DESIGN.md` remains a candidate visual reference.
- Use labels `ĐÃ XÁC NHẬN`, `ĐỀ XUẤT CHỜ DUYỆT`, and `OPEN QUESTION/TBD`.
- Do not decide URL/localization policy, map provider, account linking, collection rules, random selection details, notification fallback, input limits, admin bootstrap, or cleanup/retention semantics.
- No app code/routes/API/Auth/data, product changes, Jira/Cloud writes, stage/commit/push, or GRAB-2 Done claim.
- Preserve pre-existing dirty/untracked work.

## Review Focus

- A wireframe must not imply an unapproved business behavior; annotate each such point inline as proposed or open.
- Mobile layouts must preserve the same confirmed actions as desktop; show reflow rather than invent mobile-only functionality.
- Pending/error states must not falsely claim that a comment, delete, notification, or cross-service cleanup succeeded.
- Demo content and image placeholders must not imply real verified restaurant facts or unauthorized assets.
- Private/admin screens must distinguish access denied/unauthenticated states without suggesting UI hiding is authorization.

---

### Task 1: Create the wireframe review document

**Files:**
- Create: `docs/superpowers/specs/2026-11-23-grab2-wireframes.md`

**Interfaces:**
- Consumes: approved design spec and the four source documents above.
- Produces: one review artifact organized into overview/navigation, public discovery/details/editorial, account/collection/random, comments/notifications, administration, and a decision checklist.

- [x] **Step 1: Draft the navigation map and screen inventory**
  Include public discovery → restaurant → dish, editorial article/selection, account entry points, saved/collection/random, comments/notifications, and admin. Trace each group to existing REQ IDs; do not add routes or menu decisions as confirmed.

- [x] **Step 2: Add desktop and mobile text wireframes by screen group**
  Show hierarchy and reflow using neutral boxes/placeholders. Mark viewport sizes as illustration candidates from DESIGN, not acceptance criteria. Do not specify final color, imagery, typography, or copy.

- [x] **Step 3: Add required states and decision annotations**
  Cover the loading/empty/error/unavailable states in APP-FLOWS; include relevant state handling for auth, saving/random, comments, notifications and admin progress. Link unresolved behavior to its OQ ID where available; label new presentation choices as proposals.

- [x] **Step 4: Add traceability and review checklist**
  Provide a compact index mapping wireframe groups to requirement IDs and status labels. End with questions requiring owner review, without selecting answers.

- [x] **Step 5: Self-review against spec and sources**
  Verify all in-scope flows have wireframes, all required labels are used consistently, no out-of-scope features appear, and the artifact does not claim test evidence or acceptance.

- [x] **Step 6: Verify document links and diff hygiene**
  Run a local Markdown-link check if an existing repo script supports it; otherwise manually check relative links. Run `git diff --check` and inspect status/diff, preserving unrelated work and making no staged changes.
