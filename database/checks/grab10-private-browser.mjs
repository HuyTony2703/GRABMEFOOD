// Supplemental read-only GRAB-10 authenticated browser checks. Run from repo root.
// Credentials remain in the approved external file; no DOM/account text is saved.
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { createServer } from "node:http";

const site = "http://127.0.0.1:4396", port = 9387;
const evidence = resolve("docs/evidence/grab10-integration-2026-12-07");
const users = JSON.parse(readFileSync(process.env.GMF_TEST_USERS_FILE ??
  "C:/Users/HUY/AppData/Local/Temp/opencode/gmf-test-users.json", "utf8").replace(/^\uFEFF/, ""));
const checks = [], views = [], errors = [];
const wait = ms => new Promise(ok => setTimeout(ok, ms));
const check = (name, ok, detail) => checks.push({ name, pass: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
let chrome, profile, ws, failure, cleaned = false, id = 0;
const pending = new Map();
const cdp = (method, params = {}) => new Promise((ok, fail) => {
  const call = ++id;
  const timer = setTimeout(() => { pending.delete(call); fail(Error(`CDP timeout: ${method}`)); }, 30000);
  pending.set(call, { ok, fail, timer }); ws.send(JSON.stringify({ id: call, method, params }));
});
const js = async expression => (await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result.value;
async function until(expression) {
  for (let i = 0; i < 240; i++) { if (await js(expression)) return; await wait(150); }
  errors.push({diagnostic:await js(`({path:location.pathname,sessionKeyPresent:Object.keys(sessionStorage).some(k=>k.endsWith("-auth-token")),hasLogin:!!document.querySelector('input[name=email]'),hasSignIn:document.body.innerText.includes("Sign in"),hasAccountError:document.body.innerText.includes("Unable")})`)});
  throw Error("Expected browser state not reached (DOM intentionally not logged)");
}
async function navigate(path) {
  await cdp("Page.navigate", { url: site + path });
  await until(`location.pathname===${JSON.stringify(path.split("?")[0])}&&document.readyState==="complete"&&!!document.querySelector("h1")`);
}
async function login(who, target) {
  await cdp("Network.clearBrowserCookies");
  await cdp("Storage.clearDataForOrigin", { origin: site, storageTypes: "all" });
  await navigate(`/tai-khoan?lang=en&returnTo=${encodeURIComponent(target + "?lang=en")}`);
  await until(`!!document.querySelector('input[name="email"]')`);
  for (const name of ["email", "password"]) await js(`(()=>{
    const e=document.querySelector('input[name="${name}"]');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,${JSON.stringify(users[who][name])});
    e.dispatchEvent(new Event("input",{bubbles:true}));})()`);
  await js(`[...document.querySelectorAll("button")].find(e=>e.textContent==="Sign in with email").click()`);
  await until(`location.pathname===${JSON.stringify(target)}&&${target === "/quan-tri" ? '!!document.querySelector("#admin-kind")' : target === "/random" ? '!!document.querySelector("fieldset")' : target === "/thong-bao" ? 'document.body.innerText.includes("unread notification")||document.body.innerText.includes("No notifications")' : '!!document.querySelector(\'input[name="name"]\')'}`);
  check(`${who}: real browser Auth login and private route`, true);
  check(`${who}: session storage token retained`, await js(`Object.keys(sessionStorage).some(k=>k.endsWith("-auth-token"))`));
}
async function shot(name) {
  // Never record account identifiers. Mask any email text/input before capture.
  await js(`(()=>{for(const e of document.querySelectorAll("input[type=email]"))e.value="";
    const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
    while(n=w.nextNode())if(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/i.test(n.textContent))n.parentElement.style.visibility="hidden";})()`);
  const image = await cdp("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
  writeFileSync(join(evidence, `private-${name}.png`), Buffer.from(image.data, "base64"));
}
async function keyboard(tag) {
  await js(`document.activeElement?.blur();window.scrollTo(0,0)`);
  const samples = [];
  for (const [reverse, count] of [[false, 28], [true, 12]]) {
    for (let i = 0; i < count; i++) {
      await cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: reverse ? 8 : 0 });
      await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9, modifiers: reverse ? 8 : 0 });
      await wait(15);
      samples.push(await js(`(()=>{const e=document.activeElement;if(!e||e===document.body)return null;
        const r=e.getBoundingClientRect(),s=getComputedStyle(e),x=Math.max(0,Math.min(innerWidth-1,r.left+r.width/2)),
        y=Math.max(0,Math.min(innerHeight-1,r.top+r.height/2)),top=document.elementFromPoint(x,y);
        return {tag:e.tagName,id:e.id||null,visible:r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.left>=-1&&r.right<=innerWidth+1,
          unobscured:!!top&&(e===top||e.contains(top)||top.contains(e)),indicator:(s.outlineStyle!=="none"&&parseFloat(s.outlineWidth)>=1)||s.boxShadow!=="none"};})()`));
    }
  }
  const reached = samples.filter(Boolean);
  check(`${tag}: Tab/ShiftTab reaches controls`, reached.length >= 10);
  check(`${tag}: sampled focus visible and unobscured`, reached.every(x => x.visible && x.unobscured), reached.filter(x => !x.visible || !x.unobscured));
  check(`${tag}: sampled focus indicator`, reached.every(x => x.indicator), reached.filter(x => !x.indicator));
}
async function inspect(name, path, width, height) {
  await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  if (await js("location.pathname") !== path.split("?")[0]) await navigate(path);
  await until(name === "collections" ? `!!document.querySelector('input[name="name"]')` : name === "random" ? `!!document.querySelector("fieldset")` : name === "admin" ? `!!document.querySelector("#admin-kind")` : `!!document.querySelector(".notifications")||document.body.innerText.includes("unread notification")||document.body.innerText.includes("No notifications")`);
  await until(`!document.querySelector('[aria-busy="true"]')&&!/Loading|Working…/.test([...document.querySelectorAll('[role=status]')].map(e=>e.textContent).join(" "))`);
  await wait(500);
  const state = await js(`(()=>{
    const visible=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.display!=="none"&&s.visibility!=="hidden"};
    const refs=e=>{const ids=(e.getAttribute("aria-labelledby")||"").trim().split(/\\s+/).filter(Boolean);
      return ids.length>0&&ids.every(id=>document.getElementById(id)?.textContent.trim())};
    const named=e=>!!(e.getAttribute("aria-label")?.trim()||refs(e)||(e.labels&&[...e.labels].some(l=>l.textContent.trim())));
    const levels=[...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible).map(e=>+e.tagName.slice(1));
    const text=document.body.innerText;
    return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,h1:document.querySelectorAll("h1").length,levels,
      main:document.querySelectorAll("main").length,unlabelled:[...document.querySelectorAll("input,select,textarea")].filter(visible).filter(e=>!named(e)).map(e=>({tag:e.tagName,type:e.type})),
      invalidReferences:[...document.querySelectorAll("[aria-labelledby],[aria-describedby]")].flatMap(e=>["aria-labelledby","aria-describedby"].flatMap(a=>(e.getAttribute(a)||"").split(/\\s+/).filter(Boolean).filter(id=>!document.getElementById(id)))),
      unnamedButtons:[...document.querySelectorAll("button")].filter(visible).filter(e=>!(e.textContent.trim()||e.getAttribute("aria-label")?.trim()||refs(e))).length,
      dialogs:document.querySelectorAll('dialog[open],[role=dialog]').length,
      states:{emptyCollections:text.includes("No collections yet."),emptyNotifications:text.includes("No notifications"),loading:!!document.querySelector('[aria-busy="true"]'),alerts:document.querySelectorAll('[role=alert]').length,adminLoadError:text.includes("Unable to verify access or load content.")}};})()`);
  const tag = `${name}-${width}`;
  views.push({ name, width, state });
  check(`${tag}: authenticated surface present`, await js(name === "collections" ? `!!document.querySelector('input[name="name"]')` : name === "random" ? `!!document.querySelector("fieldset")` : name === "admin" ? `!!document.querySelector("#admin-kind")` : `!!document.querySelector(".notifications")||document.body.innerText.includes("unread notification")||document.body.innerText.includes("No notifications")`));
  if (name === "admin") check(`${tag}: admin content loaded, not only error shell`,
    !state.states.adminLoadError && await js(`!!document.querySelector(".admin-list")`));
  check(`${tag}: no horizontal overflow`, state.scrollWidth <= state.width + 1);
  check(`${tag}: semantic heading/main`, state.h1 === 1 && state.main === 1 && state.levels.every((n,i,a)=>i===0||n<=a[i-1]+1), state.levels);
  check(`${tag}: labels and ARIA references`, state.unlabelled.length === 0 && state.invalidReferences.length === 0 && state.unnamedButtons === 0, { unlabelled: state.unlabelled, invalidReferences: state.invalidReferences, unnamedButtons: state.unnamedButtons });
  await keyboard(tag);
  await js("window.scrollTo(0,0);document.activeElement?.blur()");
  await shot(tag);
}
try {
  const config = await (await fetch(site + "/api/client-config")).json();
  if (config.url !== "https://bdhavbwmxbttymerizvx.supabase.co") throw Error("Unapproved target");
  const probe = createServer();
  await new Promise((ok,fail)=>{probe.once("error",fail);probe.listen(port,"127.0.0.1",ok)});
  await new Promise(ok=>probe.close(ok));
  profile = mkdtempSync(join(process.env.LOCALAPPDATA,"Temp","opencode","grab10-private-"));
  chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe",
    ["--headless","--disable-gpu","--no-first-run",`--remote-debugging-port=${port}`,"--remote-debugging-address=127.0.0.1",`--user-data-dir=${profile}`,"about:blank"], { stdio:"ignore" });
  let page;
  for(let i=0;i<100;i++){try{page=(await(await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(p=>p.type==="page")}catch{}if(page)break;await wait(100)}
  if(!page)throw Error("Chrome unavailable");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=fail});
  ws.onmessage = event => {
    const m=JSON.parse(event.data);
    if(m.method==="Runtime.exceptionThrown")errors.push("uncaught runtime exception");
    if(m.method==="Network.responseReceived"&&(m.params.response.url.startsWith(site+"/api/")||m.params.response.url.includes("/auth/v1/")))
      errors.push({ endpoint: new URL(m.params.response.url).pathname, status: m.params.response.status });
    const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);
    if(m.error||m.result?.exceptionDetails)p.fail(Error("CDP failed; sensitive details suppressed"));else p.ok(m.result);
  };
  await cdp("Runtime.enable");await cdp("Page.enable");await cdp("Network.enable");
  for(const [name,path] of [["collections","/bo-suu-tap?lang=en"],["random","/random?lang=en"],["notifications","/thong-bao?lang=en"]]) {
    await login("a",path.split("?")[0]);
    for(const [w,h] of [[390,844],[1280,900],[1440,1000],[640,900]])await inspect(name,path,w,h);
  }
  await login("admin","/quan-tri");
  for(const [w,h] of [[390,844],[1280,900],[1440,1000],[640,900]])await inspect("admin","/quan-tri?lang=en",w,h);
  if (await js(`document.body.innerText.includes("Unable to verify access or load content.")`)) {
    await js(`[...document.querySelectorAll("button")].find(e=>e.textContent==="Reload list")?.click()`);
    await until(`!document.querySelector('[aria-busy="true"]')&&!document.body.innerText.includes("Loading content…")`);
    await wait(1200);
    await shot("admin-retry-640");
    views.push({name:"admin-read-only-retry",width:640,state:await js(`({alert:!!document.querySelector('[role=alert]'),contentList:!!document.querySelector(".admin-list")})`)});
  }
  check("no uncaught browser exceptions", !errors.some(e=>typeof e==="string"));
} catch(e) { failure = e.message; }
finally {
  try{await cdp("Browser.close")}catch{}
  ws?.close();
  if(chrome&&chrome.exitCode===null){await Promise.race([new Promise(ok=>chrome.once("exit",ok)),wait(3000)]);if(chrome.exitCode===null)chrome.kill();}
  await wait(500);
  if(profile){try{rmSync(profile,{recursive:true,force:true,maxRetries:10,retryDelay:300});cleaned=true}catch{failure??="Owned Chrome profile cleanup failed"}}
  const result={scope:"Real Chrome CDP, real Auth, existing frontend4396 -> Spring4399 -> approved Supabase; GET-only application inspection",checks,views,
    failures:checks.filter(c=>!c.pass).length+(failure?1:0),failure:failure??null,profileRemoved:cleaned,networkStatuses:errors,
    limitations:["640 CSS px is a reflow proxy, NOT true browser 200% zoom.","Keyboard samples: 28 Tab then 12 ShiftTab per route/viewport; not exhaustive assistive-technology testing.","No Cloud fixtures/mutations, error injection, random POST, or notification mark-read performed.","Only observed loading/empty/error states are recorded; no inferred state coverage. Loading was awaited, not captured.","Admin load errors are recorded as actual visible errors, not a successful loaded-admin acceptance.","CollectionDemoDialog is unmounted on these production routes. Native Escape, modal trap/restore not applicable here; no unused demo was mounted; unit close is not Escape proof.","No full WCAG, contrast, screen-reader, real-device or cross-browser conformance claim."]};
  writeFileSync(join(evidence,"private-browser-results.json"),JSON.stringify(result,null,2));
  console.log(JSON.stringify({checks:checks.length,failures:result.failures,profileRemoved:cleaned}));
  process.exitCode=result.failures?1:0;
}
