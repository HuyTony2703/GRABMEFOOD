// Approved Cloud fixtures only. Spring must be running on loopback port 4399.
// Includes irreversible hard-delete of one NEW synthetic test account.
// Never targets the owner's A/B/admin users for deletion, and never logs secrets.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID, randomBytes } from "node:crypto";
const url = process.env.GMF_SUPABASE_URL, key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.GMF_SUPABASE_SECRET_KEY;
if (url !== "https://bdhavbwmxbttymerizvx.supabase.co"
  || process.env.GMF_GRAB9_ALLOW_CLOUD_FIXTURES !== "1"
  || process.env.GMF_GRAB9_ALLOW_NEW_USER_DELETE !== "1") throw Error("Explicit fixture and NEW user delete opt-in required");
const users = JSON.parse(readFileSync(process.env.GMF_TEST_USERS_FILE, "utf8").replace(/^\uFEFF/, ""));
const run = randomUUID(), checks = [], state = { run, collectionIds: [], restaurantId: null, userId: null };
const stateFile = join(process.env.LOCALAPPDATA, "Temp", "opencode", `grab9-lifecycle-${run}-state.json`);
const record = () => writeFileSync(stateFile, JSON.stringify(state, null, 2));
function check(name, value) { checks.push({ name, pass: Boolean(value) }); console.log(`${value ? "PASS" : "FAIL"} ${name}`); if (!value) throw Error(name); }
async function request(origin, path, token, method = "GET", body, privileged = false) {
  const response = await fetch(origin + path, {
    method, headers: { apikey: privileged ? secret : key, authorization: `Bearer ${token}`,
      "content-type": "application/json", Prefer: "return=representation" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}
const api = (token, path, method, body) => request("http://127.0.0.1:4399", path, token, method, body);
const rest = (path, token, method = "GET", body, privileged = false) => request(url, "/rest/v1/" + path, token, method, body, privileged);
async function login(credentials) {
  const r = await request(url, "/auth/v1/token?grant_type=password", key, "POST", credentials);
  if (r.status !== 200) throw Error("Test sign-in failed");
  return r.body;
}
const first = r => Array.isArray(r.body) ? r.body[0] : r.body;
async function command(admin, kind, id, action) {
  const requestId = randomUUID(); state.lastCatalogRequest = requestId; record();
  const result = await api(admin, `/api/admin/catalog/${kind}/${id}/operations`, "POST", { requestId, action });
  check(`${kind} ${action} receipt complete`, result.status === 200 && result.body.status === "complete");
}
let failure;
record();
try {
  const admin = await login(users.admin), a = await login(users.a), b = await login(users.b);
  const at = admin.access_token, ta = a.access_token, tb = b.access_token;
  check("self-lock denied before reservation", (await api(at, `/api/admin/accounts/${admin.user.id}/operations`, "POST",
    { requestId: randomUUID(), action: "lock" })).status === 403);
  const created = await api(at, "/api/admin/catalog/restaurant", "POST", {
    slug: `grab9-lifecycle-${run}`, name_vi: "Quán kiểm thử — không phải quán thật",
    name_en: "GRAB-9 lifecycle fixture — not a real restaurant", address: "Synthetic test location",
    is_public: true,
  });
  check("create public synthetic restaurant", created.status === 201);
  state.restaurantId = first(created).id; record();
  const dishes = [];
  for (const visible of [true, false]) {
    const r = await api(at, "/api/admin/catalog/dish", "POST", {
      restaurant_id: state.restaurantId, name_vi: `Món test ${visible}`, name_en: `Test dish ${visible}`,
      is_public: visible, price_vnd: 10000,
    });
    check(`create ${visible ? "public" : "hidden"} fixture dish`, r.status === 201);
    dishes.push(first(r).id);
  }
  state.dishIds = dishes; record();
  for (const kind of ["restaurant", "dish"]) {
    const r = await api(ta, "/api/collections", "POST", { kind, name: `GRAB-9 ${run}` });
    check(`create private ${kind} fixture collection`, r.status === 201);
    state.collectionIds.push(first(r).id); record();
    const targetId = kind === "restaurant" ? state.restaurantId : dishes[0];
    check(`save ${kind} fixture`, (await api(ta, `/api/collections/${first(r).id}/items`, "POST", { kind, targetId })).status === 201);
  }
  check("B cannot read A private collection", (await api(tb, `/api/collections/${state.collectionIds[0]}/items`)).status === 404);
  check("B cannot modify A private collection", (await api(tb, `/api/collections/${state.collectionIds[0]}`, "PATCH", { name: "not allowed" })).status === 404);
  let r = await api(at, `/api/admin/catalog/restaurant/${state.restaurantId}/visibility`, "PATCH", { visible: false });
  check("hide restaurant through Spring", r.status === 200);
  for (const id of state.collectionIds) {
    const result = await api(ta, `/api/collections/${id}/items`);
    check("hide retains saved marker but removes availability", result.status === 200 && result.body.length === 1 && result.body[0].available === false);
  }
  r = await api(at, `/api/admin/catalog/restaurant/${state.restaurantId}/visibility`, "PATCH", { visible: true });
  check("republish restaurant through Spring", r.status === 200);
  const dishRows = (await api(at, "/api/admin/catalog/dish")).body;
  check("republish keeps public dish public", dishRows.find(x => x.id === dishes[0])?.is_public === true);
  check("republish does not enable separately hidden dish", dishRows.find(x => x.id === dishes[1])?.is_public === false);
  const available = await api(ta, `/api/collections/${state.collectionIds[1]}/items`);
  check("saved public dish available again", available.body[0]?.available === true);

  // Create only one new synthetic user; password stays in memory.
  const credentials = { email: `grab9-${run}@example.invalid`, password: randomBytes(32).toString("base64url") + "aA1!" };
  const newUser = await request(url, "/auth/v1/admin/users", secret, "POST",
    { ...credentials, email_confirm: true }, true);
  check("create approved disposable Auth fixture without sending email", newUser.status === 200);
  state.userId = newUser.body.id; record();
  check("delete target is not an existing test user", ![admin.user.id, a.user.id, b.user.id].includes(state.userId));
  const fixture = await login(credentials), ft = fixture.access_token;
  const collection = await api(ft, "/api/collections", "POST", { kind: "restaurant", name: "Disposable private collection" });
  check("disposable account has private data", collection.status === 201);
  state.userCollection = first(collection).id; record();
  check("fixture saves target", (await api(ft, `/api/collections/${state.userCollection}/items`, "POST",
    { kind: "restaurant", targetId: state.restaurantId })).status === 201);
  const parent = await api(ft, "/api/comments", "POST",
    { kind: "restaurant", targetId: state.restaurantId, body: "GRAB-9 disposable account parent" });
  check("fixture owns parent comment", parent.status === 201);
  state.parentId = first(parent).id; record();
  const reply = await api(ta, `/api/comments/${state.parentId}/replies`, "POST", { body: "GRAB-9 other author reply fixture" });
  check("other user reply belongs under disposable parent", reply.status === 201);
  state.replyId = first(reply).id; record();
  check("admin cannot edit another author's comment", (await api(at, `/api/comments/${state.parentId}`, "PATCH", { body: "not allowed" })).status === 403);
  const notifications = await rest(`notifications?select=id&recipient_id=eq.${state.userId}`, secret, "GET", null, true);
  check("disposable user has reply notification before delete", notifications.status === 200 && notifications.body.length > 0);
  state.stagingPath = `${state.userId}/${randomUUID()}.png`; record();
  // Server-created staging fixture under this user's exact prefix. No grant/admin promotion.
  const upload = await fetch(`${url}/storage/v1/object/gmf-staging/${state.stagingPath}`, {
    method: "POST", headers: { apikey: secret, authorization: `Bearer ${secret}`, "content-type": "image/png", "x-upsert": "false" },
    body: readFileSync(resolve("frontend/public/assets/rice.png")),
  });
  check("create approved staging cleanup fixture", upload.ok);
  state.accountDeleteId = randomUUID(); record();
  const deleted = await api(at, `/api/admin/accounts/${state.userId}/operations`, "POST",
    { requestId: state.accountDeleteId, action: "delete" });
  check("Spring hard-delete receipt complete", deleted.status === 200 && deleted.body.status === "complete");
  state.userDeleted = true; record();
  const identity = await request(url, `/auth/v1/admin/users/${state.userId}`, secret, "GET", null, true);
  check("Auth identity absent after deletion", identity.status === 404);
  for (const [table, filter] of [
    ["collections", `owner_id=eq.${state.userId}`],
    ["comments", `id=in.(${state.parentId},${state.replyId})`],
    ["notifications", `recipient_id=eq.${state.userId}`],
  ]) {
    const result = await rest(`${table}?select=*&${filter}`, secret, "GET", null, true);
    check(`${table} cleanup verified server-side`, result.status === 200 && result.body.length === 0);
  }
  const active = await rest("rpc/is_active", at, "POST", { p_user_id: state.userId });
  check("deleted identity never active for stale JWT subject", active.status === 200 && active.body === false);
  check("stale JWT cannot use private Spring API after delete", (await api(ft, "/api/collections")).status === 401);
  const replay = await api(at, `/api/admin/accounts/${state.userId}/operations`, "POST",
    { requestId: state.accountDeleteId, action: "delete" });
  check("same completed delete request returns complete receipt", replay.status === 200 && replay.body.status === "complete");
  const crossReceipt = await api(tb, `/api/admin/account-operations/${state.accountDeleteId}`);
  check("non-admin cannot read account receipt", crossReceipt.status === 403);
  const stageList = await request(url, "/storage/v1/object/list/gmf-staging", secret, "POST",
    { prefix: state.userId + "/", limit: 100, offset: 0 }, true);
  check("account staging prefix drained", stageList.status === 200 && stageList.body.length === 0);

  // Delete only the created restaurant. Dishes cascade; A's saved markers survive.
  await command(at, "restaurant", state.restaurantId, "delete");
  state.restaurantDeleted = true; record();
  const goneDishes = await rest(`dishes?select=id&restaurant_id=eq.${state.restaurantId}`, secret, "GET", null, true);
  check("restaurant deletion cascades both dishes", goneDishes.status === 200 && goneDishes.body.length === 0);
  for (const id of state.collectionIds) {
    const markers = await api(ta, `/api/collections/${id}/items`);
    check("deletion preserves unavailable saved marker", markers.status === 200 && markers.body.length === 1 && markers.body[0].available === false);
    check("cleanup only A fixture collection", (await api(ta, `/api/collections/${id}`, "DELETE")).status === 204);
  }
  // Notifications generated for A by this fixture are removed by their exact target IDs.
  const targetFilter = `target_id=in.(${state.restaurantId},${dishes.join(",")},${state.parentId},${state.replyId})`;
  const noticeCleanup = await rest(`notifications?recipient_id=eq.${a.user.id}&${targetFilter}`, secret, "DELETE", null, true);
  check("cleanup notifications generated only by fixture targets", noticeCleanup.status === 200);
  state.cleaned = true; record();
} catch (error) {
  failure = error.message; console.error(`FAIL ${failure}`);
  console.error("Do not replay uncertain Auth commands; use recorded IDs for explicit inspection.");
} finally {
  const result = { run, checks, failure: failure ?? null, cleaned: Boolean(state.cleaned) };
  writeFileSync(resolve("docs/evidence/grab9-local-2026-12-03/cloud-lifecycle-results.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ checks: checks.length, failures: failure ? 1 : 0, cleaned: result.cleaned }));
  process.exitCode = failure ? 1 : 0;
}
