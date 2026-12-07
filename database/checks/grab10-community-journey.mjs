// Continuation of the same A/B collection journey; caller owns auth sessions.
import { createRequire } from "node:module";
const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { createClient } = require("@supabase/supabase-js");

export async function communityJourney({ a, b, admin, api, check, run, url, key, secret }) {
  if (!secret) throw Error("Cloud fixture cleanup key required");
  const asA = api(a), asB = api(b), asAdmin = api(admin);
  const target = "20000000-0000-0000-0000-000000000001";
  const prefix = `GRAB-10 cross ${run}`;
  const ids = new Set();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  await client.realtime.setAuth(a.token);
  const events = [];
  const channel = client.channel(`grab10-${run}`).on("postgres_changes", {
    event: "INSERT", schema: "public", table: "notifications", filter: `recipient_id=eq.${a.id}`,
  }, payload => events.push(payload.new));
  async function privileged(path, method = "GET") {
    const r = await fetch(`${url}/rest/v1/${path}`, { method,
      headers: { apikey: secret, Authorization: `Bearer ${secret}` } });
    return { status: r.status, body: r.status === 204 ? null : await r.json() };
  }
  let root;
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Realtime subscription timeout")), 20000);
      channel.subscribe(status => {
        if (status === "SUBSCRIBED") { clearTimeout(timer); resolve(); }
        if (["CHANNEL_ERROR", "TIMED_OUT"].includes(status)) { clearTimeout(timer); reject(Error("Realtime unavailable")); }
      });
    });
    check("same-session A realtime subscribed", true);
    let r = await asA("/api/comments", "POST", { kind: "restaurant", targetId: target, body: `${prefix} root` });
    root = (Array.isArray(r.body) ? r.body[0] : r.body)?.id;
    check("same-session saved target receives A comment", r.status === 201 && Boolean(root), r.status);
    if (!root) throw Error("No root ID");
    ids.add(root);
    r = await asB(`/api/comments/${root}/replies`, "POST", { body: `${prefix} reply` });
    const reply = (Array.isArray(r.body) ? r.body[0] : r.body)?.id;
    check("same-session B replies", r.status === 201 && Boolean(reply), r.status);
    if (!reply) throw Error("No reply ID");
    ids.add(reply);
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline && !events.some(e => e.kind === "comment_reply" && e.target_id === reply))
      await new Promise(resolve => setTimeout(resolve, 100));
    check("same-session A receives reply via Cloud Realtime", events.some(e => e.kind === "comment_reply" && e.target_id === reply));
    r = await asA("/api/notifications");
    const note = Array.isArray(r.body) ? r.body.find(n => n.target_id === reply && n.kind === "comment_reply") : null;
    check("same-session inbox resolves reply to saved restaurant", r.status === 200 && note?.target_path === `/quan/${target}`, r.status);
    if (!note) throw Error("No reply notification");
    const mark = await asA(`/api/notifications/${note.id}/read`, "PATCH");
    const after = await asA("/api/notifications");
    check("same-session A mark-read persists", mark.status === 200 && after.status === 200
      && Array.isArray(after.body) && Boolean(after.body.find(n => n.id === note.id)?.read_at), mark.status);
    const denied = await asB(`/api/comments/${root}`, "DELETE");
    check("same-session B cannot moderate A", [403, 404].includes(denied.status), denied.status);
    const removed = await asAdmin(`/api/comments/${root}`, "DELETE");
    check("same-session admin moderates root", removed.status === 204, removed.status);
    const gone = await privileged(`comments?select=id&id=in.(${[...ids].join(",")})`);
    check("same-session moderation cascades root and reply", gone.status === 200 && Array.isArray(gone.body) && gone.body.length === 0, gone.status);
    r = await asA("/api/notifications");
    check("same-session removal notice has no live target", r.status === 200 && Array.isArray(r.body)
      && r.body.some(n => n.kind === "comment_removed_by_admin" && n.target_id === root && n.target_path === null), r.status);
  } finally {
    await client.removeChannel(channel);
    client.realtime.disconnect();
    // Exact run UUID only. Read-back also covers create committed/response lost.
    const listed = await privileged(`comments?select=id&body=like.${encodeURIComponent(prefix)}*`);
    if (listed.status !== 200 || !Array.isArray(listed.body)) throw Error("Comment cleanup reconciliation failed");
    for (const row of listed.body) ids.add(row.id);
    for (const row of listed.body) {
      const removed = await asAdmin(`/api/comments/${row.id}`, "DELETE");
      check("cross-module cleanup comment", [204, 404].includes(removed.status), removed.status);
    }
    if (ids.size) {
      const filter = `target_kind=eq.comment&target_id=in.(${[...ids].join(",")})`;
      const deleted = await privileged(`notifications?${filter}`, "DELETE");
      const after = await privileged(`notifications?select=id&${filter}`);
      check("cross-module cleanup exact-target notifications", [200, 204].includes(deleted.status)
        && after.status === 200 && Array.isArray(after.body) && after.body.length === 0, deleted.status);
    }
    const after = await privileged(`comments?select=id&body=like.${encodeURIComponent(prefix)}*`);
    check("cross-module cleanup comments absent", after.status === 200 && Array.isArray(after.body) && after.body.length === 0, after.status);
  }
}
