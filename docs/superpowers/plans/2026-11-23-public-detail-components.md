# Public Detail Components Implementation Plan

> Bổ sung quản trị 2026-11-28: áp dụng [phân vai skills](../../../AGENTS.md#skill-workflow)
> khi tiếp tục/sửa công việc. Không đổi phạm vi/kết quả lịch sử và không xác nhận
> hồi tố CLI, detector hoặc Spec Kit đã chạy thành công.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add testable SSR-friendly restaurant and dish detail presentation components without routes, runtime data, or persistence.

**Architecture:** Export two semantic React components from `frontend/src/catalog/CatalogDetails.tsx`. Components receive already localized presentation data and navigation/map URLs via typed props; they do not fetch, validate Catalog availability, or choose routes/providers. Extend the existing CSS stylesheet with responsive rules.

**Tech Stack:** React 19, TypeScript 5.9.3, CSS, Vitest 5.1.1, React Testing Library 16.3.3; no new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-23-public-detail-components-design.md`

## Global Constraints

- Use test-local fixtures only; no production restaurant/dish content, fetch, route resolver, persistence, or new dependency.
- Do not select URL/canonical/locale routing, API/Data API/RPC, Supabase, Auth, map provider/quota, or content publishing.
- Restaurant media is optional; when present it must carry `src`, localized `alt`, and visible `credit`; do not synthesize/assume a real image.
- Map is optional and caller-supplied as prevalidated embed/Maps URLs; do not accept raw iframe HTML or select a provider.
- A dish price is optional and must render alongside an explicit localized demo label; do not add ratings, opening hours, phone, booking, or ordering.
- Do not add save/comment/admin/delete interactions or claim visual-baseline, viewport, contrast, or product acceptance.
- Do not commit, stage, publish, or write Cloud/Jira.

## Review Focus

- Absent media/map/dish list/price: omit optional regions instead of fabricating content — component tests.
- Long localized names, addresses, descriptions and labels: wrap/reflow without fixed-width overflow — responsive CSS and static review; browser acceptance remains pending.
- Dish-parent relation: render only the supplied parent name and href, never derive a route — component test.
- Map/media markup: use iframe title and image alt/credit; do not accept raw iframe HTML — component tests.
- SSR: visible detail content must be present in static markup without client JavaScript — SSR tests for both components.

---

### Task 1: Restaurant detail component

**Files:**
- Create: `frontend/src/catalog/CatalogDetails.tsx`
- Create: `frontend/src/catalog/CatalogDetails.test.tsx`
- Modify: `frontend/src/styles.css`

**Interfaces:**
- Produces `RestaurantDetail({ restaurant }: { restaurant: RestaurantDetailData })`.
- `RestaurantDetailData`: `name: string`, `area: string`, optional `address` and `description`, optional `media: { src: string; alt: string; credit: string }`, optional `map: { embedUrl: string; mapsUrl: string; frameTitle: string; heading: string; linkLabel: string }`, optional `dishes: { heading: string; items: readonly { id: string; name: string; href: string }[] }`.
- Renders one `<main>` with one page `<h1>`; render address as `<address>`, optional media as `<figure>` with visible credit, map as titled `<iframe>` plus native Maps link, and nonempty dishes as heading/list/native links. Omit absent optional content and empty dish lists.

- [x] **Step 1: Write failing component tests** for semantic restaurant identity/address, dish links, media alt+credit, optional titled map+link, omitted absent media/map/empty dishes, and SSR content.
- [x] **Step 2: Run** `npm test -- --reporter=verbose src/catalog/CatalogDetails.test.tsx`; expected failure because `CatalogDetails.tsx` does not yet export `RestaurantDetail`; observed unresolved import.
- [x] **Step 3: Implement** `RestaurantDetailData` and `RestaurantDetail` in `CatalogDetails.tsx`; add responsive restaurant-detail, media, map, and dish-list styles using existing CSS variables.
- [x] **Step 4: Run** `npm test -- --reporter=verbose src/catalog/CatalogDetails.test.tsx`; 5 tests pass.

### Task 2: Dish detail component

**Files:**
- Modify: `frontend/src/catalog/CatalogDetails.tsx`
- Modify: `frontend/src/catalog/CatalogDetails.test.tsx`
- Modify: `frontend/src/styles.css`

**Interfaces:**
- Produces `DishDetail({ dish }: { dish: DishDetailData })`.
- `DishDetailData`: `name: string`, optional `description`, required `parentRestaurant: { name: string; href: string; label: string }`, optional `price: { formattedValue: string; demoLabel: string }`.
- Renders one `<main>` with one `<h1>`, optional description, a native parent link using the supplied href, and optional price text adjacent to its explicit demo label. No route generation or fabricated fallback copy.

- [x] **Step 1: Write failing tests** for dish name/description, supplied parent label/name/href, explicit demo price label, omitted price, and SSR content.
- [x] **Step 2: Run** `npm test -- --reporter=verbose src/catalog/CatalogDetails.test.tsx`; expected failure because `DishDetail` is not exported; observed four missing-export failures.
- [x] **Step 3: Implement** `DishDetailData` and `DishDetail`; add responsive dish-detail styles with long text wrapping.
- [x] **Step 4: Run** the detail test file; 9 tests pass across restaurant and dish components.
- [x] **Step 5: Run full verification** from `frontend/`: `npm test -- --reporter=verbose` (15/15), `npm run build` (TypeScript/client/SSR pass), `npm audit --audit-level=moderate` (0 vulnerabilities); `git diff --check` passes (line-ending warnings only).

**Stop boundary:** Do not wire either component into `App`, create routes, add runtime fixtures, or claim GRAB-6 completion. Browser screenshot/viewport overflow and contrast evidence remain unavailable; visual baseline stays unapproved.

**Progress/evidence:** `RestaurantDetail` and `DishDetail` remain standalone presentation
components; fixtures exist only in tests. No route/API/data/Auth/map provider was added.
Component tests include SSR markup, semantic relations, optional content and supplied links.

**Final review:** independent reviewer found no Critical/Important issues. Minor deferred:
negative tests could assert absence of optional wrapper elements as well as their contents;
current implementation omits the wrappers. Browser viewport/zoom/contrast remain unverified.
