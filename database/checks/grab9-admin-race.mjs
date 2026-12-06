// LOCAL ONLY. Requires a fresh replay DB with migrations through GRAB-9 10,
// before fixture checks 10/20 (no existing Auth users). Seeds only this
// container; never accepts a Cloud URL. The caller removes the owned container.
import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";

const container = process.env.GMF_LOCAL_SQL_CONTAINER || "gmf-grab9-ops-final";
if (!/^gmf-grab9-[a-z0-9-]+$/.test(container)) throw new Error("Unexpected local container");
const args = ["exec", "-i", container, "psql", "-U", "postgres", "-d", "gmfcheck", "-Atq", "-v", "ON_ERROR_STOP=1"];
const sql = query => execFileSync("docker", args, { input: query, encoding: "utf8" }).trim();
assert.equal(sql("select count(*) from auth.users;"), "0", "Use an empty local fixture DB; do not reset existing data");
const a = "97000000-0000-0000-0000-000000000001";
const b = "97000000-0000-0000-0000-000000000002";
sql(`insert into auth.users(id) values ('${a}'),('${b}');
insert into public.account_states(user_id,is_admin) values ('${a}',true),('${b}',true);`);

const sessions = [];
let ready = 0;
let release;
const barrier = new Promise(resolve => { release = resolve; });
for (const [actor, target, request] of [
  [a, b, "97000000-0000-0000-0000-000000000011"],
  [b, a, "97000000-0000-0000-0000-000000000012"],
]) {
  const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] });
  let output = "", error = "", signaled = false;
  child.stdout.on("data", chunk => {
    output += chunk;
    if (!signaled && output.includes("READY")) {
      signaled = true;
      if (++ready === 2) release();
    }
  });
  child.stderr.on("data", chunk => { error += chunk; });
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", code => resolve({ code, error }));
  });
  // Force both transactions to acquire their snapshots before the race.
  child.stdin.write("begin isolation level repeatable read; select count(*) from public.account_states; select 'READY';\n");
  sessions.push({ child, done, actor, target, request });
}
const timeout = setTimeout(() => {
  for (const s of sessions) s.child.kill();
}, 15000);
try {
  await Promise.race([barrier, ...sessions.map(s => s.done.then(() => {
    throw new Error("Session ended before barrier");
  }))]);
  for (const s of sessions) {
    s.child.stdin.end(`select set_config('request.jwt.claim.sub','${s.actor}',true);
set local role authenticated;
select public.begin_account_operation('${s.request}','${s.target}','lock');
commit;\n`);
  }
  const results = await Promise.all(sessions.map(s => s.done));
  assert.deepEqual(results.map(r => r.code).sort(), [0, 3], "Exactly one concurrent command must commit");
  assert(results.some(r => /concurrent update|serialize|NOT_ADMIN/.test(r.error)), "Loser must fail closed");
  assert.equal(sql(`select count(*) from public.account_states where is_admin and not is_locked;`), "1");
  assert.equal(sql("select count(*) from public.account_operations where status='pending';"), "1");
  console.log("PASS two-admin REPEATABLE READ race: one commit, one denial/serialization failure, one admin remains");
} finally {
  clearTimeout(timeout);
  for (const s of sessions) if (s.child.exitCode === null) s.child.kill();
}
