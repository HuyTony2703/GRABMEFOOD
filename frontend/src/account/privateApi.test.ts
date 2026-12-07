import { expect, it } from "vitest";
import { privateRequest } from "./privateApi";
import { render } from "../entry-server";

it("private routes render a shell without needing public Data API data", () => {
  const page = render("/bo-suu-tap", "?lang=en", null);
  expect(page.status).toBe(200);
  expect(page.markup).toContain("Collections");
  expect(page.head).toContain("noindex");
});

it("never serializes OAuth codes or tokens into SSR bootstrap data", () => {
  const result = render("/tai-khoan/callback", "?lang=en&code=private-oauth-code&access_token=private-token", []);
  expect(JSON.stringify(result.page)).not.toContain("private-oauth-code");
  expect(JSON.stringify(result.page)).not.toContain("private-token");
});

it("sends user token and rejects private data after account change", async () => {
  let active = true;
  let authorization: string | null = null;
  await expect(privateRequest("/api/collections", "user-token", () => active, {}, async (_, init) => {
    authorization = new Headers(init?.headers).get("Authorization");
    active = false;
    return Response.json([{ id: "private-id" }]);
  })).rejects.toThrow("session_changed");
  expect(authorization).toBe("Bearer user-token");
});

it("does not expose upstream error bodies", async () => {
  await expect(privateRequest("/api/collections", "token", () => true, {},
    async () => new Response("private email/token", { status: 503 }))).rejects.toThrow("upstream_unavailable");
});

it("handles a successful delete without parsing an empty body", async () => {
  expect(await privateRequest("/api/collections/123", "token", () => true, { method: "DELETE" },
    async () => new Response(null, { status: 204 }))).toBeNull();
});

it("distinguishes forbidden admin access without leaking the response body", async () => {
  await expect(privateRequest("/api/admin/catalog/restaurant", "token", () => true, {},
    async () => new Response("private-provider-details", { status: 403 }))).rejects.toThrow("forbidden");
});

it("admin route is a private SSR shell without reading catalog data", () => {
  const page = render("/quan-tri", "?lang=en", null);
  expect(page.status).toBe(200);
  expect(page.head).toContain("noindex");
});
