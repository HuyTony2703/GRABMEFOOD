import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";

// Exercise the real executable with an isolated transport, never real Cloud.
const script = resolve("database/checks/grab10-cloud-journey.mjs");
function run(scenario) {
  const dir = mkdtempSync(join(process.env.LOCALAPPDATA, "Temp/opencode/grab10-regression-"));
  try {
    writeFileSync(join(dir, "users.json"), JSON.stringify({
      a: { email: "a@example.invalid", password: "fake" },
      b: { email: "b@example.invalid", password: "fake" },
    }));
    const preload = `
const scenario = ${JSON.stringify(scenario)};
const rows = {a: [], b: []}; let creates = 0;
globalThis.fetch = async (input, init = {}) => {
 const path = new URL(input).pathname, method = init.method || "GET";
 const body = init.body ? JSON.parse(init.body) : {};
 const who = init.headers?.Authorization?.endsWith("b") ? "b" : "a";
 const json = (body, status = 200) => Response.json(body, {status});
 if (path.includes("/auth/")) {const w=body.email.startsWith("b")?"b":"a";return json({access_token:w,user:{id:w}});}
 if (path === "/api/collections") {
   if(method === "POST") {
     const row={id:who+"-collection",name:body.name,kind:body.kind}; rows[who].push(row); creates++;
     if(scenario==="lost-create" && creates===1) throw Error("response lost after commit");
     return json([row],201);
   }
   if(scenario==="bad-list" && who==="b") return json({error:"unavailable"},503);
   return json(rows[who]);
 }
 const match=/^\\/api\\/collections\\/([^/]+)(\\/items)?$/.exec(path);
 if(match) {
   const own=rows[who].some(r=>r.id===match[1]);
   if(!own) {
     if(scenario==="cross-mutates" && method==="DELETE")
       for(const owner of ["a","b"]) rows[owner]=rows[owner].filter(r=>r.id!==match[1]);
     return json({},404);
   }
   if(method==="DELETE") {
     if(scenario==="delete-failed") return json({},503);
     rows[who]=rows[who].filter(r=>r.id!==match[1]);return new Response(null,{status:204});
   }
   if(method==="POST") return json({state:"saved"},201);
   return json([]);
 }
 if(path==="/api/random") return json({state:"empty"});
 return json({},404);
};
process.on("exit",()=>{ console.log("FIXTURE_REMAINING="+Object.values(rows).flat().length); });
`;
    writeFileSync(join(dir, "transport.mjs"), preload);
    const child = spawnSync(process.execPath, ["--import", pathToFileURL(join(dir, "transport.mjs")).href, script], {
      cwd: dir, encoding: "utf8", env: { ...process.env,
        GMF_SUPABASE_URL: "https://example.invalid", GMF_SUPABASE_PUBLISHABLE_KEY: "fake",
        GMF_TEST_USERS_FILE: join(dir, "users.json"), GMF_SPRING_URL: "http://fixture.invalid",
        GMF_GRAB10_CROSS_MODULE: "0",
      },
    });
    let evidence;
    try { evidence = JSON.parse(readFileSync(join(dir, "docs/evidence/grab10-integration-2026-12-07/cloud-journey-results.json"), "utf8")); } catch {}
    return { ...child, evidence };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("failed DELETE must not report cleaned true", () => {
  const result = run("delete-failed");
  assert.match(result.stdout, /"cleaned":false/);
  assert.ok(result.evidence.results.some(r => !r.ok && /cleanup/i.test(r.name)));
});
test("malformed B list must fail isolation instead of becoming an empty list", () => {
  const result = run("bad-list");
  assert.equal(result.evidence.results.find(r => r.name === "B list excludes A collection")?.ok, false);
});
test("lost create response is reconciled by exact run name and cleanup still writes evidence", () => {
  const result = run("lost-create");
  assert.match(result.stdout, /FIXTURE_REMAINING=0/);
  assert.ok(result.evidence?.results.some(r => !r.ok && r.name === "journey transport failure"));
});
test("denial status must not hide cross-owner destructive side effects", () => {
  const result = run("cross-mutates");
  assert.equal(result.evidence.results.find(r => r.name === "B collection unchanged after denied mutations")?.ok, false);
});
