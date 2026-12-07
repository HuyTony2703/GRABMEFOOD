# Public Detail Components — Design Brief

> **Status: OWNER APPROVED FOR COMPONENT IMPLEMENTATION ONLY.** Approval does not
> approve route, API, map provider, content publication, visual baseline, or runtime data decisions.

## Goal

Prepare the next independent Catalog UI slice: presentational restaurant and dish
detail components that can render through the existing React/Vite SSR path, without
connecting routes, APIs, Supabase, Auth, or production content.

This supports the approved flows in `docs/APP-FLOWS.md` §2 and the public detail
requirements in `docs/PRD.md` (REQ-EXP-01, REQ-EXP-04, REQ-CNT-02/03, REQ-UX-01/02/03)
without claiming those requirements are complete.

## Proposed direction

- Keep the current editorial guide visual language from `DESIGN.md`; detail pages
  are **Read** surfaces, not a marketplace or dashboard.
- Add two data-in / markup-out components: a restaurant detail and a dish detail.
  Components receive explicit, typed view models and link destinations through props.
- Use only test-local fixtures. No production restaurant/dish fixtures, fetch, route
  resolver, persistence, or new dependencies.
- Render no real or synthetic restaurant imagery by default. If an image is supplied,
  its source/rights and localized alt text must be explicit; otherwise omit the media
  region rather than imply a real photograph.
- A restaurant page can present its name, area/address, description, optional media,
  optional validated map embed/link, and its dishes. A dish page can present its name,
  description, optional demo price, and parent-restaurant identity/link.
- Show price as demo-only whenever present; do not imply verified/current commercial
  pricing. Do not add hours, phone, ratings, badges, booking, or ordering.
- Map rendering is conditional on caller-supplied, prevalidated embed and Maps URLs.
  No provider is selected here; do not accept raw iframe HTML. Without map props, omit
  the map region. Route/canonical/locale policy remains open.
- Avoid fake save/comment interactions. Those flows belong to later milestones and
  require their own contracts and authorization.

## Accessibility and responsive behavior

- One page-level `h1`; sections use sequential headings. Use native anchors for supplied
  destinations, meaningful localized image alt text, and a descriptive `title` for any
  iframe.
- Long Vietnamese/English names, addresses, and descriptions wrap without horizontal
  overflow. At narrow widths content reflows to one column; desktop uses a readable
  content measure and clear editorial hierarchy.
- Do not assert contrast or viewport acceptance without rendered browser evidence.

## Proposed component boundary

The component boundary should be presentational and framework-native. Exact TypeScript
types are to be finalized in the implementation plan after owner approval. Candidate
view-model fields are limited to the approved concepts above; they are not a schema,
API DTO, or persistence contract.

## Out of scope / still open

- URL shape, locale routing, canonical/hreflang, status codes, sitemap/robots, and
  server-side route resolution (DECISIONS OQ-02; `docs/API.md` §5; `docs/TRD.md` §5).
- Catalog API/Data API/RPC and availability enforcement (GATE-01); real content/data,
  image sourcing/upload, or map-provider/quota selection (OQ-03 and relevant Catalog decisions).
- Authentication, save actions, comments, admin, and delete/hidden lifecycle UI.
- Final copy, localization fallback, asset rights/provenance, visual-baseline acceptance,
  and browser/contrast verification.

## Verification target if approved

- Component tests exercise real semantic markup using test-only fixtures: restaurant-to-dish
  association, supplied parent link, optional map, optional demo price, image alt handling,
  and omission of absent media/map/price without fabricated content.
- SSR test proves the detail content is in initial HTML.
- Frontend tests/build remain local only. No Data API, Auth/RLS, service, Cloud, or migration
  acceptance is implied.

## Owner decision requested

Approve or revise this component-only boundary and content presentation before implementation.
Implementation plan: `docs/superpowers/plans/2026-11-23-public-detail-components.md`.
