// LOCAL ONLY: real Chrome -> frontend -> Spring -> HTTP Supabase fixture.
// No Cloud credentials or requests. Builds must already exist.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
for (const port of [4297, 4298, 4299, 9381]) {
  const probe = createServer();
  await new Promise((ok, fail) => {
    probe.once("error", fail);
    probe.listen(port, "127.0.0.1", ok);
  });
  await new Promise(ok => probe.close(ok));
}
const userId = "00000000-0000-0000-0000-000000000001";
const id = "00000000-0000-0000-0000-000000000003";
const token = [Buffer.from('{"alg":"HS256"}').toString("base64url"),
  Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), "fixture"].join(".");
const user = { id: userId, aud: "authenticated", role: "authenticated", email: "fixture@example.invalid",
  email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" };
let admin = true, writes = 0;
let operation, authFailure = false, authCalls = 0;
let catalogOperation, storageWrites = 0, relationWrites = 0, commentWrites = 0;
const stagingObjects = new Map(), publicObjects = new Map();
const restaurants = [{ id, slug: "local", name_vi: "Quán local", name_en: "Local restaurant",
  address: "Local fixture", is_public: true, published_at: "2026-01-01T00:00:00Z" }];
const articles = [];
const areaId = "98000000-0000-0000-0000-000000000007";
const areaLinks = [], comments = [{ id: "98000000-0000-0000-0000-000000000008",
  author_id: "98000000-0000-0000-0000-000000000009", target_kind: "restaurant", target_id: id,
  parent_id: null, body: "Local moderation fixture", created_at: "2026-12-04T00:00:00Z" }];
const upstream = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
  const path = new URL(req.url, "http://localhost").pathname;
  const chunks = []; for await (const chunk of req) chunks.push(chunk);
  const bytes = Buffer.concat(chunks), contentType = req.headers["content-type"] ?? "";
  const body = bytes.length && contentType.includes("application/json") ? JSON.parse(bytes.toString("utf8")) : {};
  let result = [], status = 200;
  if (path.startsWith("/storage/v1/object/")) {
    const prefix = "/storage/v1/object/";
    if (path.startsWith(prefix + "authenticated/gmf-staging/") || path.startsWith(prefix + "public/gmf-public/")) {
      const privateRead = path.includes("/authenticated/");
      if (privateRead) assert.equal(req.headers.authorization, `Bearer ${token}`);
      const key = path.slice((prefix + (privateRead ? "authenticated/gmf-staging/" : "public/gmf-public/")).length);
      const object = (privateRead ? stagingObjects : publicObjects).get(key);
      res.writeHead(object ? 200 : 404, { "Content-Type": object?.type ?? "application/json" })
        .end(object?.bytes ?? Buffer.from("{}")); return;
    }
    const [, bucket, ...parts] = path.slice(prefix.length - 1).split("/");
    if (req.method === "POST" && bucket === "gmf-staging") {
      assert.equal(req.headers.authorization, `Bearer ${token}`);
      assert.equal(req.headers["x-upsert"], "false");
      const data = await new Response(bytes, { headers: { "Content-Type": contentType } }).formData();
      const file = data.get("");
      const key = parts.join("/");
      stagingObjects.set(key, { bytes: Buffer.from(await file.arrayBuffer()), type: file.type });
      storageWrites++; result = { Key: bucket + "/" + key, Id: "local-object" };
    } else if (req.method === "POST" && bucket === "gmf-public") {
      assert.equal(req.headers.authorization, "Bearer local-server-fixture");
      assert.equal(req.headers["x-upsert"], "false");
      assert.equal(bytes.subarray(1, 4).toString(), "PNG");
      publicObjects.set(parts.join("/"), { bytes, type: contentType });
      storageWrites++; result = { Key: bucket + "/" + parts.join("/") };
    } else if (req.method === "DELETE") {
      assert.equal(req.headers.authorization, "Bearer local-server-fixture");
      const objects = bucket === "gmf-staging" ? stagingObjects : publicObjects;
      for (const key of body.prefixes) objects.delete(key);
    } else { status = 404; }
  }
  else if (path === "/rest/v1/rpc/begin_catalog_operation") {
    assert.equal(req.headers.authorization, `Bearer ${token}`);
    const assetId = body.p_action === "publish" ? crypto.randomUUID() : null;
    catalogOperation = { id: body.p_request_id, actor_id: userId, kind: body.p_kind, target_id: body.p_target,
      action: body.p_action, upload_id: body.p_upload_id, extension: body.p_extension,
      asset_id: assetId, asset_key: assetId ? `catalog/${assetId}.png` : null,
      cleanup_keys: body.p_action === "delete" ? [articles[0].image_key] : [], db_applied: false, status: "pending", completed_at: null };
    result = catalogOperation;
  } else if (path === "/rest/v1/rpc/claim_catalog_operation") {
    assert.equal(req.headers.authorization, "Bearer local-server-fixture");
    catalogOperation.execution_token = "98000000-0000-0000-0000-000000000006"; result = catalogOperation;
  } else if (path === "/rest/v1/rpc/apply_catalog_operation") {
    catalogOperation.db_applied = true;
    if (catalogOperation.action === "publish") {
      assert(publicObjects.has(catalogOperation.asset_key)); articles[0].image_key = catalogOperation.asset_key;
    } else articles.splice(0, articles.length);
    result = { ...catalogOperation, execution_token: "98000000-0000-0000-0000-000000000006" };
  } else if (path === "/rest/v1/rpc/finish_catalog_operation") {
    assert.equal(stagingObjects.size, 0);
    for (const key of catalogOperation.cleanup_keys) assert(!publicObjects.has(key));
    catalogOperation.status = "complete"; catalogOperation.completed_at = "2026-12-04T00:00:00Z";
    result = catalogOperation;
  } else if (path === "/rest/v1/rpc/get_catalog_operation") result = catalogOperation;
  else if (path === "/rest/v1/rpc/fail_catalog_operation") {
    catalogOperation.status = "partial"; result = catalogOperation;
  }
  else if (path === "/rest/v1/rpc/inspect_admin_operation") {
    assert.equal(req.headers.authorization, "Bearer local-server-fixture");
    assert.equal(body.p_domain, "catalog"); result = catalogOperation;
  } else if (path === "/rest/v1/rpc/prepare_catalog_cancellation") {
    assert.equal(req.headers.authorization, "Bearer local-server-fixture");
    assert.equal(body.p_executor_quiescent, true); assert.equal(catalogOperation.db_applied, false);
    catalogOperation.cancel_requested = true;
    result = { ...catalogOperation, cancel_cleanup_keys: [catalogOperation.asset_key] };
  } else if (path === "/rest/v1/rpc/finish_catalog_cancellation") {
    assert.equal(stagingObjects.size, 0); assert.equal(publicObjects.size, 0);
    catalogOperation.status = "cancelled"; catalogOperation.completed_at = null; result = catalogOperation;
  }
  else if (path === "/auth/v1/token") result = { access_token: token, token_type: "bearer",
    refresh_token: "local-refresh", expires_in: 3600, user };
  else if (path === "/auth/v1/user") result = user;
  else if (path === "/rest/v1/rpc/is_active") result = true;
  else if (path === "/rest/v1/rpc/is_admin") result = admin;
  else if (path === "/rest/v1/areas") result = [{ id: areaId, name_vi: "Khu local", name_en: "Local area" }];
  else if (path === "/rest/v1/restaurant_areas") {
    if (req.method === "POST") { relationWrites++; areaLinks.push(body); result = [body]; }
    else if (req.method === "DELETE") { relationWrites++; result = areaLinks.splice(0, areaLinks.length); }
    else result = areaLinks;
  } else if (path === "/rest/v1/comments") {
    if (req.method === "DELETE") {
      assert.equal(req.headers.prefer, "return=representation"); commentWrites++; result = comments.splice(0, comments.length);
    } else result = comments;
  }
  else if (path === "/rest/v1/rpc/begin_account_operation") {
    assert.equal(req.headers.authorization, `Bearer ${token}`);
    operation = { id: body.p_request_id, actor_id: userId, target_id: body.p_target,
      action: body.p_action, status: "pending", completed_at: null };
    result = [operation];
  } else if (path === "/rest/v1/rpc/claim_account_operation") {
    assert.equal(req.headers.authorization, "Bearer local-server-fixture");
    result = [{ ...operation, execution_token: "00000000-0000-0000-0000-000000000007" }];
  } else if (path === "/rest/v1/rpc/complete_account_operation" || path === "/rest/v1/rpc/fail_account_operation") {
    assert.equal(req.headers.authorization, "Bearer local-server-fixture");
    operation.status = path.endsWith("/complete_account_operation") ? "complete" : "partial";
    operation.completed_at = operation.status === "complete" ? "2026-12-04T00:00:00Z" : null;
    result = [operation];
  } else if (path === "/rest/v1/rpc/get_account_operation") result = [operation];
  else if (path.startsWith("/auth/v1/admin/users/")) {
    assert.equal(req.headers.authorization, "Bearer local-server-fixture");
    authCalls++;
    status = authFailure ? 500 : 200;
    result = { id: path.split("/").at(-1) };
  }
  else if (path === "/rest/v1/restaurants" || path === "/rest/v1/articles") {
    const rows = path.endsWith("/restaurants") ? restaurants : articles;
    if (req.method === "PATCH") { writes++; Object.assign(rows[0], body); }
    if (req.method === "POST") { writes++; rows.push({ id: "00000000-0000-0000-0000-000000000004", ...body }); status = 201; }
    result = rows;
  }
  res.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify(result));
});
await new Promise(ok => upstream.listen(4299, "127.0.0.1", ok));
const env = { ...process.env, GMF_SUPABASE_URL: "http://127.0.0.1:4299",
  GMF_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_fixture",
  GMF_SUPABASE_SECRET_KEY: "local-server-fixture", GMF_ACCOUNT_BAN_DURATION: "P1D",
  GMF_STORAGE_STAGING_BUCKET: "gmf-staging", GMF_STORAGE_PUBLIC_BUCKET: "gmf-public",
  GMF_BACKEND_ORIGIN: "http://127.0.0.1:4298", GMF_PUBLIC_SITE_ORIGIN: "http://127.0.0.1:4297", PORT: "4297" };
const startBackend = () => spawn("java", ["-jar", resolve("backend/target/grabmefood-backend-0.0.1-SNAPSHOT.jar"),
  "--server.port=4298", "--server.address=127.0.0.1"], { env, stdio: "ignore" });
let backend = startBackend();
const frontend = spawn(process.execPath, ["server.mjs", "--production"], { cwd: resolve("frontend"), env, stdio: "ignore" });
const profile = mkdtempSync(join(process.env.LOCALAPPDATA, "Temp", "opencode", "grab9-browser-"));
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless", "--disable-gpu",
  "--no-first-run", "--remote-debugging-port=9381", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const evidence = resolve("docs/evidence/grab9-local-2026-12-03");
mkdirSync(evidence, { recursive: true });
let ws, nextId = 0;
const pending = new Map(), checks = [], errors = [];
const wait = ms => new Promise(ok => setTimeout(ok, ms));
try {
  let page;
  for (let i = 0; i < 150; i++) {
    try {
      page = (await (await fetch("http://127.0.0.1:9381/json/list")).json()).find(p => p.type === "page");
      const back = await fetch("http://127.0.0.1:4298/api/admin/catalog/restaurant");
      if (page && back.status === 401 && (await fetch(env.GMF_PUBLIC_SITE_ORIGIN + "/quan-tri")).ok) break;
    } catch {}
    await wait(100);
  }
  assert(page, "Chrome ready");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown")
      errors.push(msg.params.exceptionDetails?.exception?.description ?? "runtime error");
    const call = pending.get(msg.id);
    if (call) {
      pending.delete(msg.id); clearTimeout(call.timer);
      if (msg.error || msg.result?.exceptionDetails) call.fail(new Error("CDP evaluation failed: "
        + (msg.result?.exceptionDetails?.exception?.description ?? msg.error?.message ?? "unknown")));
      else call.ok(msg.result);
    }
  };
  const cdp = (method, params = {}) => new Promise((ok, fail) => {
    const callId = ++nextId;
    const timer = setTimeout(() => { pending.delete(callId); fail(new Error("CDP timeout")); }, 15000);
    pending.set(callId, { ok, fail, timer }); ws.send(JSON.stringify({ id: callId, method, params }));
  });
  const js = async expression => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  const until = async (expression, label) => {
    for (let i = 0; i < 150; i++) {
      try { if (await js(expression)) { checks.push(label); return; } } catch {}
      await wait(100);
    }
    throw new Error("Timed out: " + label);
  };
  const click = async text => {
    for (let i = 0; i < 150; i++) {
      const clicked = await js(`(() => { const b=[...document.querySelectorAll("button")].find(e=>e.textContent===${JSON.stringify(text)});
        if(!b||b.disabled)return false; b.click(); return true; })()`);
      if (clicked) return;
      await wait(100);
    }
    throw new Error("Button unavailable: " + text);
  };
  const input = (selector, value) => js(`(() => { const e=document.querySelector(${JSON.stringify(selector)});
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,${JSON.stringify(value)});
    e.dispatchEvent(new Event("input",{bubbles:true})); })()`);
  await cdp("Runtime.enable");
  await cdp("Page.navigate", { url: env.GMF_PUBLIC_SITE_ORIGIN + "/tai-khoan?lang=en&returnTo=%2Fquan-tri%3Flang%3Den" });
  await until(`!!document.querySelector('input[name="email"]')`, "login form");
  await input('input[name="email"]', "fixture@example.invalid");
  await input('input[name="password"]', "local-fixture-only");
  await click("Sign in with email");
  await until(`location.pathname==="/quan-tri" && document.body.textContent.includes("Local restaurant")`, "admin content through real Spring");
  await click("Edit");
  await until(`!!document.querySelector("#admin-name_en")`, "labeled bilingual editor");
  await input("#admin-name_en", "Updated restaurant");
  await click("Save content");
  await until(`document.body.textContent.includes("Updated restaurant") && !document.querySelector("#admin-name_en")`, "edit confirmed");
  await click("Manage areas");
  await until(`!![...document.querySelectorAll("button")].find(e=>e.textContent==="Link area")`, "restaurant area membership loaded");
  await click("Link area");
  await until(`!![...document.querySelectorAll("button")].find(e=>e.textContent==="Unlink Local area")`, "area link confirmed through Spring");
  await click("Unlink Local area");
  await until(`document.body.textContent.includes("No memberships yet.")`, "area unlink confirmed through Spring");
  await click("Moderate comments");
  await until(`document.body.textContent.includes("Local moderation fixture")`, "admin comment moderation loaded");
  assert.equal(await js(`[...document.querySelectorAll(".comment button")].some(e=>e.textContent==="Edit")`), false);
  await click("Delete"); await click("Delete");
  await until(`document.body.textContent.includes("No comments yet.")`, "admin deletes another author's comment after confirmation");
  const beforeHide = writes;
  await click("Hide");
  assert.equal(writes, beforeHide, "opening confirmation must not write");
  await click("Confirm hide");
  await until(`!![...document.querySelectorAll("button")].find(e=>e.textContent==="Make public")`, "hide confirmed");
  await js(`(() => { const e=document.querySelector("#admin-kind"); e.value="article"; e.dispatchEvent(new Event("change",{bubbles:true})); })()`);
  await until(`document.body.textContent.includes("No content of this type yet.")`, "empty article list");
  await click("New content");
  await input("#admin-slug", "local-story");
  await input("#admin-title_vi", "Bài local");
  await input("#admin-title_en", "Local story");
  await click("Save content");
  await until(`document.body.textContent.includes("Local story") && !document.querySelector("#admin-title_en")`, "create hidden bilingual story");
  await click("Media and deletion");
  await until(`!!document.querySelector("#catalog-image-file")`, "media workflow bound to article");
  const root = (await cdp("DOM.getDocument")).root.nodeId;
  const fileNode = (await cdp("DOM.querySelector", { nodeId: root, selector: "#catalog-image-file" })).nodeId;
  const invalidFile = join(profile, "invalid-image.png");
  writeFileSync(invalidFile, "<svg>Not a PNG despite the filename</svg>");
  await cdp("DOM.setFileInputFiles", { nodeId: fileNode, files: [invalidFile] });
  await click("Validate and publish image");
  await until(`document.body.textContent.includes("Catalog operation is partial")`, "invalid image leaves partial without public upload");
  assert.equal(publicObjects.size, 0); assert.equal(stagingObjects.size, 1);
  assert.equal(backend.exitCode, null);
  await new Promise(ok => { backend.once("close", ok); backend.kill(); });
  const runRecovery = async extra => {
    const child = spawn("java", ["-Dloader.main=vn.grabmefood.admin.AdminRecoveryMain",
      "-cp", resolve("backend/target/grabmefood-backend-0.0.1-SNAPSHOT.jar"),
      "org.springframework.boot.loader.launch.PropertiesLauncher", "catalog", catalogOperation.id, ...extra], { env });
    let output = "", error = "";
    child.stdout.on("data", b => { output += b; }); child.stderr.on("data", b => { error += b; });
    const code = await new Promise((ok, fail) => { child.on("error", fail); child.on("close", ok); });
    assert.equal(code, 0, "Recovery CLI must confirm the fixture path, not fail");
    assert(!output.includes("execution_token") && !output.includes("local-server-fixture") && !error.includes("local-server-fixture"));
    return output;
  };
  assert((await runRecovery([])).includes("status=partial"));
  assert.equal(stagingObjects.size, 1); checks.push("recovery CLI dry-run does not mutate Storage");
  assert((await runRecovery(["--cancel", "--executor-quiescent"])).includes("status=cancelled"));
  backend = startBackend();
  let restarted = false;
  for (let i = 0; i < 1500; i++) {
    try { if ((await fetch("http://127.0.0.1:4298/api/admin/catalog/restaurant")).status === 401) { restarted = true; break; } }
    catch {}
    await wait(100);
  }
  assert(restarted, "Spring restarted after stopping the old executor for cancellation");
  checks.push("Spring restarted after stopping the old executor for cancellation");
  await click("Refresh Catalog receipt");
  await until(`document.body.textContent.includes("Catalog operation cancelled. No completion was reported.")`, "operator cancels failed publish without claiming completion");
  const nextRoot = (await cdp("DOM.getDocument")).root.nodeId;
  const nextFileNode = (await cdp("DOM.querySelector", { nodeId: nextRoot, selector: "#catalog-image-file" })).nodeId;
  await cdp("DOM.setFileInputFiles", { nodeId: nextFileNode, files: [resolve("frontend/public/assets/pho.png")] });
  await click("Validate and publish image");
  await until(`document.body.textContent.includes("Catalog operation completed.")`, "JWT staging -> Spring sanitize -> upload -> attach -> cleanup");
  assert.equal(storageWrites, 3); assert.equal(stagingObjects.size, 0); assert.equal(publicObjects.size, 1);
  await click("Make public"); await click("Confirm publish");
  await until(`!![...document.querySelectorAll("button")].find(e=>e.textContent==="Hide")`, "uploaded article made public");
  await cdp("Page.navigate", { url: env.GMF_PUBLIC_SITE_ORIGIN + "/bai-viet/local-story?lang=en" });
  await until(`!![...document.images].find(e=>e.src.includes("/storage/v1/object/public/gmf-public/catalog/") && e.complete && e.naturalWidth>0)`,
    "public SSR displays sanitized Storage image");
  await cdp("Page.navigate", { url: env.GMF_PUBLIC_SITE_ORIGIN + "/quan-tri?lang=en" });
  await until(`!!document.querySelector("#admin-kind") && document.body.textContent.includes("Updated restaurant")`, "return to admin after public image");
  await js(`(() => { const e=document.querySelector("#admin-kind"); e.value="article"; e.dispatchEvent(new Event("change",{bubbles:true})); })()`);
  await until(`document.body.textContent.includes("Local story")`, "article available for deletion");
  await click("Media and deletion"); await click("Delete content"); await click("Confirm content deletion");
  await until(`document.body.textContent.includes("Catalog operation completed.") && document.body.textContent.includes("No content of this type yet.")`,
    "Catalog delete -> DB apply -> public Storage cleanup -> complete");
  assert.equal(publicObjects.size, 0);
  const deletedReceipt = catalogOperation.id;
  await cdp("Page.navigate", { url: env.GMF_PUBLIC_SITE_ORIGIN + "/quan-tri?lang=en" });
  await until(`!!document.querySelector("#catalog-existing-operation")`, "Catalog receipt lookup survives navigation");
  await input("#catalog-existing-operation", deletedReceipt);
  await click("Read Catalog receipt");
  await until(`document.body.textContent.includes("Catalog receipt: complete")`, "deleted target receipt recovered by id without another command");
  await input("#account-admin-target", id);
  await click("Review account action");
  assert.equal(authCalls, 0, "review must not call Auth");
  assert.equal(await js(`document.activeElement.textContent`), "Confirm account action", "confirmation receives keyboard focus");
  await click("Confirm account action");
  await until(`document.body.textContent.includes("Account action completed.")`, "account lock confirmed through Spring Auth transport");
  assert.equal(authCalls, 1);
  await js(`(() => { const e=document.querySelector("#account-admin-action"); e.value="unlock"; e.dispatchEvent(new Event("change",{bubbles:true})); })()`);
  authFailure = true;
  await click("Review account action"); await click("Confirm account action");
  await until(`document.body.textContent.includes("requires operational reconciliation")`, "partial never shown complete");
  await click("Refresh receipt");
  await until(`document.body.textContent.includes("requires operational reconciliation")`, "receipt refresh retains partial");
  assert.equal(authCalls, 2, "receipt reads must not reissue Auth commands");
  for (const width of [1280, 390]) {
    await cdp("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
    assert.equal(await js("document.documentElement.scrollWidth > innerWidth"), false, "no horizontal overflow");
    const shot = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
    writeFileSync(join(evidence, `admin-${width}.png`), Buffer.from(shot.data, "base64"));
  }
  admin = false;
  await cdp("Page.navigate", { url: env.GMF_PUBLIC_SITE_ORIGIN + "/quan-tri?lang=en" });
  await until(`document.body.textContent.includes("administrator account is required")`, "server denies non-admin");
  assert.equal(errors.length, 0, "No uncaught browser errors");
  assert.equal(writes, 4, "edit, hide, create and publish visibility reached fixture");
  assert.equal(relationWrites, 2); assert.equal(commentWrites, 1);
  writeFileSync(join(evidence, "admin-browser-results.json"), JSON.stringify({
    scope: "local Chrome + frontend proxy + actual Spring + HTTP fixture, not Cloud",
    checks, failures: 0, writes, authCalls, storageWrites, relationWrites, commentWrites, errors }, null, 2));
  console.log(JSON.stringify({ checks: checks.length, failures: 0, writes, authCalls, storageWrites, relationWrites, commentWrites }));
} catch (error) {
  console.error(JSON.stringify({ completedChecks: checks }));
  throw error;
} finally {
  ws?.close(); chrome.kill(); frontend.kill(); backend.kill();
  await new Promise(ok => upstream.close(ok));
}
