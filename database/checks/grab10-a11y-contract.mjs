// Shared pure assertions used by the rendered-browser harness.
export function fieldHasLabel(el) {
  const refs = (el.getAttribute("aria-labelledby") || "").trim().split(/\s+/).filter(Boolean);
  const referenced = refs.length > 0 && refs.every(id => el.ownerDocument.getElementById(id)?.textContent.trim());
  return Boolean(el.getAttribute("aria-label")?.trim() || referenced
    || el.closest("label")?.textContent.trim()
    || (el.id && [...el.ownerDocument.querySelectorAll("label")].some(l => l.htmlFor === el.id && l.textContent.trim())));
}
export function routeMatches(expected, actual, page) {
  if (!page || expected !== actual) return false;
  const kind = expected === "/khong-ton-tai" ? "missing"
    : expected === "/" ? "discovery"
    : /^\/quan\/[^/]+\/mon\/[^/]+$/.test(expected) ? "dish"
    : /^\/quan\/[^/]+$/.test(expected) ? "restaurant"
    : expected.startsWith("/bai-viet/") ? "article"
    : expected.startsWith("/tuyen-chon/") ? "selection" : "private";
  return page.kind === kind && page.status === (kind === "missing" ? 404 : 200);
}
export function hasHeadingSkip(levels) {
  let prev = 0;
  for (const level of levels) {
    if (prev && level > prev + 1) return true;
    prev = level;
  }
  return false;
}
