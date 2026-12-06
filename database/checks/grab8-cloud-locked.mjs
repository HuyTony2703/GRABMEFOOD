// Cloud locked-token acceptance for GRAB-8. B signs in first, then the admin
// locks B through the real RPC; B's existing token must stop reading
// notifications and writing comments. B is unlocked in `finally`.
//
// Usage:
//   $env:GMF_SPRING_URL="http://127.0.0.1:4280"
//   node database/checks/grab8-cloud-locked.mjs
//
// Does not print tokens or emails. Reversible: only B's is_locked flag changes,
// and the script restores it.

import fs from "node:fs";

const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const file = process.env.GMF_TEST_USERS_FILE;
const spring = (process.env.GMF_SPRING_URL || "http://127.0.0.1:4280").replace(/\/$/, "");
if (!url || !key || !file) {
  console.error("Missing GMF_SUPABASE_URL, GMF_SUPABASE_PUBLISHABLE_KEY or GMF_TEST_USERS_FILE");
  process.exit(2);
}

const users = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const PUBLIC_RESTAURANT = "20000000-0000-0000-0000-000000000001";

let failures = 0;
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failures += 1;
}

async function signIn(who) {
  const user = users[who];
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) throw new Error(`Sign-in failed for ${who}: ${body.error_description ?? body.msg ?? res.status}`);
  return { token: body.access_token, id: body.user.id };
}

function springCall(session) {
  return async function call(path, init = {}) {
    const res = await fetch(spring + path, {
      ...init,
      headers: { Authorization: `Bearer ${session.token}`, "content-type": "application/json" },
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { status: res.status, body };
  };
}

function dataApi(session) {
  return async function call(path, init = {}) {
    const res = await fetch(`${url}/rest/v1${path}`, {
      ...init,
      headers: {
        apikey: key,
        Authorization: `Bearer ${session.token}`,
        "content-type": "application/json",
        ...(init.headers ?? {}),
      },
    });
    const text = await res.text();
    let body = null;
    try { body = text ? JSON.parse(text) : null; } catch { body = text; }
    return { status: res.status, body };
  };
}

const b = await signIn("b");
const admin = await signIn("admin");
const asB = springCall(b);
const asBData = dataApi(b);

const baselineA = await asB("/api/notifications");
check("B reads notifications while active", baselineA.status === 200, `${baselineA.status}`);

let locked = false;
try {
  const lock = await fetch(`${url}/rest/v1/rpc/admin_set_account_state`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${admin.token}`, "content-type": "application/json" },
    body: JSON.stringify({ p_target_user: b.id, p_make_locked: true, p_make_admin: false }),
  });
  check("Admin locks B", lock.status === 200 || lock.status === 204, `${lock.status}`);
  locked = true;

  const blockedRead = await asB("/api/notifications");
  check("Locked B denied by Spring", blockedRead.status === 401 || blockedRead.status === 403, `${blockedRead.status}`);

  const blockedWrite = await asB("/api/comments", {
    method: "POST",
    body: JSON.stringify({ kind: "restaurant", targetId: PUBLIC_RESTAURANT, body: "GRAB-8 locked write" }),
  });
  check("Locked B cannot write through Spring", blockedWrite.status === 401 || blockedWrite.status === 403, `${blockedWrite.status}`);

  const dataRead = await asBData("/notifications?select=id");
  check("Locked B sees no notification rows", dataRead.status === 200 && dataRead.body?.length === 0,
    `status ${dataRead.status}, rows ${dataRead.body?.length}`);

  const dataWrite = await asBData("/comments", {
    method: "POST",
    body: JSON.stringify({ author_id: b.id, target_kind: "restaurant", target_id: PUBLIC_RESTAURANT, body: "GRAB-8 locked write" }),
  });
  check("Locked B cannot write through Data API", dataWrite.status === 401 || dataWrite.status === 403, `${dataWrite.status}`);
} finally {
  if (locked) {
    const unlock = await fetch(`${url}/rest/v1/rpc/admin_set_account_state`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${admin.token}`, "content-type": "application/json" },
      body: JSON.stringify({ p_target_user: b.id, p_make_locked: false, p_make_admin: false }),
    });
    check("Admin unlocks B", unlock.status === 200 || unlock.status === 204, `${unlock.status}`);
    const restored = await asB("/api/notifications");
    check("B reads notifications after unlock", restored.status === 200, `${restored.status}`);
  }
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name} (${r.detail})`);
console.log(JSON.stringify({ checks: results.length, failures }));
process.exit(failures === 0 ? 0 : 1);
