import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer as createViteServer } from "vite";
import { handleApi } from "./api-proxy.mjs";

const root = process.cwd();
const production = process.argv.includes("--production");
const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? "127.0.0.1";
const vite = production
  ? undefined
  : await createViteServer({
      configFile: resolve(root, "vite.config.ts"),
      server: { middlewareMode: true },
      appType: "custom",
    });

const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

async function serveAsset(pathname, response) {
  let assetName;
  try {
    assetName = decodeURIComponent(pathname.slice("/assets/".length));
  } catch {
    response.writeHead(400, { "content-type": "text/plain; charset=utf-8" }).end("Invalid asset path");
    return;
  }
  if (!/^[\w.-]+$/.test(assetName)) {
    response.writeHead(404).end("Not found");
    return;
  }

  try {
    const filePath = resolve(root, "dist", "assets", assetName);
    const contents = await readFile(filePath);
    const extension = filePath.slice(filePath.lastIndexOf("."));
    response.writeHead(200, {
      "content-type": contentTypes[extension] ?? "application/octet-stream",
      "x-content-type-options": "nosniff",
    });
    response.end(contents);
  } catch {
    response.writeHead(404).end("Not found");
  }
}

async function renderPage(request, response) {
  const requestUrl = new URL(request.url ?? "/", "http://localhost");

  if (production && requestUrl.pathname.startsWith("/assets/")) {
    await serveAsset(requestUrl.pathname, response);
    return;
  }

  try {
    let template;
    let load;

    if (production) {
      template = await readFile(resolve(root, "dist/index.html"), "utf8");
      ({ load } = await import("./dist/server/entry-server.js"));
    } else {
      template = await readFile(resolve(root, "index.html"), "utf8");
      template = await vite.transformIndexHtml(requestUrl.pathname, template);
      ({ load } = await vite.ssrLoadModule("/src/entry-server.tsx"));
    }

    const { markup, head, status, locale, page } = await load(requestUrl.pathname, requestUrl.search, {
      url: process.env.GMF_SUPABASE_URL,
      key: process.env.GMF_SUPABASE_PUBLISHABLE_KEY,
      siteOrigin: process.env.GMF_PUBLIC_SITE_ORIGIN,
    });
    const html = template.replace('<html lang="vi">', `<html lang="${locale}">`)
      .replace("<!--ssr-head-->", () => head)
      .replace("<!--ssr-outlet-->", () => markup)
      .replace("</body>", () => `<script type="application/json" id="catalog-page">${JSON.stringify(page).replace(/</g, "\\u003c")}</script></body>`);
    response.writeHead(status, {
      "content-type": "text/html; charset=utf-8",
      "x-content-type-options": "nosniff",
      ...(page.kind === "private" ? { "cache-control": "no-store", "referrer-policy": "no-referrer" } : {}),
    });
    response.end(html);
  } catch (error) {
    vite?.ssrFixStacktrace(error);
    console.error(error);
    response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
    response.end("Internal Server Error");
  }
}

const server = createHttpServer((request, response) => {
  let pathname;
  try {
    pathname = new URL(request.url ?? "/", "http://localhost").pathname;
  } catch {
    response.writeHead(400).end("Invalid request URL");
    return;
  }
  const run = () => {
    void renderPage(request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500, { "content-type": "text/plain; charset=utf-8" });
      response.end("Internal Server Error");
    });
  };

  if (pathname.startsWith("/api/")) {
    void handleApi(request, response, {
      url: process.env.GMF_SUPABASE_URL, key: process.env.GMF_SUPABASE_PUBLISHABLE_KEY,
      backend: process.env.GMF_BACKEND_ORIGIN, siteOrigin: process.env.GMF_PUBLIC_SITE_ORIGIN,
    });
    return;
  }

  if (!production && pathname !== "/") {
    vite.middlewares(request, response, () => {
      run();
    });
    return;
  }

  run();
});

server.listen(port, host, () => {
  console.log(`GrabMeFood ${production ? "production" : "development"} server listening on http://${host}:${port}`);
});

server.on("close", () => {
  void vite?.close();
});
