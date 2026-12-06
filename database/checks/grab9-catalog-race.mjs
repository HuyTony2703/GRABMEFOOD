// LOCAL ONLY. Empty test DB, no URL/Cloud credentials; caller owns the container.
import { execFileSync, spawn } from "node:child_process";
import assert from "node:assert/strict";
const container = process.env.GMF_LOCAL_SQL_CONTAINER;
if (!/^gmf-grab9-[a-z0-9-]+$/.test(container ?? "")) throw new Error("Unexpected local container");
const args = ["exec", "-i", container, "psql", "-U", "postgres", "-d", "gmfcheck", "-Atq", "-v", "ON_ERROR_STOP=1"];
const sql = input => execFileSync("docker", args, { input, encoding: "utf8" }).trim();
assert.equal(sql("select count(*) from auth.users;"), "0", "Refuse nonempty test DB");
const a = "99200000-0000-0000-0000-000000000001", b = "99200000-0000-0000-0000-000000000002";
const parent = "99200000-0000-0000-0000-000000000003", dish = "99200000-0000-0000-0000-000000000004";
sql(`insert into auth.users(id) values('${a}'),('${b}');
insert into public.account_states(user_id,is_admin) values('${a}',true),('${b}',true);
insert into public.restaurants(id,slug,name_vi,name_en,address,is_public,published_at)
 values('${parent}','catalog-race-local','R','R','Test',true,now());
insert into public.dishes(id,restaurant_id,name_vi,name_en,is_public,published_at)
 values('${dish}','${parent}','D','D',true,now());`);
const sessions = [];
let ready = 0, release;
const barrier = new Promise(ok => { release = ok; });
for (const [actor, command] of [
  [a, `public.begin_catalog_operation('99200000-0000-0000-0000-000000000005','dish','${dish}','publish','99200000-0000-0000-0000-000000000007','png')`],
  [b, `public.begin_catalog_operation('99200000-0000-0000-0000-000000000006','restaurant','${parent}','delete',null,null)`],
]) {
  const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] });
  let output = "", error = "", signaled = false;
  child.stdout.on("data", bytes => {
    output += bytes;
    if (!signaled && output.includes("READY")) { signaled = true; if (++ready === 2) release(); }
  });
  child.stderr.on("data", bytes => { error += bytes; });
  const done = new Promise((ok, fail) => {
    child.on("error", fail); child.on("close", code => ok({ code, error }));
  });
  child.stdin.write("begin isolation level repeatable read; select count(*) from public.account_states; select 'READY';\n");
  sessions.push({ child, done, actor, command });
}
const timeout = setTimeout(() => sessions.forEach(s => s.child.kill()), 15000);
try {
  await Promise.race([barrier, ...sessions.map(s => s.done.then(() => { throw new Error("Session ended before barrier"); }))]);
  for (const s of sessions) s.child.stdin.end(`select set_config('request.jwt.claim.sub','${s.actor}',true);
set local role authenticated; select ${s.command}; commit;\n`);
  const results = await Promise.all(sessions.map(s => s.done));
  assert.deepEqual(results.map(r => r.code).sort(), [0, 3], "Overlapping parent delete/child publish cannot both reserve from stale snapshots");
  assert(results.some(r => /serialize|concurrent update|TARGET_BUSY|DELETING/.test(r.error)), "Loser must fail closed");
  assert.equal(sql("select count(*) from public.catalog_operations where status='pending';"), "1");
  console.log("PASS Catalog REPEATABLE READ race: one overlapping operation commits, one fails closed");
} finally {
  clearTimeout(timeout); for (const s of sessions) if (s.child.exitCode === null) s.child.kill();
}
