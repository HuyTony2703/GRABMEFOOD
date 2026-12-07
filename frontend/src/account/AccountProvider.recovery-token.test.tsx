import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AccountProvider } from "./AccountProvider";
import { AccountPages } from "./AccountPages";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});

it("a token-hash recovery link needs no verifier and works in a fresh browser tab", async () => {
  history.replaceState(null, "", "/tai-khoan/khoi-phuc?lang=en&token_hash=fixture-token-hash&type=recovery");
  let verifyBody = "";
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "/api/client-config") return Response.json({ url: "https://example.supabase.co", key: "sb_publishable_fixture" });
    if (url.includes("/auth/v1/verify")) {
      verifyBody = String(init?.body);
      return Response.json({
        access_token: "fixture-access", refresh_token: "fixture-refresh", expires_in: 3600, token_type: "bearer",
        user: { id: "fixture-user", aud: "authenticated", app_metadata: {}, user_metadata: {} },
      });
    }
    if (url.includes("/auth/v1/user")) {
      return Response.json({ id: "fixture-user", aud: "authenticated", app_metadata: {}, user_metadata: {} });
    }
    return new Response(null, { status: 204 });
  });
  render(<AccountProvider><AccountPages path="/tai-khoan/khoi-phuc" locale="en" search="?lang=en" /></AccountProvider>);
  expect(await screen.findByRole("button", { name: "Set new password" })).toBeTruthy();
  expect(JSON.parse(verifyBody)).toMatchObject({ type: "recovery", token_hash: "fixture-token-hash" });
  expect(location.search).not.toContain("token_hash");
  expect(localStorage.length).toBe(0);
});
