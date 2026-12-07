# Editorial Content Components — Design Brief

> **Status: OWNER APPROVED FOR COMPONENT IMPLEMENTATION ONLY.** Approval does not
> approve routes, API/data access, Markdown parsing, content publication, or visual baseline.

## Goal

Continue the independent Catalog public-read UI slice with article and curated-selection
presentation components. They can render through the existing React/Vite SSR path but
will not be wired to a route, API, Supabase, or production content.

Supports `REQ-CNT-01`, relevant content parts of `REQ-CNT-02/03`, and the approved
public flow in `docs/APP-FLOWS.md` §2. This does not complete those requirements or GRAB-6.

## Proposed direction

- Preserve the approved editorial guide visual language in `DESIGN.md`; article is a
  **Read** surface with a readable text measure, while a selection is a scannable list
  of supplied links. Do not introduce a new brand treatment.
- Add an article component receiving title, optional summary, ordered display paragraphs,
  and optional media with source credit and localized alt text.
- Add a selection component receiving title, optional introduction, and ordered items
  with title, optional short description, and caller-supplied href.
- The view models are presentation contracts only, not database/API DTOs. All text is
  already localized by the caller; no locale selection/fallback is implemented.
- Use only test-local fixtures. If media is absent, omit the media region; do not make
  synthetic or real-looking images.
- Render supplied article paragraph strings as escaped text in normal React markup.
  No raw HTML, `dangerouslySetInnerHTML`, Markdown parser, or new dependency is included.
  Adapting the proposed persisted Markdown body to display paragraphs remains a separate
  content-rendering decision.
- Selection item order and hrefs are displayed exactly as supplied. The component does
  not rank items, generate routes, check Catalog availability, or render unavailable
  content from hidden/deleted records.
- Do not add author/date metadata, ratings, comments, share SDKs, like/newsletter actions,
  admin controls, or fabricated empty-state copy.

## Accessibility and responsive behavior

- One page-level `h1`; article body uses readable paragraph markup; selection links use
  native anchors and meaningful visible text.
- Optional image uses localized alt text and a visible provenance credit.
- Long Vietnamese/English titles and descriptions wrap. Article text is constrained to
  the existing proposed 65–75 character reading measure; selection list reflows without
  horizontal overflow.
- No contrast or viewport acceptance claim without rendered browser evidence.

## Out of scope / still open

- Route, URL/locale/canonical/SEO/OG metadata and server-side route resolution
  (DECISIONS OQ-02; `docs/API.md` §5; `docs/TRD.md` §5).
- Catalog API/Data API/RPC, hidden/deleted availability enforcement (GATE-01), real
  content, Markdown rendering, media sourcing/upload/provenance validation, and admin
  publication workflows.
- Final bilingual copy/fallback policy and empty-state content.
- Browser screenshot, 320px/390px/desktop overflow, zoom, and contrast review.

## Verification target if approved

- Component tests use only test-local fixtures and assert semantic headings, ordered
  paragraph/item output, exact supplied hrefs, media alt/credit, absent optional media,
  and escaped text rather than interpreted raw HTML.
- SSR tests prove article/selection content appears in static markup.
- Local frontend test/build only. No runtime Data API, Auth/RLS, service, Cloud, migration,
  or content publication acceptance is implied.

## Owner decision requested

Approve or revise the component-only boundary above before implementation.
Implementation plan: `docs/superpowers/plans/2026-11-23-editorial-content-components.md`.
