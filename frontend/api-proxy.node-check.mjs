import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { handleApi } from "./api-proxy.mjs";
import { Readable } from "node:stream";

test("split multibyte UTF8 survives the proxy body", async () => {
  const bytes = Buffer.from('{"name":"Phở"}');
  const boundary = bytes.indexOf(Buffer.from("ở")) + 1;
  const req = Readable.from([bytes.subarray(0, boundary), bytes.subarray(boundary)]);
  Object.assign(req, { url: "/api/collections", method: "POST", headers: { host: "localhost" } });
  let forwarded;
  const res = { writeHead() {}, end() {} };
  await handleApi(req, res, { request: async (_, options) => {
    forwarded = JSON.parse(options.body);
    return Response.json([]);
  } });
  assert.equal(forwarded.name, "Phở");
});

test("proxy forwards caller auth only, strips cookies and blocks arbitrary paths", async () => {
  let forwarded;
  const app = createServer((req, res) => void handleApi(req, res, {
    url: "https://example.supabase.co", key: "sb_publishable_test",
    backend: "http://127.0.0.1:8080",
    request: async (url, options) => {
      forwarded = { url: String(url), options };
      return Response.json([{ name: "Owned" }]);
    },
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${app.address().port}`;
  try {
    const response = await fetch(origin + "/api/collections", {
      headers: { Authorization: "Bearer user-token", Cookie: "private=secret" },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(forwarded.options.headers.Authorization, "Bearer user-token");
    assert.equal(forwarded.options.headers.Cookie, undefined);
    assert.equal((await fetch(origin + "/api/arbitrary")).status, 404);
    assert.equal((await fetch(origin + "/api/collections", { headers: { Origin: "https://evil.example" } })).status, 403);
    const config = await (await fetch(origin + "/api/client-config")).json();
    assert.equal(config.key, "sb_publishable_test");
  } finally { await new Promise(ok => app.close(ok)); }
});

test("community and inbox paths forward the query string, admin paths stay closed", async () => {
  let forwarded;
  const app = createServer((req, res) => void handleApi(req, res, {
    url: "https://example.supabase.co", key: "sb_publishable_test",
    backend: "http://127.0.0.1:8080",
    request: async (url, options) => {
      forwarded = { url: String(url), options };
      return Response.json([]);
    },
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${app.address().port}`;
  try {
    const list = await fetch(origin + "/api/comments?kind=restaurant&targetId=00000000-0000-0000-0000-000000000003");
    assert.equal(list.status, 200);
    assert.equal(new URL(forwarded.url).pathname, "/api/comments");
    assert.equal(new URL(forwarded.url).searchParams.get("kind"), "restaurant");
    assert.equal((await fetch(origin + "/api/notifications/00000000-0000-0000-0000-000000000007/read", { method: "PATCH" })).status, 200);
    assert.equal((await fetch(origin + "/api/notifications/read-all", { method: "POST" })).status, 200);
    assert.equal((await fetch(origin + "/api/admin/notifications", { method: "POST", body: "{}" })).status, 200);
    assert.equal((await fetch(origin + "/api/admin/other", { method: "POST", body: "{}" })).status, 404);
  } finally { await new Promise(ok => app.close(ok)); }
});

test("client config never exposes an elevated key", async () => {  const app = createServer((req, res) => void handleApi(req, res, {
    url: "https://example.supabase.co", key: "sb_secret_forbidden",
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  try {
    const r = await fetch(`http://127.0.0.1:${app.address().port}/api/client-config`);
    assert.equal(r.status, 503);
    assert.equal((await r.text()).includes("sb_secret"), false);
  } finally { await new Promise(ok => app.close(ok)); }
});

test("catalog admin proxy allows only catalog kinds and visibility paths", async () => {
  const forwarded = [];
  const app = createServer((req, res) => void handleApi(req, res, {
    backend: "http://127.0.0.1:8080",
    request: async (url, options) => {
      forwarded.push({ path: new URL(url).pathname, options });
      return Response.json([]);
    },
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${app.address().port}`;
  try {
    for (const kind of ["restaurant", "dish", "article", "editorial_selection"]) {
      assert.equal((await fetch(`${origin}/api/admin/catalog/${kind}`)).status, 200);
    }
    const path = "/api/admin/catalog/restaurant/00000000-0000-0000-0000-000000000003/visibility";
    assert.equal((await fetch(origin + path, {
      method: "PATCH", headers: { Authorization: "Bearer caller" }, body: '{"visible":false}',
    })).status, 200);
    assert.equal(forwarded.at(-1).options.headers.Authorization, "Bearer caller");
    assert.equal(forwarded.at(-1).options.body, '{"visible":false}');
    assert.equal((await fetch(origin + "/api/admin/catalog/article", {
      method: "POST", body: '{"title_vi":"Tiêu đề"}',
    })).status, 200);
    assert.equal((await fetch(origin + "/api/admin/catalog/restaurant/00000000-0000-0000-0000-000000000003", {
      method: "PATCH", body: '{"name_vi":"Tên mới"}',
    })).status, 200);
    assert.equal(forwarded.at(-1).options.body, '{"name_vi":"Tên mới"}');
    const count = forwarded.length;
    for (const suffix of ["account_states", "restaurant/not-a-uuid/visibility", "restaurant/delete-all"]) {
      assert.equal((await fetch(`${origin}/api/admin/catalog/${suffix}`)).status, 404);
    }
    assert.equal(forwarded.length, count);
  } finally { await new Promise(ok => app.close(ok)); }
});

test("catalog relation paths are whitelisted without opening unrelated kinds or Auth Admin", async () => {
  const forwarded = [];
  const app = createServer((req, res) => void handleApi(req, res, {
    request: async (url, options) => {
      forwarded.push({ path: new URL(url).pathname, options });
      return Response.json([]);
    },
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${app.address().port}`;
  const id = "00000000-0000-0000-0000-000000000003";
  try {
    for (const path of ["/areas", `/restaurant/${id}/areas`, `/editorial_selection/${id}/items`]) {
      assert.equal((await fetch(origin + "/api/admin/catalog" + path)).status, 200);
    }
    for (const path of [`/restaurant/${id}/areas/${id}`, `/editorial_selection/${id}/items/dish/${id}`]) {
      assert.equal((await fetch(origin + "/api/admin/catalog" + path, {
        method: "DELETE", headers: { Authorization: "Bearer caller" },
      })).status, 200);
      assert.equal(forwarded.at(-1).options.headers.Authorization, "Bearer caller");
    }
    const count = forwarded.length;
    for (const path of [`/restaurant/${id}/areas/not-a-uuid`, `/editorial_selection/${id}/items/user/${id}`, "/users"]) {
      assert.equal((await fetch(origin + "/api/admin/catalog" + path)).status, 404);
    }
    assert.equal(forwarded.length, count);
  } finally { await new Promise(ok => app.close(ok)); }
});

test("account lifecycle exposes commands and receipts but never server completion RPC", async () => {
  const paths = [];
  const app = createServer((req, res) => void handleApi(req, res, {
    request: async (url, options) => {
      paths.push({ path: new URL(url).pathname, options });
      return Response.json({ status: "partial" }, { status: 202 });
    },
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${app.address().port}`;
  const id = "00000000-0000-0000-0000-000000000003";
  try {
    const response = await fetch(`${origin}/api/admin/accounts/${id}/operations`, {
      method: "POST", headers: { Authorization: "Bearer caller" }, body: '{"action":"unlock"}',
    });
    assert.equal(response.status, 202);
    assert.equal(paths.at(-1).options.headers.Authorization, "Bearer caller");
    assert.equal((await fetch(`${origin}/api/admin/account-operations/${id}`)).status, 202);
    assert.equal((await fetch(`${origin}/api/admin/account-operations/${id}/complete`, { method: "POST" })).status, 404);
    assert.equal((await fetch(`${origin}/api/admin/accounts/arbitrary/operations`, { method: "POST" })).status, 404);
  } finally { await new Promise(ok => app.close(ok)); }
});

test("catalog lifecycle allows only caller commands and receipt reads", async () => {
  const paths = [];
  const app = createServer((req, res) => void handleApi(req, res, {
    request: async (url, options) => { paths.push({ url, options }); return Response.json({ status: "partial" }, { status: 202 }); },
  }));
  await new Promise(ok => app.listen(0, "127.0.0.1", ok));
  const origin = `http://127.0.0.1:${app.address().port}`, id = "98000000-0000-0000-0000-000000000003";
  try {
    assert.equal((await fetch(`${origin}/api/admin/catalog/restaurant/${id}/operations`, {
      method: "POST", headers: { Authorization: "Bearer caller" }, body: '{"action":"delete"}',
    })).status, 202);
    assert.equal(paths.at(-1).options.headers.Authorization, "Bearer caller");
    assert.equal((await fetch(`${origin}/api/admin/catalog-operations/${id}`)).status, 202);
    assert.equal((await fetch(`${origin}/api/admin/catalog-operations/${id}/finish`, { method: "POST" })).status, 404);
    assert.equal((await fetch(`${origin}/api/admin/catalog/accounts/${id}/operations`, { method: "POST" })).status, 404);
  } finally { await new Promise(ok => app.close(ok)); }
});
