# Homepage UI Review Implementation Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** Use `executing-plans` task-by-task after owner reviews and approves this plan.

**Goal:** Produce browser-backed responsive, keyboard/focus, and contrast evidence for
the currently rendered homepage, and correct only proven issues within the approved
visual direction.

**Architecture:** Review the existing SSR homepage in an already available local browser.
Keep evidence distinct from implementation verification; any code fix must have a failing
regression test first and remain within existing approved design direction.

**Tech Stack:** Existing React + TypeScript + Vite SSR app and only browser/tooling already
available locally; no added dependencies.

**Spec:** `docs/superpowers/specs/2026-11-23-homepage-ui-review-design.md`

## Global Constraints

- Review only the existing SSR homepage at `/`.
- Use browser/tooling already present; no installs, added dependencies, or external tools.
- Target widths: 1280px, 1440px, and 390px; keyboard/focus, long text/overflow, actual contrast.
- If no browser is available, stop visual claims and report the exact blocker.
- No route, locale policy, SEO/OG, Markdown, API, Supabase, backend, runtime data, or new copy/features.
- Unmounted detail/article/selection components are not rendered-page evidence.
- No brand/palette direction changes, stage/commit, Jira/Cloud writes, deploy, or release.

## Review Focus

- Browser or server unavailable: stop before visual claims — record exact failed command/capability.
- 390px narrow viewport: no horizontal overflow or clipped controls — viewport inspection.
- 1280px/1440px wide view: hierarchy and measure remain usable — viewport inspection.
- Keyboard-only traversal: logical order and visible unobscured focus — record steps and outcomes.
- Low-contrast visible text/control: measure actual rendered color pair against applicable threshold — record pair, method, result.
- Long localized-like strings/digit runs: wrapping does not break layout — inspect with existing UI copy; do not add product copy.

## Tasks

### Task 1: Establish browser and target evidence

**Files:** No code changes. Possible progress record in `DESIGN.md` and `docs/DECISIONS.md` only after review.

- [x] Inspect existing project scripts and locally available browser tooling without installing.
- [x] Start the existing production SSR app at `PORT=4174` as a local process; `GET /` returns HTTP 200 and expected SSR heading.
- [x] Confirm target `http://127.0.0.1:4174/`, Chrome 157.0.8103.79; no dependency or browser tool was installed.
- [x] Conditional stop path not applicable: browser and app were available; no blocker path taken.

### Task 2: Review and fix only observable in-scope issues

**Files:** Only files directly necessary for a proven in-scope fix; test first. Documentation
evidence updates in `DESIGN.md` and `docs/DECISIONS.md`.

- [x] Inspect 1280px, 1440px, and 390px widths; check horizontal overflow, hierarchy,
  wrapping, and controls.
- [x] Use CDP keyboard Tab events; inspect focus order, visibility, and whether focus
  is obscured.
- [x] Measure actual foreground/background contrast for visible text and meaningful
  controls against applicable web thresholds; record method and pairs.
- [x] Capture local screenshots/evidence in `docs/evidence/homepage-ui-review-2026-11-23/`.
- [x] Map the search-control boundary issue to existing accessibility direction and fix without changing product behavior, approved direction, or unresolved copy.
- [x] Add a contrast regression test; observe the 1.51:1 failure, change border to #7b8b80, then rerun focused test and suite successfully.
- [x] Inspect existing Vietnamese UI copy and area options at each viewport; no synthetic long-string/digit fixture added, and no current-copy overflow observed.

### Task 3: Verify and report

**Files:** `DESIGN.md`, `docs/DECISIONS.md`, and any in-scope fix/test files from Task 2.

- [x] Run frontend tests (29/29) and build (TypeScript/client/SSR pass) after the CSS change; no implication beyond these checks.
- [x] Run `git diff --check`; inspect diff and Git status, preserving all prior work.
- [x] Update progress in `DESIGN.md` and `docs/DECISIONS.md` with exact evidence
  and limitations; do not mark visual baseline or GRAB-2 complete.
- [x] Report current progress by B1/Jira milestones and blockers, keeping frontend evidence
  separate from service, Data API/Auth/RLS, migration, and release evidence.

## Stop boundary

Do not wire detail/article/selection components into routes; decide locale/SEO/Markdown;
add fixtures as runtime content; install browser automation; change palette/brand; or
perform Cloud/Jira/release operations.

## Observed evidence

- `GET http://127.0.0.1:4174/`: HTTP 200; Chrome 157.0.8103.79 headless, CDP viewport emulation.
- Viewports 1280×900, 1440×1000, 390×844: document width equals client viewport; no horizontal overflow.
- Keyboard Tab traversed home link, nav links, search input, area select, and editorial link; controls/links showed 3px solid focus outline and targets remained within viewport in the recorded pass.
- WCAG relative-luminance calculation on computed styles: sampled text 5.53:1–16.2:1, placeholder 6.02:1. Search-control border was 1.51:1 against white; after fix #7b8b80 is 3.59:1.
- Screenshots: `docs/evidence/homepage-ui-review-2026-11-23/`.
- Verification after code change: frontend 29/29 tests and TypeScript/client/SSR build pass; audit 0 vulnerabilities.
- Limitations: headless emulation only; not real-device/manual browser, 200% zoom, full-page content, other routes, runtime data, or full GRAB-2 acceptance.

## Self-review

- Scope coverage: the approved review outcomes (rendered target, responsive widths,
  keyboard/focus, contrast, evidence, conservative fixes, limitations) are represented in
  Tasks 1–3. No other page is implied.
- Test strategy: this is primarily an evidence/review task, not feature work. Any code fix
  must introduce a failing regression test before implementation.
- Unresolved browser availability is a stop condition, not permission to install tools.
