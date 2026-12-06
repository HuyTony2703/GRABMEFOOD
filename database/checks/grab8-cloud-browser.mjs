// Cloud browser acceptance for GRAB-8 Realtime. Two independent Chrome
// instances ("two tabs") sign in as the same real user A against the Cloud
// project, through the production frontend server and the real Spring backend.
// The admin sends notifications through the real RPC. Checks:
//   - both tabs show the new unread count without a manual reload
//   - one tab taken offline misses the event, then catches up after reconnect
//   - the inbox lists the notification and the bell/inbox stay consistent
//
// Usage (Spring already running against Cloud on 4280):
//   $env:GMF_SUPABASE_URL=...; $env:GMF_SUPABASE_PUBLISHABLE_KEY=...; $env:GMF_TEST_USERS_FILE=...
//   node database/checks/grab8-cloud-browser.mjs
//
// Prints the startedAt timestamp; remove the fixtures afterwards on the approved
// SQL channel: delete from public.notifications where created_at >= '<startedAt>';
// Never prints emails, passwords or tokens.

import fs from "node:fs";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";

const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const file = process.env.GMF_TEST_USERS_FILE;
const spring = "http://127.0.0.1:4280";
const site = "http://127.0.0.1:4291";
if (!url || !key || !file) {
  console.error("Missing GMF_SUPABASE_URL, GMF_SUPABASE_PUBLISHABLE_KEY or GMF_TEST_USERS_FILE");
  process.exit(2);
}

const users = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const PUBLIC_RESTAURANT = "20000000-0000-0000-0000-000000000001";
const PREFIX = "GRAB-8 cloud browser";
const startedAt = new Date().toISOString();

let failures = 0;
const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail });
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
  if (!res.ok || !body.access_token) throw new Error(`Sign-in failed for ${who}`);
  return { token: body.access_token, id: body.user.id };
}

const admin = await signIn("admin");
const userA = users.a;

async function sendDirect(message) {
  const res = await fetch(`${url}/rest/v1/rpc/admin_send_notification`, {
    method: "POST",
    headers: { apikey: key, Authorization: `Bearer ${admin.token}`, "content-type": "application/json" },
    body: JSON.stringify({ p_recipient_user: adminAId, p_message_vi: message, p_message_en: message }),
  });
  const text = await res.text();
  return { status: res.status, body: text };
}

// Resolve A's id from the real auth endpoint, not by printing the account.
const aSession = await signIn("a");
const adminAId = aSession.id;

// The Spring backend and frontend server are started by the caller/script.
const frontend = spawn(process.execPath, ["server.mjs", "--production"], {
  cwd: resolve("frontend"),
  env: { ...process.env, GMF_SUPABASE_URL: url, GMF_SUPABASE_PUBLISHABLE_KEY: key,
    GMF_BACKEND_ORIGIN: spring, GMF_PUBLIC_SITE_ORIGIN: site, PORT: "4291" },
  stdio: "ignore",
});

const wait = ms => new Promise(ok => setTimeout(ok, ms));

class Tab {
  constructor(port) {
    this.port = port;
    this.ws = undefined;
    this.nextId = 0;
    this.pending = new Map();
    this.errors = [];
  }
  async start(profileName) {
    const profile = mkdtempSync(join(process.env.LOCALAPPDATA, "Temp", "opencode", profileName));
    this.chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
      "--headless", "--disable-gpu", "--no-first-run", `--remote-debugging-port=${this.port}`,
      `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
    let page;
    for (let i = 0; i < 150; i++) {
      try {
        page = (await (await fetch(`http://127.0.0.1:${this.port}/json/list`)).json()).find(p => p.type === "page");
        if (page) break;
      } catch {}
      await wait(100);
    }
    if (!page) throw new Error("Chrome did not start on " + this.port);
    this.ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { this.ws.onopen = ok; this.ws.onerror = fail; });
    this.ws.onmessage = event => {
      const msg = JSON.parse(event.data);
      if (msg.method === "Runtime.exceptionThrown") {
        this.errors.push("uncaught: " + (msg.params.exceptionDetails?.exception?.description ?? "unknown").slice(0, 200));
      }
      if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
        const text = (msg.params.args ?? []).map(a => a.value ?? a.description ?? "").join(" ");
        this.errors.push("console: " + text.slice(0, 200));
      }
      if (this.pending.has(msg.id)) {
        const { ok, fail, timer } = this.pending.get(msg.id); clearTimeout(timer); this.pending.delete(msg.id);
        if (msg.error || msg.result?.exceptionDetails) fail(new Error("CDP: " +
          (msg.error?.message ?? msg.result.exceptionDetails.exception?.description ?? "failed")));
        else ok(msg.result);
      }
    };
    this.cdp("Runtime.enable");
    this.cdp("Page.enable");
    this.cdp("Network.enable");
  }
  cdp(method, params = {}) {
    return new Promise((ok, fail) => {
      const id = ++this.nextId;
      const timer = setTimeout(() => { this.pending.delete(id); fail(new Error("CDP timeout " + method)); }, 30000);
      this.pending.set(id, { ok, fail, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async js(expression) {
    const r = await this.cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    return r.result.value;
  }
  async until(expression, label, tries = 400, delay = 250) {
    for (let i = 0; i < tries; i++) {
      try { if (await this.js(expression)) { check(label, true, "ok"); return; } } catch {}
      await wait(delay);
    }
    const snippet = await this.js("document.body.textContent.slice(0,400)").catch(() => "");
    check(label, false, snippet);
    throw new Error("Timed out: " + label);
  }
  async login() {
    await this.cdp("Page.navigate", { url: `${site}/tai-khoan?lang=en&returnTo=%2Fquan%2F${PUBLIC_RESTAURANT}%3Flang%3Den` });
    await this.until(`!!document.querySelector('input[name="email"]')`, "login form rendered");
    await this.js(`(() => {const e=document.querySelector('input[name="email"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,${JSON.stringify(userA.email)}); e.dispatchEvent(new Event("input",{bubbles:true}));})()`);
    await this.js(`(() => {const e=document.querySelector('input[name="password"]'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,${JSON.stringify(userA.password)}); e.dispatchEvent(new Event("input",{bubbles:true}));})()`);
    await this.js(`(() => { const b=[...document.querySelectorAll("button")].find(b=>b.textContent==="Sign in with email"); if(!b||b.disabled)throw Error("no login button"); b.click(); })()`);
    await this.until(`location.pathname==="/quan/${PUBLIC_RESTAURANT}" && !!document.querySelector('.notification-bell')`, "signed in and bell rendered");
  }
  async goOffline(offline) {
    await this.cdp("Network.emulateNetworkConditions", {
      offline, latency: 0, downloadThroughput: offline ? 0 : -1, uploadThroughput: offline ? 0 : -1,
    });
  }
}

const tab1 = new Tab(9371);
const tab2 = new Tab(9372);
let frontendStarted = false;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${site}/api/client-config`)).ok) { frontendStarted = true; break; } } catch {}
    await wait(150);
  }
  if (!frontendStarted) throw new Error("frontend server did not start");
  await tab1.start("grab8-cloud-tab1-");
  await tab2.start("grab8-cloud-tab2-");

  await tab1.login();
  await tab2.login();
  await tab1.until(`document.querySelector('.notification-bell')?.getAttribute('aria-label')==="Notifications"`, "tab 1 starts with zero unread");
  await tab2.until(`document.querySelector('.notification-bell')?.getAttribute('aria-label')==="Notifications"`, "tab 2 starts with zero unread");

  // Let the Realtime tenant settle after the first Cloud connection.
  await wait(3000);

  const first = await sendDirect(`${PREFIX} one`);
  check("Admin direct send 1 accepted", first.status === 200 && Number(first.body) === 1, `${first.status} ${first.body}`);

  const bellCount = `Number((document.querySelector('.notification-bell')?.getAttribute('aria-label')||'').match(/(\\d+) unread/)?.[1]??0)`;
  for (const [tab, name] of [[tab1, "tab 1"], [tab2, "tab 2"]]) {
    let seen = false;
    for (let i = 0; i < 60; i++) {
      if (await tab.js(`(${bellCount}) >= 1`)) { seen = true; break; }
      await wait(250);
    }
    check(`${name} shows the first notification without reload`, seen, "auto-refetched");
  }
  const count1 = await tab1.js(bellCount);
  check("tab 1 count is one", count1 === 1, String(count1));

  // Inbox through the real Spring API lists the message; admin notice has no link.
  await tab1.js("document.querySelector('.notification-bell').click()");
  await tab1.until(`location.pathname==="/thong-bao"`, "bell opens the inbox route");
  await tab1.until(`document.body.textContent.includes(${JSON.stringify(`${PREFIX} one`)})`, "inbox lists the real notification");
  await tab1.until(`document.body.textContent.includes("1 unread notification")`, "inbox shows one unread");

  // Tab 2 goes offline, the second send is missed, then catches up on reconnect.
  await tab2.goOffline(true);
  await wait(500);
  const second = await sendDirect(`${PREFIX} two`);
  check("Admin direct send 2 accepted", second.status === 200 && Number(second.body) === 1, `${second.status} ${second.body}`);

  let onlineSeen = false;
  for (let i = 0; i < 60; i++) {
    if ((await tab1.js(bellCount)) >= 2) { onlineSeen = true; break; }
    await wait(250);
  }
  check("online tab sees the second notification", onlineSeen, "bell 1 -> 2");
  await wait(2000);
  const offlineCount = await tab2.js(bellCount);
  check("offline tab did not receive while disconnected", offlineCount === 1, String(offlineCount));

  await tab2.goOffline(false);
  let caughtUp = false;
  for (let i = 0; i < 240; i++) {
    if ((await tab2.js(bellCount)) >= 2) { caughtUp = true; break; }
    await wait(250);
  }
  check("reconnected tab catches up by refetching", caughtUp, "bell 1 -> 2 after reconnect");

  const evidence = resolve("docs/evidence/grab8-cloud-2026-12-02");
  mkdirSync(evidence, { recursive: true });
  const shot = await tab1.cdp("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(evidence, "cloud-inbox-1280.png"), Buffer.from(shot.data, "base64"));

  check("tab 1 has no browser runtime errors", tab1.errors.length === 0, tab1.errors.join(" | ").slice(0, 300));
} catch (error) {
  console.error(JSON.stringify({ failure: String(error), checks }));
} finally {
  tab1.ws?.close(); tab2.ws?.close();
  tab1.chrome?.kill(); tab2.chrome?.kill();
  frontend.kill();
}

writeFileSync(resolve("docs/evidence/grab8-cloud-2026-12-02/cloud-browser-results.json"),
  JSON.stringify({ scope: "real Chrome + Cloud Auth/RLS/Realtime + Spring through frontend",
    checks, failures, startedAt, tab2Console: tab2.errors }, null, 2));
for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.detail})`);
console.log(JSON.stringify({ checks: checks.length, failures, startedAt }));
process.exit(failures === 0 ? 0 : 1);
