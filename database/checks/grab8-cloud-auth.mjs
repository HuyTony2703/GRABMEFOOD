// Cloud Auth + Data API acceptance for GRAB-8 comments/notifications.
// Uses real Supabase Auth password sign-in and the Data API with three test
// accounts (a, b, admin) from a JSON file outside the repo. Secrets are never
// printed; only pass/fail and non-personal row IDs are shown.
//
// Usage (PowerShell):
//   $env:GMF_SUPABASE_URL="https://<ref>.supabase.co"
//   $env:GMF_SUPABASE_PUBLISHABLE_KEY="sb_publishable_..."
//   $env:GMF_TEST_USERS_FILE="C:\path\outside\repo\test-users.json"
//   node database/checks/grab8-cloud-auth.mjs
//
// Secret file shape (same as GRAB-5):
//   { "a": {"email":"...","password":"..."},
//     "b": {"email":"...","password":"..."},
//     "admin": {"email":"...","password":"..."} }
//
// Creates only "GRAB-8 cloud" fixtures and deletes them in `finally`.
// Notifications cannot be deleted through the Data API (no delete grant), so
// the script prints the start timestamp; delete run rows afterwards with the
// approved admin SQL channel:
//   delete from public.notifications where created_at >= '<started-at>';
//
// This does not prove Realtime browser delivery, Spring /api/notifications,
// target_path, a locked user's old token, or GRAB-9 catalog events.

import fs from "node:fs";

const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const file = process.env.GMF_TEST_USERS_FILE;
if (!url || !key || !file) {
  console.error("Missing GMF_SUPABASE_URL, GMF_SUPABASE_PUBLISHABLE_KEY or GMF_TEST_USERS_FILE");
  process.exit(2);
}

const users = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const rest = `${url}/rest/v1`;
const PUBLIC_RESTAURANT = "20000000-0000-0000-0000-000000000001";
const PREFIX = "GRAB-8 cloud";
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

function client(session) {
  return async function call(path, init = {}) {
    const res = await fetch(rest + path, {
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

const a = await signIn("a");
const b = await signIn("b");
const admin = await signIn("admin");
const asA = client(a);
const asB = client(b);
const asAdmin = client(admin);

async function cleanup() {
  for (const call of [asA, asB]) {
    await call(`/comments?body=like.${encodeURIComponent(PREFIX)}*`, { method: "DELETE" });
    await call(`/collections?name=like.${encodeURIComponent(PREFIX)}*`, { method: "DELETE" });
  }
  await asAdmin(`/comments?body=like.${encodeURIComponent(PREFIX)}*`, { method: "DELETE" });
}
await cleanup();

try {
  const colA = await asA("/collections", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ owner_id: a.id, kind: "restaurant", name: `${PREFIX} A` }),
  });
  check("A creates own collection", colA.status === 201 && colA.body?.length === 1, `${colA.status}`);
  const colB = await asB("/collections", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ owner_id: b.id, kind: "restaurant", name: `${PREFIX} B` }),
  });
  check("B creates own collection", colB.status === 201 && colB.body?.length === 1, `${colB.status}`);

  for (const [call, col] of [[asA, colA.body?.[0]?.id], [asB, colB.body?.[0]?.id]]) {
    const saved = await call("/saved_items", {
      method: "POST",
      body: JSON.stringify({ collection_id: col, target_kind: "restaurant", target_id: PUBLIC_RESTAURANT }),
    });
    check("Save public restaurant", saved.status === 201 || saved.status === 204, `${saved.status}`);
  }

  const root = await asA("/comments", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ author_id: a.id, target_kind: "restaurant", target_id: PUBLIC_RESTAURANT, body: `${PREFIX} root A` }),
  });
  check("A creates comment", root.status === 201 && root.body?.length === 1, `${root.status}`);
  const rootId = root.body?.[0]?.id;

  const reply = await asB("/comments", {
    method: "POST", headers: { Prefer: "return=representation" },
    body: JSON.stringify({ author_id: b.id, target_kind: "restaurant", target_id: PUBLIC_RESTAURANT, parent_id: rootId, body: `${PREFIX} reply B` }),
  });
  check("B replies to A", reply.status === 201 && reply.body?.length === 1, `${reply.status}`);
  const replyId = reply.body?.[0]?.id;

  const aAfterReply = await asA(`/notifications?select=id,kind,target_kind,target_id,dedup_key,created_at&kind=eq.comment_reply&target_id=eq.${replyId}`);
  check("A receives comment_reply", aAfterReply.status === 200 && aAfterReply.body?.length === 1, `status ${aAfterReply.status}, rows ${aAfterReply.body?.length}`);
  check("Reply notification targets the reply", aAfterReply.body?.[0]?.target_kind === "comment", String(aAfterReply.body?.[0]?.target_kind));

  const bReplies = await asB(`/notifications?select=id&kind=eq.comment_reply&target_id=eq.${replyId}`);
  check("B does not receive own reply notice", bReplies.status === 200 && bReplies.body?.length === 0, `rows ${bReplies.body?.length}`);

  const nonAdminBroadcast = await asB("/rpc/admin_send_broadcast", {
    method: "POST", body: JSON.stringify({ p_message_vi: "x", p_message_en: "y" }),
  });
  check("Non-admin broadcast rejected", nonAdminBroadcast.status === 401 || nonAdminBroadcast.status === 403, `${nonAdminBroadcast.status}`);

  const broadcast = await asAdmin("/rpc/admin_send_broadcast", {
    method: "POST", body: JSON.stringify({ p_message_vi: `${PREFIX} broadcast`, p_message_en: `${PREFIX} broadcast` }),
  });
  check("Admin broadcast inserts rows", broadcast.status === 200 && Number(broadcast.body) >= 2, `status ${broadcast.status}, count ${broadcast.body}`);

  const direct = await asAdmin("/rpc/admin_send_notification", {
    method: "POST", body: JSON.stringify({ p_recipient_user: a.id, p_message_vi: `${PREFIX} direct`, p_message_en: `${PREFIX} direct` }),
  });
  check("Admin direct send to A", direct.status === 200 && Number(direct.body) === 1, `status ${direct.status}, count ${direct.body}`);

  const aBroadcast = await asA(`/notifications?select=id&kind=eq.admin_broadcast&created_at=gte.${startedAt}`);
  check("A sees broadcast and direct", aBroadcast.status === 200 && aBroadcast.body?.length === 2, `rows ${aBroadcast.body?.length}`);
  const bBroadcast = await asB(`/notifications?select=id,read_at&kind=eq.admin_broadcast&created_at=gte.${startedAt}`);
  check("B sees broadcast only", bBroadcast.status === 200 && bBroadcast.body?.length === 1, `rows ${bBroadcast.body?.length}`);
  const bNotifId = bBroadcast.body?.[0]?.id;

  if (bNotifId) {
    const crossRead = await asA(`/notifications?select=id&id=eq.${bNotifId}`);
    check("A cannot read B notification", crossRead.status === 200 && crossRead.body?.length === 0, `rows ${crossRead.body?.length}`);
    const crossMark = await asA(`/notifications?id=eq.${bNotifId}`, {
      method: "PATCH", body: JSON.stringify({ read_at: new Date().toISOString() }),
    });
    check("A mark-read on B notification changes nothing", crossMark.status === 204 || crossMark.status === 200, `${crossMark.status}`);
    const bStill = await asB(`/notifications?select=read_at&id=eq.${bNotifId}`);
    check("B notification still unread", bStill.body?.[0]?.read_at === null, String(bStill.body?.[0]?.read_at));
  }

  const markOwn = await asA(`/notifications?select=id&kind=eq.comment_reply&target_id=eq.${replyId}`);
  const ownId = markOwn.body?.[0]?.id;
  if (ownId) {
    await asA(`/notifications?id=eq.${ownId}`, { method: "PATCH", body: JSON.stringify({ read_at: new Date().toISOString() }) });
    const ownRead = await asA(`/notifications?select=read_at&id=eq.${ownId}`);
    check("A marks own notification read", typeof ownRead.body?.[0]?.read_at === "string", String(ownRead.body?.[0]?.read_at));
  }

  const directInsert = await asA("/notifications", {
    method: "POST",
    body: JSON.stringify({ recipient_id: a.id, kind: "admin_broadcast", message_vi: "x", message_en: "y", dedup_key: "grab8-direct" }),
  });
  check("User cannot insert notification", directInsert.status === 401 || directInsert.status === 403, `${directInsert.status}`);

  const bogusAuthor = await asA("/comments", {
    method: "POST",
    body: JSON.stringify({ author_id: b.id, target_kind: "restaurant", target_id: PUBLIC_RESTAURANT, body: `${PREFIX} forged author` }),
  });
  check("A cannot post as B", bogusAuthor.status === 401 || bogusAuthor.status === 403, `${bogusAuthor.status}`);

  const bEdit = await asB(`/comments?id=eq.${rootId}`, {
    method: "PATCH", body: JSON.stringify({ body: `${PREFIX} hijacked` }),
  });
  check("B PATCH on A comment is a no-op", bEdit.status === 204 || bEdit.status === 200, `${bEdit.status}`);
  const rootAfterEdit = await asA(`/comments?select=body&id=eq.${rootId}`);
  check("A comment body unchanged", rootAfterEdit.body?.[0]?.body === `${PREFIX} root A`, String(rootAfterEdit.body?.[0]?.body));

  const bDelete = await asB(`/comments?id=eq.${rootId}`, { method: "DELETE" });
  check("B DELETE on A comment is a no-op", bDelete.status === 204 || bDelete.status === 200, `${bDelete.status}`);
  const rootAfterDelete = await asA(`/comments?select=id&id=eq.${rootId}`);
  check("A comment still exists", rootAfterDelete.body?.length === 1, `rows ${rootAfterDelete.body?.length}`);

  const remove = await asAdmin(`/comments?id=eq.${rootId}`, { method: "DELETE" });
  check("Admin deletes A comment", remove.status === 204 || remove.status === 200, `${remove.status}`);
  const removedNotice = await asA(`/notifications?select=id&kind=eq.comment_removed_by_admin&target_id=eq.${rootId}`);
  check("A receives admin-removal notice", removedNotice.status === 200 && removedNotice.body?.length === 1, `rows ${removedNotice.body?.length}`);
} finally {
  await cleanup();
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name} (${r.detail})`);
console.log(JSON.stringify({ checks: results.length, failures, startedAt }));
process.exit(failures === 0 ? 0 : 1);
