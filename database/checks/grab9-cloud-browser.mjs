// Opt-in Cloud acceptance. Mutates only explicitly created fixtures.
// Run with approved User environment loaded, GMF_TEST_USERS_FILE outside repo,
// and GMF_GRAB9_ALLOW_CLOUD_FIXTURES=1. Never prints credentials or DOM text.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const url = process.env.GMF_SUPABASE_URL, key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
if (url !== "https://bdhavbwmxbttymerizvx.supabase.co"
    || process.env.GMF_GRAB9_ALLOW_CLOUD_FIXTURES !== "1"
    || !process.env.GMF_TEST_USERS_FILE) throw Error("Explicit approved Cloud target/fixture opt-in required");
const users = JSON.parse(readFileSync(process.env.GMF_TEST_USERS_FILE, "utf8").replace(/^\uFEFF/, ""));
const spring = "http://127.0.0.1:4398", site = "http://127.0.0.1:4397";
const temp = join(process.env.LOCALAPPDATA, "Temp", "opencode");
const run = randomUUID(), slug = `grab9-browser-${run}`, title = `GRAB-9 fixture ${run}`;
const stateFile = join(temp, `grab9-cloud-${run}-state.json`);
const state = { run, slug, publishIds: [], deleteIds: [] }, checks = [];
const record = () => writeFileSync(stateFile, JSON.stringify(state, null, 2));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
function check(name, value) {
  checks.push({ name, pass: Boolean(value) });
  console.log(`${value ? "PASS" : "FAIL"} ${name}`);
  if (!value) throw Error(name);
}
async function signIn(who) {
  const r = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify(users[who]),
  });
  if (!r.ok) throw Error(`Sign-in failed for test ${who}`);
  return r.json();
}
async function api(token, path, method = "GET", body) {
  const r = await fetch(site + path, {
    method, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: r.status, body: r.status === 204 ? null : await r.json() };
}
for (const port of [4397, 4398, 9382]) {
  const probe = createServer();
  await new Promise((ok, fail) => { probe.once("error", fail); probe.listen(port, "127.0.0.1", ok); });
  await new Promise(ok => probe.close(ok));
}
record();
const childEnv = Object.fromEntries(["PATH", "Path", "SystemRoot", "LOCALAPPDATA", "TEMP", "TMP", "USERPROFILE"]
  .filter(k => process.env[k]).map(k => [k, process.env[k]]));
const backend = spawn("java", ["-jar", resolve("backend/target/grabmefood-backend-0.0.1-SNAPSHOT.jar"),
  "--server.port=4398", "--server.address=127.0.0.1"], { env: process.env, stdio: "ignore" });
const frontend = spawn(process.execPath, ["server.mjs", "--production"], {
  cwd: resolve("frontend"), stdio: "ignore",
  env: { ...childEnv, GMF_SUPABASE_URL: url, GMF_SUPABASE_PUBLISHABLE_KEY: key,
    GMF_BACKEND_ORIGIN: spring, GMF_PUBLIC_SITE_ORIGIN: site, PORT: "4397" },
});
let chrome, ws, admin, profile, next = 0, failure;
const pending = new Map();
function cdp(method, params = {}) {
  return new Promise((ok, fail) => {
    const id = ++next;
    const timer = setTimeout(() => { pending.delete(id); fail(Error(`CDP timeout ${method}`)); }, 45000);
    pending.set(id, { ok, fail, timer }); ws.send(JSON.stringify({ id, method, params }));
  });
}
const js = async expression => (await cdp("Runtime.evaluate", {
  expression, returnByValue: true, awaitPromise: true,
})).result.value;
async function until(expression, label) {
  for (let i = 0; i < 600; i++) {
    if (await js(expression)) { check(label, true); return; }
    await wait(250);
  }
  throw Error(`Timed out: ${label}`);
}
const input = (selector, value) => js(`(() => {
 const e=document.querySelector(${JSON.stringify(selector)});
 const p=e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
 Object.getOwnPropertyDescriptor(p,"value").set.call(e,${JSON.stringify(value)});
 e.dispatchEvent(new Event("input",{bubbles:true}));
})()`);
async function click(text, rowOnly = false) {
  const expression = `(() => {
 const scope=${rowOnly ? `[...document.querySelectorAll(".admin-list>li")].find(e=>e.textContent.includes(${JSON.stringify(title)}))` : "document"};
 const b=[...(scope?.querySelectorAll("button")??[])].find(e=>e.textContent===${JSON.stringify(text)});
 if(!b||b.disabled)return false;b.click();return true;
 })()`;
  for (let i = 0; i < 200; i++) { if (await js(expression)) return; await wait(250); }
  throw Error(`Button unavailable: ${text}`);
}
try {
  for (let i = 0; i < 150; i++) {
    try {
      if ((await fetch(`${spring}/api/admin/catalog/article`)).status === 401
        && (await fetch(`${site}/api/client-config`)).ok) break;
    } catch {}
    await wait(250);
  }
  admin = await signIn("admin");
  const ordinary = await signIn("a");
  // GET-only readiness/authorization probe. A transient network 503 is not a
  // permission result and must not trigger any mutation retry.
  const denialStatuses = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    denialStatuses.push((await api(ordinary.access_token, "/api/admin/catalog/article")).status);
    if (denialStatuses.at(-1) !== 503) break;
  }
  state.readProbeStatuses = denialStatuses; record();
  check("non-admin denied by proxy -> Spring", denialStatuses.at(-1) === 403);
  check("missing caller denied", (await fetch(`${site}/api/admin/catalog/article`)).status === 401);
  const config = await (await fetch(`${site}/api/client-config`)).json();
  check("browser config contains publishable key only", config.url === url && config.key === key
    && !JSON.stringify(config).includes(process.env.GMF_SUPABASE_SECRET_KEY));
  profile = mkdtempSync(join(temp, "grab9-cloud-chrome-"));
  state.browserProfile = profile; record();
  chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
    "--headless", "--disable-gpu", "--no-first-run", "--remote-debugging-port=9382",
    "--remote-debugging-address=127.0.0.1", `--user-data-dir=${profile}`, "about:blank",
  ], { env: childEnv, stdio: "ignore" });
  let page;
  for (let i = 0; i < 150; i++) {
    try { page = (await (await fetch("http://127.0.0.1:9382/json/list")).json()).find(p => p.type === "page"); } catch {}
    if (page) break; await wait(100);
  }
  if (!page) throw Error("Chrome not ready");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  const runtimeErrors = [];
  ws.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === "Runtime.exceptionThrown") runtimeErrors.push("uncaught runtime exception");
    const call = pending.get(message.id);
    if (!call) return;
    pending.delete(message.id); clearTimeout(call.timer);
    if (message.error || message.result?.exceptionDetails) call.fail(Error("CDP evaluation failed"));
    else call.ok(message.result);
  };
  await cdp("Runtime.enable"); await cdp("Page.enable");
  await cdp("Page.navigate", { url: `${site}/tai-khoan?lang=en&returnTo=%2Fquan-tri%3Flang%3Den` });
  await until(`!!document.querySelector('input[name="email"]')`, "real browser login form");
  await input('input[name="email"]', users.admin.email);
  await input('input[name="password"]', users.admin.password);
  await click("Sign in with email");
  await until(`location.pathname==="/quan-tri" && !!document.querySelector("#admin-kind")`, "admin route after real Auth sign-in");
  await js(`(()=>{const e=document.querySelector("#admin-kind");e.value="article";e.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  await click("New content");
  await input("#admin-slug", slug); await input("#admin-title_vi", title); await input("#admin-title_en", title);
  await input("#admin-body_vi", "Nội dung kiểm thử, không công khai.");
  await input("#admin-body_en", "Hidden acceptance fixture; not real editorial content.");
  await click("Save content");
  await until(`!document.querySelector("#admin-title_en") && document.querySelector(".admin-list")?.textContent.includes(${JSON.stringify(title)})`, "create hidden bilingual article through UI -> proxy -> Spring -> Cloud");
  const list = await api(admin.access_token, "/api/admin/catalog/article");
  const row = list.body.find(r => r.slug === slug); state.targetId = row?.id; record();
  check("fixture remains hidden", !!row && row.is_public === false);
  await click("Media and deletion", true);
  await until(`!!document.querySelector("#catalog-image-file")`, "media panel bound to fixture");
  const root = (await cdp("DOM.getDocument")).root.nodeId;
  const nodeId = (await cdp("DOM.querySelector", { nodeId: root, selector: "#catalog-image-file" })).nodeId;
  await cdp("DOM.setFileInputFiles", { nodeId, files: [resolve("frontend/public/assets/rice.png")] });
  // Fault injection at the browser response boundary only. The real Cloud POST
  // completes first; a generic denial must NOT be treated as "not reserved".
  await js(`(() => {
    window.__grab9Fetch=window.fetch;
    window.fetch=async (...args)=>{
      const response=await window.__grab9Fetch(...args);
      if(String(args[0]).includes("/operations") && args[1]?.method==="POST" && response.ok){
        return new Response('{"error":"admin_required"}',{status:403,headers:{"content-type":"application/json"}});
      }
      return response;
    };
  })()`);
  await click("Validate and publish image");
  await until(`document.body.textContent.includes("Publish outcome not confirmed.")`, "post-commit injected denial is not a completion claim");
  check("uncertain POST retains operation ID", await js(`[...document.querySelectorAll(".admin-operation-id")].some(e=>e.textContent.includes("Operation ID: "))`));
  check("uncertain POST blocks a second command", await js(`[...document.querySelectorAll("button")].find(e=>e.textContent==="Delete content")?.disabled===true`));
  await js(`window.fetch=async (...args)=>{
    if(String(args[0]).includes("/api/admin/catalog-operations/"))
      return new Response('{"error":"admin_required"}',{status:403,headers:{"content-type":"application/json"}});
    return window.__grab9Fetch(...args);
  }`);
  await click("Refresh Catalog receipt");
  await until(`document.body.textContent.includes("Receipt not confirmed.")`, "injected receipt denial remains unconfirmed");
  check("denied read retains operation ID", await js(`[...document.querySelectorAll(".admin-operation-id")].some(e=>e.textContent.includes("Operation ID: "))`));
  check("denied read cannot unlock another command", await js(`[...document.querySelectorAll("button")].find(e=>e.textContent==="Delete content")?.disabled===true`));
  await js(`window.fetch=window.__grab9Fetch;delete window.__grab9Fetch`);
  await click("Refresh Catalog receipt");
  await until(`document.body.textContent.includes("Catalog operation completed.")`, "real Cloud receipt confirms publish after response-fault recovery");
  const mediaRows = await api(admin.access_token, "/api/admin/catalog/article");
  const attached = mediaRows.body.find(r => r.id === state.targetId);
  state.assetKey = attached?.image_key; record();
  check("validated image attached in Cloud DB", /^catalog\/[0-9a-f-]{36}\.png$/.test(state.assetKey));
  check("public image readable without login", (await fetch(`${url}/storage/v1/object/public/gmf-public/${state.assetKey}?v=${run}`)).ok);
  // Query by UUID only, never capture complete DOM (may contain account details).
  const ids = await js(`[...document.querySelectorAll(".admin-operation-id")].map(e=>e.textContent.match(/Operation ID: ([0-9a-f-]{36})/)?.[1]).filter(Boolean)`);
  state.publishIds = ids; record();
  check("publish operation ID retained", ids.length === 1);
  await click("Refresh Catalog receipt");
  await until(`document.body.textContent.includes("Catalog operation completed.")`, "receipt refresh preserves completion");
  await cdp("Page.reload", { ignoreCache: true });
  await until(`!!document.querySelector("#admin-kind")`, "session survives browser reload");
  const readReceipt = await api(admin.access_token, `/api/admin/catalog-operations/${ids[0]}`);
  check("Cloud receipt persists across reload", readReceipt.status === 200 && readReceipt.body.status === "complete");
  await js(`(()=>{const e=document.querySelector("#admin-kind");e.value="article";e.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  await until(`!![...document.querySelectorAll(".admin-list>li")].find(e=>e.textContent.includes(${JSON.stringify(title)}))`, "fixture available after reload");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  check("mobile admin has no horizontal overflow", await js("document.documentElement.scrollWidth<=innerWidth+1"));
  await click("Media and deletion", true);
  await click("Delete content");
  await until(`document.body.textContent.includes("Confirm content deletion")`, "destructive operation requires confirmation");
  check("fixture still exists before confirmation", (await api(admin.access_token, "/api/admin/catalog/article")).body.some(r => r.id === state.targetId));
  await click("Confirm content deletion");
  await until(`document.body.textContent.includes("Catalog operation completed.")`, "Cloud deletion completes in browser");
  check("fixture removed after confirmation", !(await api(admin.access_token, "/api/admin/catalog/article")).body.some(r => r.id === state.targetId));
  state.cleaned = true; record();

  // Additional owner-approved active-admin moderation surface, including hidden
  // targets. Public read semantics and ordinary users' RLS stay unchanged.
  const restaurant = await api(admin.access_token, "/api/admin/catalog/restaurant", "POST", {
    slug: `grab9-moderation-${run}`, name_vi: title, name_en: title,
    address: "Synthetic moderation fixture, not a real restaurant", is_public: true,
  });
  check("create moderation-only synthetic restaurant", restaurant.status === 201);
  state.moderationTargetId = restaurant.body[0].id; state.moderationCleaned = false; record();
  const parent = await api(ordinary.access_token, "/api/comments", "POST", {
    kind: "restaurant", targetId: state.moderationTargetId, body: "GRAB-9 hidden moderation parent fixture",
  });
  check("ordinary author creates moderation parent fixture", parent.status === 201);
  state.moderationCommentId = parent.body[0].id; record();
  const other = await signIn("b");
  const reply = await api(other.access_token, `/api/comments/${state.moderationCommentId}/replies`, "POST", {
    body: "GRAB-9 other-author reply fixture",
  });
  check("another author creates reply fixture", reply.status === 201);
  state.moderationReplyId = reply.body[0].id; record();
  check("hide moderation target", (await api(admin.access_token,
    `/api/admin/catalog/restaurant/${state.moderationTargetId}/visibility`, "PATCH", { visible: false })).status === 200);
  check("ordinary public comment route still refuses hidden target", (await api(admin.access_token,
    `/api/comments?kind=restaurant&targetId=${state.moderationTargetId}`)).status === 404);
  check("non-admin cannot use explicit moderation surface", (await api(ordinary.access_token,
    `/api/comments?kind=restaurant&targetId=${state.moderationTargetId}&moderation=true`)).status === 403);
  const hiddenRead = await fetch(`${url}/rest/v1/comments?select=id&id=eq.${state.moderationCommentId}`, {
    headers: { apikey: key, authorization: `Bearer ${other.access_token}` },
  });
  check("non-author ordinary JWT gains no hidden comment SELECT", hiddenRead.ok && (await hiddenRead.json()).length === 0);
  check("admin still cannot edit another author's hidden comment", (await api(admin.access_token,
    `/api/comments/${state.moderationCommentId}`, "PATCH", { body: "not allowed" })).status === 403);
  await js(`(()=>{const e=document.querySelector("#admin-kind");e.value="restaurant";e.dispatchEvent(new Event("change",{bubbles:true}));})()`);
  await until(`!![...document.querySelectorAll(".admin-list>li")].find(e=>e.textContent.includes(${JSON.stringify(title)}))`, "hidden target listed for admin");
  await click("Moderate comments", true);
  await until(`document.body.textContent.includes("GRAB-9 hidden moderation parent fixture")`, "admin UI reads hidden parent and reply through Cloud RLS");
  check("moderation does not offer a comment composer", await js(`!document.querySelector("#comment-body")`));
  check("moderation never offers edit on other authors", await js(`![...document.querySelectorAll(".comment button")].some(e=>e.textContent==="Edit")`));
  await js(`document.querySelector(".comment-list .comment button")?.click()`);
  await until(`!!document.querySelector(".comment-list [role='group']") || document.body.textContent.includes("Delete this comment")`, "moderation requires delete confirmation");
  // Scope both clicks to the first parent comment, not any page-wide delete button.
  await js(`(()=>{const parent=document.querySelector(".comment-list .comment");const b=[...parent.querySelectorAll("button")].find(e=>e.textContent==="Delete");if(!b)throw Error("No confirm");b.click()})()`);
  await until(`document.querySelector(".comments")?.textContent.includes("No comments yet.")`, "admin deletes hidden parent with other-author reply cascade");
  const finalComments = await api(admin.access_token,
    `/api/comments?kind=restaurant&targetId=${state.moderationTargetId}&moderation=true`);
  check("hidden parent and reply both absent after moderation", finalComments.status === 200 && finalComments.body.length === 0);
  state.moderationDeleteId = randomUUID(); record();
  const removeRestaurant = await api(admin.access_token, `/api/admin/catalog/restaurant/${state.moderationTargetId}/operations`,
    "POST", { requestId: state.moderationDeleteId, action: "delete" });
  check("moderation fixture cleanup receipt complete", removeRestaurant.status === 200 && removeRestaurant.body.status === "complete");
  // Parent/reply removal can notify BOTH fixture authors. Limit by exact fixture
  // target IDs, not one recipient; never delete unrelated inbox data.
  const notices = await fetch(`${url}/rest/v1/notifications?target_id=in.(${state.moderationCommentId},${state.moderationReplyId})`, {
    method: "DELETE", headers: { apikey: process.env.GMF_SUPABASE_SECRET_KEY,
      authorization: `Bearer ${process.env.GMF_SUPABASE_SECRET_KEY}` },
  });
  check("cleanup only fixture reply notifications", notices.ok);
  state.moderationCleaned = true; record();
  check("no uncaught browser exceptions", runtimeErrors.length === 0);
} catch (error) {
  failure = error.message; console.error(`FAIL ${failure}`);
} finally {
  if (admin && ((state.targetId && !state.cleaned) || (state.moderationTargetId && !state.moderationCleaned))) {
    // Do not replay a failed/uncertain operation or remove its staging behind it.
    console.error("Fixture retained for explicit receipt inspection; state file outside repo.");
  }
  ws?.close(); chrome?.kill(); frontend.kill(); backend.kill();
  for (const child of [chrome, frontend, backend].filter(Boolean)) {
    if (child.exitCode === null && child.signalCode === null) await new Promise(ok => child.once("exit", ok));
  }
  if (profile) {
    try {
      // Delete only this run's generated profile: it contains Auth session cache.
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      state.browserProfileRemoved = true; record();
    } catch { failure ??= "Test browser profile cleanup unconfirmed"; }
  }
  const failedChecks = checks.filter(c => !c.pass).length;
  const result = { run, checks, failures: failedChecks + (failure && !failedChecks ? 1 : 0),
    failure: failure ?? null, cleaned: Boolean(state.cleaned && (!state.moderationTargetId || state.moderationCleaned)) };
  writeFileSync(resolve("docs/evidence/grab9-local-2026-12-03/cloud-browser-results.json"), JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ checks: checks.length, failures: result.failures, cleaned: result.cleaned }));
  process.exitCode = failure ? 1 : 0;
}
