// Current GRAB-9 reservation/Auth Admin contract, not the retired state RPC.
// Reversible test B ban/unban, approved for integration acceptance. Never replay
// an ambiguous Auth mutation. Keep request IDs in evidence for manual recovery.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, join } from "node:path";
import { randomUUID } from "node:crypto";

const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const spring = process.env.GMF_SPRING_URL || "http://127.0.0.1:4399";
if (url !== "https://bdhavbwmxbttymerizvx.supabase.co" || !key) throw Error("Wrong/missing approved target");
const users = JSON.parse(readFileSync(process.env.GMF_TEST_USERS_FILE, "utf8").replace(/^\uFEFF/, ""));
const evidence = resolve("docs/evidence/grab10-integration-2026-12-07");
mkdirSync(evidence, { recursive: true });
const results = [];
const lockId = randomUUID(), unlockId = randomUUID();
let lockAttempted = false, unlocked = false;
let admin, b;
function check(name, ok, status) {
  results.push({ name, ok: Boolean(ok), status });
  console.log(`${ok ? "PASS" : "FAIL"} ${name} (${status ?? ""})`);
}
function save() {
  writeFileSync(join(evidence, "locked-results.json"), JSON.stringify({
    checkedAt: new Date().toISOString(), lockId, unlockId, lockAttempted, unlocked,
    checks: results.length, failures: results.filter(r => !r.ok).length, results,
  }, null, 2));
}
async function login(who) {
  const res = await fetch(url + "/auth/v1/token?grant_type=password", {
    method: "POST", headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify(users[who]),
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) throw Error("Sign-in failed");
  return { token: body.access_token, id: body.user.id };
}
async function request(base, path, session, method = "GET", body) {
  const res = await fetch(base + path, {
    method, headers: { apikey: key, Authorization: `Bearer ${session.token}`, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const target = "20000000-0000-0000-0000-000000000001";
try {
  b = await login("b"); admin = await login("admin");
  const before = await request(spring, "/api/collections", b);
  check("B active collections baseline", before.status === 200 && Array.isArray(before.body), before.status);
  if (before.status !== 200) throw Error("Readiness failed");
  // Store intent before issuing any Auth side effect.
  lockAttempted = true; save();
  const lock = await request(spring, `/api/admin/accounts/${b.id}/operations`, admin, "POST",
    { requestId: lockId, action: "lock" });
  check("lock receipt complete", lock.status === 200 && lock.body?.status === "complete", lock.status);
  if (lock.body?.status !== "complete") throw Error("Lock not complete");
  const fixture = `GRAB-10 locked ${lockId}`;
  for (const [path, method, body] of [
    ["/api/collections", "GET"],
    ["/api/collections", "POST", { kind: "restaurant", name: fixture }],
    ["/api/random", "POST", { kind: "restaurant" }],
    ["/api/notifications", "GET"],
    ["/api/notifications/read-all", "POST"],
    ["/api/comments", "POST", { kind: "restaurant", targetId: target, body: fixture }],
  ]) {
    const r = await request(spring, path, b, method, body);
    check(`stale locked JWT ${method} ${path} denied`, [401, 403].includes(r.status), r.status);
  }
  for (const table of ["collections", "notifications"]) {
    const r = await request(url, `/rest/v1/${table}?select=id`, b);
    check(`locked Data API ${table} empty`, r.status === 200 && Array.isArray(r.body) && r.body.length === 0, r.status);
  }
  for (const [table, body] of [
    ["collections", { owner_id: b.id, kind: "restaurant", name: fixture }],
    ["comments", { author_id: b.id, target_kind: "restaurant", target_id: target, body: fixture }],
  ]) {
    const r = await request(url, `/rest/v1/${table}`, b, "POST", body);
    check(`locked Data API ${table} write denied`, [401, 403].includes(r.status), r.status);
  }
  const publicRead = await request(url, `/rest/v1/restaurants?id=eq.${target}&select=id`, b);
  check("locked JWT retains public catalog read", publicRead.status === 200 && publicRead.body?.length === 1, publicRead.status);
} catch {
  check("locked harness interrupted; inspect receipts", false);
} finally {
  if (lockAttempted && admin && b) {
    try {
      // GET-only reconciliation, never replay lock after response loss.
      const receipt = await request(spring, `/api/admin/account-operations/${lockId}`, admin);
      check("lock receipt readable", receipt.status === 200, receipt.status);
      if (receipt.body?.status === "complete") {
        const unlock = await request(spring, `/api/admin/accounts/${b.id}/operations`, admin, "POST",
          { requestId: unlockId, action: "unlock" });
        unlocked = unlock.status === 200 && unlock.body?.status === "complete";
        check("unlock receipt complete", unlocked, unlock.status);
        if (unlocked) {
          const after = await request(spring, "/api/collections", b);
          check("old JWT usable after unlock", after.status === 200 && Array.isArray(after.body), after.status);
          const again = await login("b");
          check("Auth login restored", Boolean(again.token));
        }
      } else {
        check("manual recovery required; no ambiguous Auth replay", false);
      }
    } catch {
      check("unlock/reconciliation interrupted; manual receipt recovery required", false);
    }
  }
  save();
}
process.exitCode = results.some(r => !r.ok) || !unlocked ? 1 : 0;
