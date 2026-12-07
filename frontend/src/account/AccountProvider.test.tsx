import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AccountProvider } from "./AccountProvider";
import { AccountPages } from "./AccountPages";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); history.replaceState(null, "", "/"); });

it("a failed email callback still offers login instead of a fatal account loading error", async () => {
  history.replaceState(null, "", "/tai-khoan/callback?code=expired-test-code");
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => String(input) === "/api/client-config"
    ? Response.json({ url: "https://example.supabase.co", key: "sb_publishable_fixture" })
    : Response.json({ error: "invalid_grant", error_description: "Missing or expired verifier" }, { status: 400 }));
  render(<AccountProvider><AccountPages path="/tai-khoan/callback" locale="en" search="?lang=en" /></AccountProvider>);
  expect(await screen.findByRole("button", { name: "Sign in with email" })).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("Sign-in was not completed");
  expect(location.search).not.toContain("expired-test-code");
  expect(screen.queryByText("Account unavailable. Reload this page to retry.")).toBeNull();
});
