import { test } from "node:test";
import assert from "node:assert/strict";
import { routeMatches, hasHeadingSkip, fieldHasLabel } from "./grab10-a11y-contract.mjs";
import { createRequire } from "node:module";
const { JSDOM } = createRequire(new URL("../../frontend/package.json", import.meta.url))("jsdom");

test("503 with a title and h1 cannot satisfy the expected restaurant route", () => {
  assert.equal(routeMatches("/quan/r", "/quan/r", { kind: "unavailable", status: 503 }), false);
});
test("a stale document cannot satisfy a newly navigated route", () => {
  assert.equal(routeMatches("/quan/r", "/", { kind: "restaurant", status: 200 }), false);
});
test("expected 404 and guest private entry are distinct valid route states", () => {
  assert.equal(routeMatches("/khong-ton-tai", "/khong-ton-tai", { kind: "missing", status: 404 }), true);
  assert.equal(routeMatches("/tai-khoan", "/tai-khoan", { kind: "private", status: 200 }), true);
  assert.equal(routeMatches("/quan/r", "/quan/r", { kind: "not-found", status: 404 }), false);
});
test("heading skip after returning to a lower heading is still detected", () => {
  assert.equal(hasHeadingSkip([1, 2, 3, 2, 4]), true);
  assert.equal(hasHeadingSkip([1, 2, 3, 2, 3]), false);
});
test("aria-labelledby requires a reference to non-empty text, not merely an attribute", () => {
  const dom = new JSDOM('<input aria-labelledby="absent"><span id="empty"></span><input aria-labelledby="empty"><span id="valid">Name</span><input aria-labelledby="valid">');
  const inputs = [...dom.window.document.querySelectorAll("input")];
  assert.deepEqual(inputs.map(fieldHasLabel), [false, false, true]);
});
