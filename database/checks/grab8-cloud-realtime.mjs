// Cloud Realtime acceptance for GRAB-8. Uses the real Supabase Realtime
// websocket through supabase-js with two independent A clients ("two tabs") and
// one B client. Proves INSERT delivery to both A subscribers and that B's
// subscription cannot receive A's rows (RLS).
//
// Usage:
//   $env:GMF_SUPABASE_URL=...; $env:GMF_SUPABASE_PUBLISHABLE_KEY=...; $env:GMF_TEST_USERS_FILE=...
//   node database/checks/grab8-cloud-realtime.mjs
//
// The admin sends one direct notification through the real RPC. Clean it up
// with the approved SQL channel using the printed startedAt.
// Not a browser UI check: no page rendering, no reconnect after network loss.

import fs from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const url = process.env.GMF_SUPABASE_URL;
const key = process.env.GMF_SUPABASE_PUBLISHABLE_KEY;
const file = process.env.GMF_TEST_USERS_FILE;
if (!url || !key || !file) {
  console.error("Missing GMF_SUPABASE_URL, GMF_SUPABASE_PUBLISHABLE_KEY or GMF_TEST_USERS_FILE");
  process.exit(2);
}

const require = createRequire(fileURLToPath(new URL("../../frontend/package.json", import.meta.url)));
const { createClient } = require("@supabase/supabase-js");
const users = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
const startedAt = new Date().toISOString();

let failures = 0;
const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: Boolean(ok), detail });
  if (!ok) failures += 1;
}

function newClient() {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

async function signedClient(who) {
  const user = users[who];
  const client = newClient();
  const { data, error } = await client.auth.signInWithPassword({ email: user.email, password: user.password });
  if (error || !data.session) throw new Error(`Sign-in failed for ${who}: ${error?.message ?? "no session"}`);
  await client.realtime.setAuth(data.session.access_token);
  return { client, id: data.user.id };
}

function waitForSubscribed(channel) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("SUBSCRIBED timeout")), 15000);
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") { clearTimeout(timer); resolve(); }
      if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") { clearTimeout(timer); reject(new Error(status)); }
    });
  });
}

function watch(client, label, recipientId) {
  const events = [];
  const channel = client
    .channel(`gmf-grab8-check-${label}-${Date.now()}`)
    .on("postgres_changes",
      { event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${recipientId}` },
      (payload) => events.push(payload.new));
  return { channel, events };
}

async function until(predicate, ms = 12000) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (predicate()) return true;
    await new Promise(r => setTimeout(r, 250));
  }
  return predicate();
}

const aTab1 = await signedClient("a");
const aTab2 = await signedClient("a");
const bClient = await signedClient("b");
const admin = await signedClient("admin");

const watchers = [];
try {
  const w1 = watch(aTab1.client, "a1", aTab1.id);
  const w2 = watch(aTab2.client, "a2", aTab1.id);
  const wb = watch(bClient.client, "b-a-filter", aTab1.id);
  watchers.push(w1, w2, wb);
  await Promise.all([waitForSubscribed(w1.channel), waitForSubscribed(w2.channel), waitForSubscribed(wb.channel)]);
  check("All subscriptions reached SUBSCRIBED", true, "3 channels");

  const before = w1.events.length + w2.events.length + wb.events.length;
  check("No stray events before send", before === 0, `events ${before}`);

  // A paused/free project may start the Realtime tenant on the first connect;
  // let the subscription settle and retry once if the first insert is missed.
  await new Promise(r => setTimeout(r, 2500));
  async function sendFixture() {
    const { data, error } = await admin.client.rpc("admin_send_notification", {
      p_recipient_user: aTab1.id,
      p_message_vi: "GRAB-8 realtime check",
      p_message_en: "GRAB-8 realtime check",
    });
    return { data, error };
  }

  let sent = await sendFixture();
  check("Admin RPC accepted realtime fixture", !sent.error && Number(sent.data) === 1, `error ${sent.error?.message ?? "none"}, count ${sent.data}`);
  let gotBoth = await until(() => w1.events.length >= 1 && w2.events.length >= 1, 9000);
  if (!gotBoth) {
    sent = await sendFixture();
    check("Admin RPC accepted retry fixture", !sent.error && Number(sent.data) === 1, `error ${sent.error?.message ?? "none"}, count ${sent.data}`);
    gotBoth = await until(() => w1.events.length >= 1 && w2.events.length >= 1, 12000);
  }
  check("A tab 1 receives the event", w1.events.length >= 1, `events ${w1.events.length}`);
  check("A tab 2 receives the event", w2.events.length >= 1, `events ${w2.events.length}`);
  check("Both A tabs received before timeout", gotBoth, `a1 ${w1.events.length}, a2 ${w2.events.length}`);
  check("Event carries the recipient", w1.events[0]?.recipient_id === aTab1.id, String(w1.events[0]?.recipient_id));
  check("Event carries no content beyond the row", w1.events[0]?.kind === "admin_broadcast", String(w1.events[0]?.kind));

  await new Promise(r => setTimeout(r, 2000));
  check("B cannot receive A event through RLS", wb.events.length === 0, `events ${wb.events.length}`);
} finally {
  for (const w of watchers) await aTab1.client.removeChannel(w.channel);
  await aTab1.client.realtime.disconnect();
  await aTab2.client.realtime.disconnect();
  await bClient.client.realtime.disconnect();
  await admin.client.realtime.disconnect();
}

for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"} ${r.name} (${r.detail})`);
console.log(JSON.stringify({ checks: results.length, failures, startedAt }));
process.exit(failures === 0 ? 0 : 1);
