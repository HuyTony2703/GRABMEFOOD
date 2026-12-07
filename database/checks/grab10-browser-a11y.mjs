// GRAB-10 integration A11Y/responsive harness.
// Starts the production SSR server against PUBLIC Cloud data (read-only) and
// inspects rendered routes in real headless Chrome. No private credentials and
// no Cloud writes. This complements grab6-browser.mjs (metadata/map/overflow).
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { routeMatches, hasHeadingSkip, fieldHasLabel } from "./grab10-a11y-contract.mjs";

const origin = "http://127.0.0.1:4241";
const cdpPort = 9370;
const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
assert(url && key, "GMF_SUPABASE_URL and GMF_SUPABASE_PUBLISHABLE_KEY are required");

const evidence = resolve("../docs/evidence/grab10-integration-2026-12-07");
mkdirSync(evidence, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const failures = [];
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failures.push({ name, detail });
}

const app = spawn(process.execPath, ["server.mjs", "--production"], {
  env: { ...process.env, PORT: "4241", GMF_PUBLIC_SITE_ORIGIN: origin }, stdio: "ignore",
});
let profile, chrome, ws, browserErrors = [];
const documentStatuses = new Map();
try {
  let page;
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(origin);
      if (r.status === 200) break;
    } catch {}
    await wait(100);
  }
  profile = mkdtempSync(join(process.env.LOCALAPPDATA, "Temp", "opencode", "grab10-a11y-"));
  chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", [
    "--headless", "--disable-gpu", "--no-first-run", `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${profile}`, "about:blank",
  ], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    try {
      page = (await (await fetch(`http://127.0.0.1:${cdpPort}/json/list`)).json()).find(p => p.type === "page");
      if (page) break;
    } catch {}
    await wait(100);
  }
  assert(page, "Chrome ready");
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Network.responseReceived" && msg.params.type === "Document") {
      documentStatuses.set(msg.params.response.url, msg.params.response.status);
    }
    if (msg.method === "Runtime.exceptionThrown") browserErrors.push("Uncaught browser exception");
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      browserErrors.push(msg.params.args.map(a => a.value ?? a.description ?? "").join(" "));
    }
    if (pending.has(msg.id)) {
      const { ok, fail, timer } = pending.get(msg.id);
      clearTimeout(timer); pending.delete(msg.id);
      if (msg.error || msg.result?.exceptionDetails) fail(new Error("CDP failed"));
      else ok(msg.result);
    }
  };
  const cdp = (method, params = {}) => new Promise((ok, fail) => {
    const callId = ++id;
    const timer = setTimeout(() => { pending.delete(callId); fail(new Error("CDP timeout")); }, 20000);
    pending.set(callId, { ok, fail, timer });
    ws.send(JSON.stringify({ id: callId, method, params }));
  });
  const evalJs = async expression => (await cdp("Runtime.evaluate", {
    expression, awaitPromise: true, returnByValue: true,
  })).result.value;
  await cdp("Runtime.enable");
  await cdp("Page.enable");
  await cdp("Network.enable");

  const pages = [
    ["discovery-vi", "/"],
    ["discovery-en-search", "/?lang=en&q=pho"],
    ["restaurant-vi", "/quan/20000000-0000-0000-0000-000000000001"],
    ["restaurant-en", "/quan/20000000-0000-0000-0000-000000000001?lang=en"],
    ["dish-en", "/quan/20000000-0000-0000-0000-000000000001/mon/30000000-0000-0000-0000-000000000001?lang=en"],
    ["article-en", "/bai-viet/bai-demo?lang=en"],
    ["selection-vi", "/tuyen-chon/tuyen-chon-demo"],
    ["account-vi", "/tai-khoan"],
    ["account-en", "/tai-khoan?lang=en"],
    ["collections-en", "/bo-suu-tap?lang=en"],
    ["notifications-en", "/thong-bao?lang=en"],
    ["admin-vi", "/quan-tri"],
    ["missing-vi", "/khong-ton-tai"],
  ];
  const viewports = [[1280, 900, false], [1440, 1000, false], [390, 844, true]];

  for (const [width, height, mobile] of viewports) {
    await cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile });
    for (const [name, path] of pages) {
      documentStatuses.delete(origin + path);
      await cdp("Page.navigate", { url: origin + path });
      let state;
      for (let attempt = 0; attempt < 100; attempt++) {
        await wait(80);
        state = await evalJs(`(() => {
          if (document.readyState !== "complete" || !document.querySelector("h1")) return null;
          const rect = el => el.getBoundingClientRect();
          const visible = el => { const s = getComputedStyle(el); const r = rect(el);
            return s.display !== "none" && s.visibility !== "hidden" && r.width > 0 && r.height > 0; };
          const name = el => (el.getAttribute("aria-label") || el.textContent || "").trim();
          const labels = [...document.querySelectorAll("input,select,textarea")].filter(visible).map(el => {
            const labelled = (${fieldHasLabel.toString()})(el);
            return {
              tag: el.tagName.toLowerCase(), type: el.getAttribute("type"), labelled,
              placeholderOnly: !labelled && Boolean(el.getAttribute("placeholder")),
            };
          });
          const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible)
            .map(h => ({ level: Number(h.tagName.slice(1)), text: h.textContent.trim().slice(0, 60) }));
          const images = [...document.querySelectorAll("img")].filter(visible);
          const iframes = [...document.querySelectorAll("iframe")];
          const controls = [...document.querySelectorAll("button,a[href],input,select,textarea")].filter(visible);
          const unnamedControls = controls.filter(el => {
            if (el.matches("input,select,textarea")) return false;
            const n = name(el) || el.getAttribute("title")
              || (el.querySelector("img")?.getAttribute("alt") || "");
            return !n;
          }).map(el => el.outerHTML.slice(0, 80));
          const parse = c => { const m = (c || "").match(/rgba?\\(([^)]+)\\)/); if (!m) return null;
            const p = m[1].split(",").map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
          const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
            return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
          const bgOf = el => { let n = el; while (n && n !== document.documentElement) {
            const s = getComputedStyle(n); const bg = parse(s.backgroundColor);
            if (bg && bg.a > 0.95) return bg; if (s.backgroundImage !== "none") return null; n = n.parentElement; }
            return { r: 255, g: 255, b: 255, a: 1 }; };
          const contrast = [];
          for (const el of [...document.querySelectorAll("h1,h2,p,a,button,label,li")].filter(visible)) {
            if (!el.textContent.trim() && !el.matches("button,a")) continue;
            const s = getComputedStyle(el); const fg = parse(s.color); const bg = bgOf(el);
            if (!fg || !bg || s.backgroundImage !== "none") continue;
            const l1 = lum(fg), l2 = lum(bg); const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
            const size = parseFloat(s.fontSize); const bold = Number(s.fontWeight) >= 700;
            const large = size >= 24 || (size >= 18.66 && bold);
            const need = large ? 3 : 4.5;
            if (ratio + 0.01 < need) contrast.push({ tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 40),
              ratio: Math.round(ratio * 100) / 100, need, size });
          }
          return {
            lang: document.documentElement.lang,
            overflow: document.documentElement.scrollWidth > innerWidth + 1,
            h1: document.querySelectorAll("h1").length,
            headings,
            pathname: location.pathname,
            page: JSON.parse(document.getElementById("catalog-page")?.textContent || "null"),
            landmarks: { main: document.querySelectorAll("main").length, header: document.querySelectorAll("header").length,
              footer: document.querySelectorAll("footer").length, nav: document.querySelectorAll("nav").length },
            unlabelledInputs: labels.filter(l => !l.labelled),
            placeholderOnlyInputs: labels.filter(l => l.placeholderOnly),
            imagesWithoutAlt: images.filter(i => !i.hasAttribute("alt")).length,
            iframesWithoutTitle: iframes.filter(f => !(f.getAttribute("title") || "").trim()).length,
            unnamedControls,
            contrastViolations: contrast.slice(0, 20),
            title: document.title,
            description: document.querySelector('meta[name="description"]')?.content ?? "",
            ogTitle: document.querySelector('meta[property="og:title"]')?.content ?? "",
            canonical: document.querySelector('link[rel="canonical"]')?.href ?? "",
          };
        })()`);
        if (state && state.title) break;
      }
      const tag = `${width}px ${name}`;
      check(`${tag}: page rendered`, Boolean(state?.title));
      if (!state) continue;
      check(`${tag}: expected route state`, routeMatches(new URL(origin + path).pathname, state.pathname, state.page),
        { kind: state.page?.kind, status: state.page?.status, pathname: state.pathname });
      check(`${tag}: document HTTP status matches expected route`,
        documentStatuses.get(origin + path) === (name === "missing-vi" ? 404 : 200),
        { status: documentStatuses.get(origin + path) });
      check(`${tag}: no horizontal overflow`, !state.overflow, { scrollWidth: state.overflow });
      check(`${tag}: exactly one h1`, state.h1 === 1, { h1: state.h1 });
      check(`${tag}: heading order has no skipped level`, !hasHeadingSkip(state.headings.map(h => h.level)), state.headings);
      check(`${tag}: has main landmark`, state.landmarks.main >= 1, state.landmarks);
      check(`${tag}: labelled form fields`, state.unlabelledInputs.length === 0, state.unlabelledInputs);
      check(`${tag}: no placeholder-only fields`, state.placeholderOnlyInputs.length === 0, state.placeholderOnlyInputs);
      check(`${tag}: images have alt`, state.imagesWithoutAlt === 0, { missing: state.imagesWithoutAlt });
      check(`${tag}: iframes have title`, state.iframesWithoutTitle === 0, { missing: state.iframesWithoutTitle });
      check(`${tag}: controls have accessible names`, state.unnamedControls.length === 0, state.unnamedControls);
      check(`${tag}: scanned text contrast heuristic`, state.contrastViolations.length === 0, state.contrastViolations);
      check(`${tag}: SEO title/description/og`, Boolean(state.title && state.description && state.ogTitle),
        { title: state.title, description: Boolean(state.description), og: Boolean(state.ogTitle) });
      check(`${tag}: canonical URL`, name === "missing-vi" || Boolean(state.canonical), { canonical: state.canonical });
      const en = path.includes("lang=en") || path.startsWith("/bai-viet/bai-demo");
      check(`${tag}: document language`, state.lang === (en ? "en" : "vi"), { lang: state.lang });
    }
  }

  // Keyboard focus visibility + sticky header obstruction at desktop.
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: origin + "/" });
  await wait(1200);
  const focus = [];
  for (let i = 0; i < 10; i++) {
    await cdp("Input.dispatchKeyEvent", { type: "rawKeyDown", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Tab", code: "Tab", windowsVirtualKeyCode: 9 });
    await wait(60);
    focus.push(await evalJs(`(() => { const el = document.activeElement; if (!el || el === document.body) return null;
      const s = getComputedStyle(el); const r = el.getBoundingClientRect();
      const header = document.querySelector("header")?.getBoundingClientRect();
      const covered = header && !el.closest("header") ? r.top < header.bottom - 1 && r.bottom > header.top && r.height > 0 : false;
      return { tag: el.tagName.toLowerCase(), text: (el.textContent || "").trim().slice(0, 30),
        outline: s.outlineStyle, outlineWidth: s.outlineWidth, boxShadow: s.boxShadow, covered,
        visible: r.width > 0 && r.height > 0 }; })()`));
  }
  const reached = focus.filter(Boolean);
  check("keyboard: Tab reaches focusable controls", reached.length >= 5, { reached: reached.length });
  check("keyboard: focus has visible outline/shadow", reached.every(f => (f.outline && f.outline !== "none" && parseFloat(f.outlineWidth) >= 1) || (f.boxShadow && f.boxShadow !== "none")), reached);
  check("keyboard: focused controls not hidden under sticky header", reached.every(f => !f.covered), reached.filter(f => f.covered));

  // 200% zoom proxy: 1280 CSS px device at 200% behaves like a 640 px CSS viewport.
  await cdp("Emulation.setDeviceMetricsOverride", { width: 640, height: 900, deviceScaleFactor: 2, mobile: false });
  await cdp("Page.navigate", { url: origin + "/" });
  await wait(1200);
  const zoom = await evalJs(`document.documentElement.scrollWidth > innerWidth + 1`);
  check("zoom 200% proxy (640 CSS px): no horizontal overflow", !zoom);

  // Reduced motion: decorative transitions are opt-in, so the reduce preference must
  // leave no running animation and no non-zero transition on form controls.
  await cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await cdp("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp("Page.navigate", { url: origin + "/" });
  await wait(1200);
  const motion = await evalJs(`(() => {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const running = document.getAnimations().filter(a => {
      const timing = a.effect && a.effect.getTiming ? a.effect.getTiming() : {};
      return (timing.duration || 0) > 0;
    }).length;
    const field = document.querySelector("input[type=search]");
    const duration = field ? getComputedStyle(field).transitionDuration : "";
    return { reduce, running, duration };
  })()`);
  check("reduced motion: preference honoured", motion?.reduce === true, motion);
  check("reduced motion: no running CSS animation", motion?.running === 0, motion);
  check("reduced motion: form transition duration is zero",
    !motion?.duration || motion.duration.split(",").every(value => parseFloat(value) === 0), motion);
  await cdp("Emulation.setEmulatedMedia", { features: [] });

  check("no uncaught browser exceptions", browserErrors.length === 0, browserErrors.slice(0, 5));
} catch (error) {
  failures.push({ name: "harness", detail: String(error?.message ?? error) });
} finally {
  try { ws?.close(); } catch {}
  for (const child of [chrome, app].filter(Boolean)) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
      await Promise.race([new Promise(ok => child.once("exit", ok)), wait(4000)]);
    }
  }
  if (profile) { try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} }
  writeFileSync(join(evidence, "a11y-results.json"), JSON.stringify({
    target: "Cloud public SSR (read-only)",
    checkedAt: new Date().toISOString(),
    checks: results.length, failures: failures.length, failed: failures, results,
  }, null, 2));
  console.log(JSON.stringify({ checks: results.length, failures: failures.length }));
  if (failures.length) { console.error(JSON.stringify(failures.slice(0, 10), null, 2)); process.exitCode = 1; }
}
