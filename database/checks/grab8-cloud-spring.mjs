// Cloud Spring acceptance for GRAB-8. Sign in with real Supabase Auth, then use
// the local Spring backend configured against the Cloud project. Secrets come
// from GMF_TEST_USERS_FILE and are never printed.
//
// Usage (after starting the backend with GMF_SUPABASE_URL and
// GMF_SUPABASE_PUBLISHABLE_KEY set):
//   $env:GMF_SPRING_URL="http://127.0.0.1:4280"
//   node database/checks/grab8-cloud-spring.mjs
//
// Proves /api/comments, /api/notifications, target_path for a real and a
// deleted target, mark-read, read-all and admin guards through Spring.
// Notifications created here are removed with the approved SQL cleanup using
// the printed startedAt. Does not prove Realtime or GRAB-9 catalog events.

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
const PREFIX = "GRAB-8 cloud spring";
const startedAt = new Date().toISOString();

let failures = 0;
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failures += 1;
}

async function signIn(who) {
  const user = users[who];
  if (!user?.email || !user?.password) throw new Error(`Missing credentials for ${who}`);
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  const body = await res.json();
  if (!res.ok || !body.access_token) {
    throw new Error(`Sign-in failed for ${who}: ${body.error_description ?? body.msg ?? res.status}`);
  }
  return { token: body.access_token, id: body.user.id };
}

function api(session) {
  return async function call(path, init = {}) {
    const res = await fetch(spring + path, {
      ...init,
      headers: {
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

function firstRow(body) {
  return Array.isArray(body) ? body[0] : body;
}

const a = await signIn("a");
const b = await signIn("b");
const admin = await signIn("admin");
const asA = api(a);
const asB = api(b);
const asAdmin = api(admin);

let rootId = null;
try {
  let r = await asA("/api/comments", {
    method: "POST",
    body: JSON.stringify({ kind: "restaurant", targetId: PUBLIC_RESTAURANT, body: `${PREFIX} root` }),
  });
  check("Spring A creates comment", r.status === 201 && Boolean(firstRow(r.body)?.id), `${r.status}`);
  rootId = firstRow(r.body)?.id;

  r = await asB(`/api/comments/${rootId}/replies`, {
    method: "POST", body: JSON.stringify({ body: `${PREFIX} reply` }),
  });
  check("Spring B replies", r.status === 201 && Boolean(firstRow(r.body)?.id), `${r.status}`);
  const replyId = firstRow(r.body)?.id;

  r = await asA("/api/notifications");
  const replyNote = Array.isArray(r.body)
    ? r.body.find(n => n.kind === "comment_reply" && n.target_id === replyId) : undefined;
  check("Spring returns reply notification", r.status === 200 && Boolean(replyNote), `${r.status}`);
  check("target_path resolves real restaurant",
    replyNote?.target_path === `/quan/${PUBLIC_RESTAURANT}`, String(replyNote?.target_path));

  if (replyNote?.id) {
    const mark = await asA(`/api/notifications/${replyNote.id}/read`, { method: "PATCH" });
    check("Spring mark-one", mark.status === 200, `${mark.status}`);
    const after = await asA("/api/notifications");
    const same = Array.isArray(after.body) ? after.body.find(n => n.id === replyNote.id) : undefined;
    check("Spring mark-one persisted", typeof same?.read_at === "string", String(same?.read_at));
  }

  r = await asB("/api/admin/notifications", {
    method: "POST", body: JSON.stringify({ messageVi: "x", messageEn: "y" }),
  });
  check("Spring non-admin send rejected", r.status === 403, `${r.status}`);

  r = await asAdmin("/api/admin/notifications", {
    method: "POST", body: JSON.stringify({ messageVi: `${PREFIX} broadcast`, messageEn: `${PREFIX} broadcast` }),
  });
  check("Spring admin broadcast", r.status === 200 && Number(r.body) >= 2, `${r.status} count ${r.body}`);

  r = await asAdmin("/api/admin/notifications", {
    method: "POST",
    body: JSON.stringify({ recipientId: a.id, messageVi: `${PREFIX} direct`, messageEn: `${PREFIX} direct` }),
  });
  check("Spring admin direct send", r.status === 200 && Number(r.body) === 1, `${r.status} count ${r.body}`);

  r = await asA("/api/notifications");
  const adminNotes = Array.isArray(r.body) ? r.body.filter(n => n.kind === "admin_broadcast") : [];
  check("Spring lists admin notices", adminNotes.length >= 2, `rows ${adminNotes.length}`);
  check("admin notices have null target_path", adminNotes.every(n => n.target_path === null),
    JSON.stringify(adminNotes.map(n => n.target_path)));

  const noAuth = await fetch(`${spring}/api/notifications`);
  check("Spring rejects missing auth", noAuth.status === 401, `${noAuth.status}`);

  r = await asAdmin(`/api/comments/${rootId}`, { method: "DELETE" });
  check("Spring admin deletes root comment", r.status === 204, `${r.status}`);
  rootId = null;

  r = await asA("/api/notifications");
  const removed = Array.isArray(r.body)
    ? r.body.find(n => n.kind === "comment_removed_by_admin" && n.target_kind === "comment") : undefined;
  check("Spring returns removal notification", Boolean(removed), `found ${Boolean(removed)}`);
  check("deleted comment target_path is null", removed?.target_path === null, String(removed?.target_path));

  const all = await asA("/api/notifications/read-all", { method: "POST" });
  check("Spring mark-all", all.status === 200, `${all.status}`);
} finally {
  if (rootId) await asAdmin(`/api/comments/${rootId}`, { method: "DELETE" }).catch(() => {});
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name} (${r.detail})`);
console.log(JSON.stringify({ checks: results.length, failures, startedAt }));
process.exit(failures === 0 ? 0 : 1);
