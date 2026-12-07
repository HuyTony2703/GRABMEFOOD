import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AccountProvider } from "./AccountProvider";
import { AccountPages } from "./AccountPages";
import { createAuthClient, createAuthStorage } from "./authClient";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, "", "/");
});

it("a recovery link opened in a new tab exchanges its code with the verifier stored by the requesting tab", async () => {
  // The requesting tab stores its PKCE verifier for this browser (localStorage, not the tab's sessionStorage).
  history.replaceState(null, "", "/tai-khoan");
  let recoverUrl = "";
  const requester = createAuthClient(
    { url: "https://example.supabase.co", key: "sb_publishable_fixture" },
    async input => { recoverUrl = String(input); return Response.json({}); },
    createAuthStorage(localStorage, sessionStorage));
  const sent = await requester.auth.resetPasswordForEmail("fixture@example.invalid",
    { redirectTo: `${location.origin}/tai-khoan/khoi-phuc?lang=en` });
  expect(sent.error).toBeNull();
  const flowId = new URL(recoverUrl).searchParams.get("sb_flow_id");
  expect(localStorage.length).toBeGreaterThan(0);

  // The new tab (fresh sessionStorage) opens the emailed link and only has the shared verifier.
  sessionStorage.clear();
  history.replaceState(null, "", `/tai-khoan/khoi-phuc?lang=en${flowId ? `&sb_flow_id=${flowId}` : ""}&code=fixture-code`);
  let exchangeGrant = "";
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === "/api/client-config") return Response.json({ url: "https://example.supabase.co", key: "sb_publishable_fixture" });
    if (url.includes("/auth/v1/token")) {
      exchangeGrant = url;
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
  expect(exchangeGrant).toContain("grant_type=pkce");
  expect(location.search).not.toContain("fixture-code");
  expect(sessionStorage.getItem("sb-example-auth-token")).toContain("fixture-access");
});
