# Homepage UI Review — Design Brief

> **Status: OWNER APPROVED FOR REVIEW AND IN-SCOPE FIXES ONLY.** This does not
> approve new routes, runtime data, dependencies, deployment, or GRAB-2 completion.

## Intent

Review the currently rendered public homepage at `/` to produce concrete visual,
responsive, keyboard/focus, and contrast evidence for the existing UI direction.
Fix only observable issues that can be corrected without changing approved product
scope or visual direction.

## Scope

- Target only the existing SSR homepage: header/navigation, discovery/search and
  empty state, editorial feature as currently rendered, and footer.
- Use browser/tooling already present in the environment; do not install packages,
  browser binaries, extensions, or external tools.
- Review at the existing DESIGN.md proposed widths (1280px, 1440px, 390px),
  keyboard navigation/focus visibility, long text/overflow, and actual color contrast.
- Capture or record evidence only through approved local means; do not expose personal
  data or secrets.
- If a browser cannot be used, stop visual claims and report the exact blocker.

## Non-goals

- No routing, locale policy, SEO/OG, Markdown, API, Supabase, backend, or runtime data.
- Do not review unmounted detail/article/selection components as rendered pages.
- Do not change brand, palette direction, copy meaning, or add product functionality.
- Do not install automation dependencies or claim GRAB-2/visual-baseline acceptance.
- No stage/commit, Jira, Cloud, deploy, or release actions.

## Approaches

1. Static DOM/CSS inspection only: low risk, but does not provide viewport/browser evidence.
2. Run the existing local app and inspect it in an already available browser, including
   responsive, keyboard/focus, and contrast checks. This is the approved approach because
   it directly addresses the missing visual evidence without changing the toolchain.
3. Add browser automation tooling: repeatable, but outside this approval because it adds
   dependencies/tools.

## Exit evidence

Record exact URL/target, browser availability/version if observable, viewport sizes,
keyboard steps, measured contrast pairs/method, screenshots or explicit absence, issues
found, fixes (if any), verification, and remaining gaps. Evidence is local only and does
not establish public runtime, content routes, data/auth, or full GRAB-2 completion.
