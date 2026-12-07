// GRAB-10 integrated Cloud journey: real Supabase Auth + Data API through one
// Spring Boot + the collections/save/random domain, with A/B isolation.
// No browser. Creates only "GRAB-10 journey" collections and deletes them in
// finally. Never prints tokens, emails or passwords.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const file = process.env.GMF_TEST_USERS_FILE;
const spring = (process.env.GMF_SPRING_URL || "http://127.0.0.1:4280").replace(/\/$/, "");
if (!url || !key || !file) {
  console.error("Missing GMF_SUPABASE_URL, GMF_SUPABASE_PUBLISHABLE_KEY or GMF_TEST_USERS_FILE");
  process.exit(2);
}
const users = JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const PUBLIC_RESTAURANT = "20000000-0000-0000-0000-000000000001";
const run = randomUUID();
const results = [];
let failures = 0;
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail === undefined ? "" : ` (${JSON.stringify(detail)})`}`);
  if (!ok) failures += 1;
}
async function signIn(who) {
  const user = users[who];
  if (!user?.email || !user?.password) throw new Error(`Missing credentials for ${who}`);
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) throw new Error(`Sign-in failed for ${who}: ${body.error_description ?? body.msg ?? res.status}`);
  return { token: body.access_token, id: body.user.id };
}
function api(session) {
  return async (path, method = "GET", body) => {
    const res = await fetch(spring + path, {
      method,
      headers: { Authorization: `Bearer ${session.token}`, "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch { parsed = text; }
    return { status: res.status, body: parsed };
  };
}

const a = await signIn("a");
const b = await signIn("b");
const asA = api(a), asB = api(b);
let aCollection = null, bCollection = null;
let cleaned = false;
const fixtureNames = [`GRAB-10 journey A ${run}`, `GRAB-10 journey B ${run}`];
try {
  if (process.env.GMF_GRAB10_CROSS_MODULE === "1") {
    const guest = await fetch(spring + "/");
    check("guest public frontend SSR available", guest.status === 200 && (await guest.text()).includes('id="catalog-page"'), guest.status);
    for (const [path, method, body] of [
      ["/api/collections", "POST", { kind: "restaurant", name: "must-not-create" }],
      ["/api/comments", "POST", { kind: "restaurant", targetId: PUBLIC_RESTAURANT, body: "must-not-create" }],
      ["/api/random", "POST", { kind: "restaurant" }],
    ]) {
      const denied = await fetch(spring + path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      check(`guest ${path} denied`, [401, 403].includes(denied.status), denied.status);
    }
  }
  let r = await asA("/api/collections", "POST", { kind: "restaurant", name: `GRAB-10 journey A ${run}` });
  const aRow = Array.isArray(r.body) ? r.body[0] : r.body;
  check("A creates restaurant collection", r.status === 201 && Boolean(aRow?.id), r.status);
  aCollection = aRow?.id;
  r = await asB("/api/collections", "POST", { kind: "restaurant", name: `GRAB-10 journey B ${run}` });
  const bRow = Array.isArray(r.body) ? r.body[0] : r.body;
  check("B creates restaurant collection", r.status === 201 && Boolean(bRow?.id), r.status);
  bCollection = bRow?.id;

  r = await asA("/api/collections");
  const aList = Array.isArray(r.body) ? r.body : [];
  check("A lists own collection", r.status === 200 && aList.some(c => c.id === aCollection), r.status);
  check("A list excludes B collection", r.status === 200 && Array.isArray(r.body)
    && aList.some(c => c.id === aCollection) && !aList.some(c => c.id === bCollection), r.status);
  r = await asB("/api/collections");
  const bList = Array.isArray(r.body) ? r.body : [];
  check("B lists own collection", r.status === 200 && Array.isArray(r.body)
    && bList.some(c => c.id === bCollection), r.status);
  check("B list excludes A collection", r.status === 200 && Array.isArray(r.body)
    && bList.some(c => c.id === bCollection) && !bList.some(c => c.id === aCollection), r.status);

  r = await asB(`/api/collections/${aCollection}/items`);
  check("B cannot read A collection items", [401, 403, 404].includes(r.status), r.status);

  r = await asA(`/api/collections/${aCollection}/items`, "POST", { kind: "restaurant", targetId: PUBLIC_RESTAURANT });
  check("A saves public restaurant", r.status === 201 && r.body?.state === "saved", r.status);
  r = await asA(`/api/collections/${aCollection}/items`, "POST", { kind: "restaurant", targetId: PUBLIC_RESTAURANT });
  check("A duplicate save is a conflict", r.status === 409, r.status);

  r = await asA(`/api/collections/${aCollection}/items`);
  const items = Array.isArray(r.body) ? r.body : [];
  const saved = items.find(i => i.targetId === PUBLIC_RESTAURANT || i.target_id === PUBLIC_RESTAURANT);
  check("A reads saved item with availability", r.status === 200 && Boolean(saved) && saved.available === true, { status: r.status, items });
  for (const [caller, other, label] of [[asB, aCollection, "B→A"], [asA, bCollection, "A→B"]]) {
    for (const [path, method, body] of [
      [`/api/collections/${other}/items`, "GET"],
      [`/api/collections/${other}`, "PATCH", { name: "unauthorized rename" }],
      [`/api/collections/${other}`, "DELETE"],
      [`/api/collections/${other}/items`, "POST", { kind: "restaurant", targetId: PUBLIC_RESTAURANT }],
    ]) {
      r = await caller(path, method, body);
      check(`${label} cross-owner ${method} denied`, [401, 403, 404].includes(r.status), r.status);
    }
  }
  for (const [caller, id, name, label] of [[asA, aCollection, fixtureNames[0], "A"], [asB, bCollection, fixtureNames[1], "B"]]) {
    const after = await caller("/api/collections");
    check(`${label} collection unchanged after denied mutations`, after.status === 200
      && Array.isArray(after.body) && after.body.some(c => c.id === id && c.name === name), after.status);
  }

  r = await asA("/api/random", "POST", { kind: "restaurant", selected: [PUBLIC_RESTAURANT] });
  check("A random selected saved target", r.status === 200 && r.body?.state === "result"
    && r.body?.item?.targetId === PUBLIC_RESTAURANT, r.body);
  r = await asA("/api/random", "POST", { kind: "restaurant" });
  check("A random from all saved targets", r.status === 200 && r.body?.state === "result"
    && r.body?.item?.targetId === PUBLIC_RESTAURANT, r.body);
  r = await asA("/api/random", "POST", { kind: "restaurant", selected: [] });
  check("A random empty selection is explicit", r.status === 200 && r.body?.state === "empty", r.body);
  r = await asB("/api/random", "POST", { kind: "restaurant" });
  check("B random has no saved items", r.status === 200 && r.body?.state === "empty", r.body);
  r = await asB("/api/random", "POST", { kind: "restaurant", selected: [PUBLIC_RESTAURANT] });
  check("B cannot random an unsaved selected target", r.status === 200 && r.body?.state === "empty", r.body);
  if (process.env.GMF_GRAB10_CROSS_MODULE === "1") {
    const admin = await signIn("admin");
    const { communityJourney } = await import("./grab10-community-journey.mjs");
    await communityJourney({ a, b, admin, api, check, run, url, key, secret: process.env.GMF_SUPABASE_SECRET_KEY });
  }
} catch {
  // Do not print upstream bodies or retry a mutation after an ambiguous response.
  check("journey transport failure", false, "inspect receipts/fixture run; no mutation replay");
} finally {
  cleaned = true;
  for (const [caller, knownId, name] of [[asA, aCollection, fixtureNames[0]], [asB, bCollection, fixtureNames[1]]]) {
    try {
      // Read-back recovers a committed create even when its response was lost.
      const listed = await caller("/api/collections");
      if (listed.status !== 200 || !Array.isArray(listed.body)) throw new Error("cleanup list failed");
      const ids = new Set(listed.body.filter(row => row.name === name).map(row => row.id));
      if (knownId) ids.add(knownId);
      for (const id of ids) {
        const deleted = await caller(`/api/collections/${id}`, "DELETE");
        const ok = [204, 404].includes(deleted.status);
        check("cleanup fixture DELETE accepted", ok, deleted.status);
        if (!ok) cleaned = false;
      }
      const after = await caller("/api/collections");
      const absent = after.status === 200 && Array.isArray(after.body)
        && !after.body.some(row => row.name === name || ids.has(row.id));
      check("cleanup fixture absent on read-back", absent, after.status);
      if (!absent) cleaned = false;
    } catch {
      cleaned = false;
      check("cleanup fixture transport failure", false, "manual exact-run reconciliation required");
    }
  }
}

// Any interrupted journey may have an unresolved non-collection side effect.
// Prefer "not verified" to a false all-resources-clean claim.
cleaned = cleaned && !results.some(r => !r.ok && (/cleanup/i.test(r.name) || r.name === "journey transport failure"));
const evidence = resolve("docs/evidence/grab10-integration-2026-12-07");
mkdirSync(evidence, { recursive: true });
writeFileSync(join(evidence, "cloud-journey-results.json"), JSON.stringify({
  scope: process.env.GMF_GRAB10_CROSS_MODULE === "1"
    ? "Cloud through frontend proxy + Spring: guest, A/B save/random, comment/reply, Realtime, read, admin moderation"
    : "Cloud Auth/Data API via one Spring Boot: A/B collections, save, random",
  checkedAt: new Date().toISOString(), run, cleaned, checks: results.length, failures, results,
}, null, 2));
console.log(JSON.stringify({ checks: results.length, failures, cleaned }));
if (failures) process.exitCode = 1;
