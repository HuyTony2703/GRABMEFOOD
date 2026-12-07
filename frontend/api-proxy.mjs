// Same-origin BFF transport only; business rules remain in the single Spring app.
export async function handleApi(req, res, config = {}) {
  const reply = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify(body));
  };
  try {
    const pathname = new URL(req.url, "http://localhost").pathname;
    if (req.headers.origin && req.headers.origin !== `http://${req.headers.host}`
      && req.headers.origin !== config.siteOrigin) return reply(403, { error: "origin_denied" });
    if (pathname === "/api/client-config" && req.method === "GET") {
      let anon = false;
      try { anon = JSON.parse(Buffer.from((config.key ?? "").split(".")[1], "base64url")).role === "anon"; } catch {}
      if (!config.url || !(config.key?.startsWith("sb_publishable_") || anon)) {
        return reply(503, { error: "auth_not_configured" });
      }
      return reply(200, { url: config.url, key: config.key });
    }
    const catalogAdminPath = /^\/api\/admin\/catalog\/(?:restaurant|dish|article|editorial_selection)(?:\/[0-9a-f-]{36}(?:\/visibility)?)?$/.test(pathname);
    const catalogRelationPath = /^\/api\/admin\/catalog\/(?:areas|restaurant\/[0-9a-f-]{36}\/areas(?:\/[0-9a-f-]{36})?|editorial_selection\/[0-9a-f-]{36}\/items(?:\/(?:restaurant|dish)\/[0-9a-f-]{36})?)$/.test(pathname);
    const accountLifecyclePath = /^\/api\/admin\/(?:accounts\/[0-9a-f-]{36}\/operations|account-operations\/[0-9a-f-]{36})$/.test(pathname);
    const catalogLifecyclePath = /^\/api\/admin\/(?:catalog\/(?:restaurant|dish|article|editorial_selection)\/[0-9a-f-]{36}\/operations|catalog-operations\/[0-9a-f-]{36})$/.test(pathname);
    if (!catalogAdminPath && !catalogRelationPath && !accountLifecyclePath && !catalogLifecyclePath && !/^\/api\/(?:random|collections(?:\/[0-9a-f-]{36}(?:\/items(?:\/(?:restaurant|dish)\/[0-9a-f-]{36})?)?)?|comments(?:\/[0-9a-f-]{36}(?:\/replies)?)?|notifications(?:\/[0-9a-f-]{36}\/read|\/read-all)?|admin\/notifications)$/.test(pathname)) {
      return reply(404, { error: "not_found" });
    }
    if (!["GET", "POST", "PATCH", "DELETE"].includes(req.method)) return reply(405, { error: "method_not_allowed" });
    const chunks = [];
    let bytes = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buffer.length;
      if (bytes > 65536) return reply(413, { error: "request_too_large" });
      chunks.push(buffer);
    }
    let body;
    try { body = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)); }
    catch { return reply(400, { error: "invalid_request" }); }
    const backend = new URL(config.backend ?? "http://127.0.0.1:8080");
    const search = new URL(req.url, "http://localhost").search;
    // No caller-controlled proxy destination, redirects, cookies or Set-Cookie.
    const upstream = await (config.request ?? fetch)(new URL(pathname + search, backend), {
      method: req.method, redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { "Content-Type": "application/json", Authorization: req.headers.authorization ?? "" },
      body: ["POST", "PATCH"].includes(req.method) ? body : undefined,
    });
    const text = upstream.status === 204 ? "" : await upstream.text();
    res.writeHead(upstream.status, { "Content-Type": "application/json", "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff" });
    res.end(text);
  } catch { if (!res.headersSent) reply(503, { error: "upstream_unavailable" }); else res.end(); }
}
