// Actual Chrome -> frontend proxy -> Spring HTTP -> in-memory Supabase fixture.
// No Cloud requests or credentials. This is NOT evidence of real Supabase
// Auth/RLS/Realtime; those stay unproven until the Cloud gate is approved.
// Run from frontend/: npm run build; from backend/: mvnw package -DskipTests.
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";

const userId = "00000000-0000-0000-0000-000000000001";
const targetId = "00000000-0000-0000-0000-000000000003";
const missingId = "00000000-0000-0000-0000-0000000000ff";
const token = [Buffer.from('{"alg":"HS256"}').toString("base64url"),
  Buffer.from(JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), "fixture"].join(".");
const user = { id: userId, aud: "authenticated", role: "authenticated", email: "fixture@example.invalid",
  email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" };
let comments = [], nextComment = 0, springReads = 0, springWrites = 0;
const notifications = [
  { id: "00000000-0000-0000-0000-0000000000a1", recipient_id: userId, kind: "comment_reply",
    message_vi: "Có trả lời", message_en: "Reply notice", target_kind: "restaurant", target_id: targetId,
    dedup_key: "a1", read_at: null, created_at: "2026-11-29T00:00:02Z" },
  { id: "00000000-0000-0000-0000-0000000000a2", recipient_id: userId, kind: "saved_target_unavailable",
    message_vi: "Mục đã lưu không còn khả dụng", message_en: "Saved item unavailable", target_kind: "restaurant",
    target_id: missingId, dedup_key: "a2", read_at: null, created_at: "2026-11-29T00:00:01Z" },
  { id: "00000000-0000-0000-0000-0000000000a3", recipient_id: userId, kind: "admin_broadcast",
    message_vi: "Thông báo hệ thống", message_en: "System notice", target_kind: null, target_id: null,
    dedup_key: "a3", read_at: "2026-11-29T00:00:03Z", created_at: "2026-11-29T00:00:00Z" },
];

function matches(row, params) {
  return [...params].every(([key, value]) => {
    if (value.startsWith("eq.")) return String(row[key]) === value.slice(3);
    if (value === "is.null") return row[key] == null;
    if (value.startsWith("in.(")) {
      const ids = value.slice(4, -1).split(",");
      return ids.includes(String(row[key]));
    }
    return true;
  });
}

const upstream = createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
  if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
  const url = new URL(req.url, "http://localhost");
  const path = url.pathname;
  let raw = ""; for await (const part of req) raw += part;
  const body = raw ? JSON.parse(raw) : {};
  let result = [];
  if (path === "/auth/v1/token") result = { access_token: token, token_type: "bearer",
    refresh_token: "fixture-refresh", expires_in: 3600, user };
  else if (path === "/auth/v1/user") result = user;
  else if (path === "/auth/v1/logout") { res.writeHead(204).end(); return; }
  else if (path === "/rest/v1/rpc/is_active") result = true;
  else if (path === "/rest/v1/rpc/is_admin") result = false;
  else if (path === "/rest/v1/rpc/admin_send_notification" || path === "/rest/v1/rpc/admin_send_broadcast") {
    res.writeHead(403, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ message: "NOT_ADMIN" }));
    return;
  } else {
    if (req.headers.authorization === `Bearer ${token}`) {
      if (req.method === "GET") springReads++; else springWrites++;
    }
    if (path === "/rest/v1/restaurants") {
      const visible = url.searchParams.get("is_public") === "eq.true";
      const row = { id: targetId, is_public: true, name_vi: "Quán kiểm thử", name_en: "Fixture restaurant",
        description_vi: "Minh họa local", description_en: "Local fixture", address: "", map_url: null,
        published_at: "2026-01-01T00:00:00Z", image_key: null };
      result = [row].filter(row => (!visible || row.is_public) && matches(row, url.searchParams));
    } else if (path === "/rest/v1/comments") {
      const rows = comments.filter(row => matches(row, url.searchParams));
      if (req.method === "POST") {
        const row = { id: `00000000-0000-0000-0000-${String(++nextComment).padStart(12, "0")}`, parent_id: null, ...body,
          created_at: new Date().toISOString() };
        comments.push(row); result = [row];
      } else if (req.method === "PATCH") {
        comments = comments.map(row => matches(row, url.searchParams) ? { ...row, ...body } : row);
        result = comments.filter(row => matches(row, url.searchParams));
      } else if (req.method === "DELETE") {
        const removed = comments.filter(row => matches(row, url.searchParams));
        comments = comments.filter(row => !matches(row, url.searchParams));
        for (const parent of removed) comments = comments.filter(row => row.parent_id !== parent.id);
        result = removed;
      } else result = rows;
    } else if (path === "/rest/v1/notifications") {
      if (req.method === "PATCH") {
        for (const row of notifications) if (matches(row, url.searchParams)) Object.assign(row, body);
        result = notifications.filter(row => matches(row, url.searchParams));
      } else result = notifications.filter(row => matches(row, url.searchParams));
    } else if (path === "/rest/v1/dishes" || path === "/rest/v1/collection_targets") {
      result = [];
    }
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 1000);
    result = result.slice(offset, offset + limit);
  }
  res.setHeader("Content-Type", "application/json");
  if (path.startsWith("/rest/v1/comments") || path.startsWith("/rest/v1/notifications")
    || path === "/rest/v1/rpc/is_active" || req.method !== "GET") {
    console.error("FIXTURE", req.method, req.url, "->", JSON.stringify(result).slice(0, 160));
  }
  res.end(JSON.stringify(result));
});
await new Promise(ok => upstream.listen(4253, "127.0.0.1", ok));

const env = { ...process.env, GMF_SUPABASE_URL: "http://127.0.0.1:4253",
  GMF_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_local_fixture", GMF_BACKEND_ORIGIN: "http://127.0.0.1:4252",
  GMF_PUBLIC_SITE_ORIGIN: "http://127.0.0.1:4251", PORT: "4251" };
const backend = spawn("java", ["-jar", resolve("../backend/target/grabmefood-backend-0.0.1-SNAPSHOT.jar"),
  "--server.port=4252", "--server.address=127.0.0.1"], { env, stdio: "ignore" });
const frontend = spawn(process.execPath, ["server.mjs", "--production"], { env, stdio: "ignore" });
const profile = mkdtempSync(join(process.env.LOCALAPPDATA, "Temp", "opencode", "grab8-"));
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless", "--disable-gpu",
  "--no-first-run", "--remote-debugging-port=9371", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const evidence = resolve("../docs/evidence/grab8-local-2026-11-29");
mkdirSync(evidence, { recursive: true });
const wait = ms => new Promise(ok => setTimeout(ok, ms));
let ws, nextId = 0;
const pending = new Map(), checks = [], errors = [];
try {
  let page;
  for (let i = 0; i < 150; i++) {
    try {
      const r = await fetch("http://127.0.0.1:4252/api/comments?kind=restaurant&targetId=" + targetId);
      page = (await (await fetch("http://127.0.0.1:9371/json/list")).json()).find(p => p.type === "page");
      if (r.status === 401 && page && (await fetch(env.GMF_PUBLIC_SITE_ORIGIN + "/tai-khoan")).ok) break;
    } catch {}
    await wait(100);
  }
  assert(page, "Chrome and servers ready");
  const probe = await fetch("http://127.0.0.1:4252/api/comments?kind=restaurant&targetId=" + targetId,
    { headers: { Authorization: "Bearer " + token } });
  console.error("PROBE", probe.status, (await probe.text()).slice(0, 300));
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown") {
      const desc = msg.params.exceptionDetails?.exception?.description ?? msg.params.exceptionDetails?.text ?? "unknown";
      errors.push("uncaught browser exception: " + desc);
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      const text = (msg.params.args ?? []).map(a => a.value ?? a.description ?? "").join(" ");
      // The fixture has no Realtime websocket; connection noise is expected and
      // must not be mistaken for a product error.
      if (!/WebSocket|realtime|ERR_CONNECTION/i.test(text)) errors.push("browser console error: " + text.slice(0, 200));
    }
    if (pending.has(msg.id)) {
      const { ok, fail, timer } = pending.get(msg.id); clearTimeout(timer); pending.delete(msg.id);
      if (msg.error || msg.result?.exceptionDetails) fail(new Error("CDP evaluation failed: " +
        (msg.error?.message ?? msg.result.exceptionDetails.exception?.description ?? msg.result.exceptionDetails.text)));
      else ok(msg.result);
    }
  };
  const cdp = (method, params = {}) => new Promise((ok, fail) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); fail(new Error("CDP timeout")); }, 20000);
    pending.set(id, { ok, fail, timer }); ws.send(JSON.stringify({ id, method, params }));
  });
  const js = async expression => (await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
  const until = async (expression, label) => {
    for (let i = 0; i < 150; i++) { try { if (await js(expression)) { checks.push(label); return; } } catch {} await wait(100); }
    const snippet = await js("document.body.textContent.slice(0,600)").catch(() => "");
    throw new Error("Timed out: " + label + " :: " + snippet);
  };
  const navigate = path => cdp("Page.navigate", { url: env.GMF_PUBLIC_SITE_ORIGIN + path });
  const capture = async name => {
    for (const width of [1280, 390]) {
      await cdp("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
      assert.equal(await js("document.documentElement.scrollWidth > innerWidth"), false, name + " overflow");
      const image = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
      writeFileSync(join(evidence, `${name}-${width}.png`), Buffer.from(image.data, "base64"));
    }
  };
  const click = label => js(`(() => { const b=[...document.querySelectorAll("button")].find(b=>b.textContent===${JSON.stringify(label)}); if(!b||b.disabled)throw Error("button " + ${JSON.stringify(label)});b.click(); })()`);
  const submitEdit = () => js(`(() => { const t=document.querySelector('textarea[id^="edit-"]'); if(!t)throw Error("no open edit form"); const b=t.closest("form").querySelector('button[type="submit"]'); if(!b||b.disabled)throw Error("save disabled"); b.click(); })()`);
  const input = (name, value) => js(`(() => {const e=document.querySelector('input[name="${name}"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,${JSON.stringify(value)}); e.dispatchEvent(new Event("input",{bubbles:true}));})()`);
  const commentInput = (labelText, value) => js(`(() => { const l=[...document.querySelectorAll("label")].find(l=>l.textContent===${JSON.stringify(labelText)}); const e=document.getElementById(l.htmlFor); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set.call(e,${JSON.stringify(value)}); e.dispatchEvent(new Event("input",{bubbles:true})); })()`);
  const act = (text, within) => js(`(() => { const a=[...document.querySelectorAll("article.comment")].find(a=>a.textContent.includes(${JSON.stringify(within)})); if(!a)throw Error("no comment article with " + ${JSON.stringify(within)}); const b=[...a.querySelectorAll("button")].find(b=>b.textContent===${JSON.stringify(text)}); if(!b||b.disabled)throw Error("button " + ${JSON.stringify(text)}); b.click(); })()`);

  await cdp("Runtime.enable");
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await navigate("/tai-khoan?lang=en&returnTo=%2Fquan%2F" + targetId + "%3Flang%3Den");
  await until(`!!document.querySelector('input[name="email"]')`, "login form rendered");
  await input("email", "fixture@example.invalid"); await input("password", "local-fixture-only");
  await click("Sign in with email");
  await until(`location.pathname==="/quan/${targetId}" && !!document.querySelector("section.comments")`, "SDK login returns to detail");
  await until(`document.body.textContent.includes("No comments yet. Be the first.")`, "empty comments state");

  await commentInput("Write a comment", "Local comment");
  await click("Post");
  await wait(500);
  await until(`Array.from(document.querySelectorAll(".comment__body")).some(e=>e.textContent.includes("Local comment"))`, "create comment through Spring");
  await act("Reply", "Local comment");
  await commentInput("Reply to comment", "Local reply");
  await click("Post");
  await wait(700);
  await until(`Array.from(document.querySelectorAll(".comment__body")).some(e=>e.textContent.includes("Local reply"))`, "one-level reply through Spring");
  await act("Edit", "Local comment");
  await commentInput("Edit comment", "Edited comment");
  await submitEdit();
  await wait(700);
  await until(`Array.from(document.querySelectorAll(".comment__body")).some(e=>e.textContent==="Edited comment")`, "edit own comment through Spring");

  await capture("comments");

  await act("Delete", "Edited comment");
  await until(`document.body.textContent.includes("Delete this comment and its replies?")`, "delete confirmation is explicit");
  await js(`(() => { const g=[...document.querySelectorAll('[role="group"]')].find(g=>g.textContent.includes("Delete this comment")); const b=[...g.querySelectorAll("button")].find(b=>b.textContent==="Delete"); if(!b||b.disabled)throw Error("confirm delete disabled"); b.click(); })()`);
  await until(`!Array.from(document.querySelectorAll(".comment__body")).some(e=>e.textContent.includes("Local reply"))`, "delete parent cascades reply");
  await until(`document.body.textContent.includes("No comments yet. Be the first.")`, "empty state after delete");
  await capture("comments-deleted");

  await until(`document.querySelector('.notification-bell')?.getAttribute('aria-label')==="Notifications, 2 unread"`, "bell shows two unread");
  await js(`document.querySelector('.notification-bell').click()`);
  await until(`location.pathname==="/thong-bao" && document.body.textContent.includes("2 unread notifications")`, "inbox route and unread count");
  await until(`!!document.querySelector('a[href="/quan/${targetId}?lang=en"]')`, "available target renders a real link");
  await until(`document.body.textContent.includes("Related content is no longer available.")`, "unavailable target renders without a link");
  await capture("inbox");

  await js(`document.querySelector('a[href="/quan/${targetId}?lang=en"]').click()`);
  await until(`location.pathname==="/quan/${targetId}"`, "notification link opens the real target");
  await wait(500);
  await js(`document.querySelector('.notification-bell').click()`);
  await until(`location.pathname==="/thong-bao" && document.body.textContent.includes("1 unread notifications")`, "opening a notification marks it read");

  await click("Mark all as read");
  await until(`document.body.textContent.includes("No unread notifications")`, "mark all read through Spring");

  assert.equal(errors.length, 0, "No browser runtime/console errors: " + errors.join(" | "));
  assert(springReads > 0 && springWrites >= 5, "Actual Spring requests reached the fixture");
  writeFileSync(join(evidence, "local-browser-results.json"), JSON.stringify({
    scope: "local in-memory Supabase fixture; actual Chrome + Spring; not Cloud Auth/RLS/Realtime",
    checks, failures: 0, springReads, springWrites, errors }, null, 2));
  console.log(JSON.stringify({ checks: checks.length, failures: 0, springReads, springWrites }));
} catch (error) {
  console.error(JSON.stringify({ completedChecks: checks, errors, springReads, springWrites, failure: String(error) }));
  throw error;
} finally {
  ws?.close(); chrome.kill(); frontend.kill(); backend.kill();
  await new Promise(ok => upstream.close(ok));
}
