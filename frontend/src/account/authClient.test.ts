import { describe, expect, it } from "vitest";
import { createAuthClient, createAuthStorage, safeReturnPath, finishAuthCallback, signOutCurrentSession } from "./authClient";

describe("safeReturnPath", () => {
  it.each(["https://evil.example", "//evil.example", "/\\evil.example", "/%5cevil", "/tai-khoan/callback?code=x"])(
    "rejects external or callback destination %s", value => {
      expect(safeReturnPath(value)).toBe("/");
    },
  );
  it("preserves an internal catalog path and locale", () => {
    expect(safeReturnPath("/quan/abc?lang=en")).toBe("/quan/abc?lang=en");
  });
});

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: key => data.get(key) ?? null,
    key: index => [...data.keys()][index] ?? null,
    removeItem: key => { data.delete(key); },
    setItem: (key, value) => { data.set(key, value); },
  };
}

describe("createAuthStorage", () => {
  it("shares only the PKCE verifier across tabs and keeps the session in this tab", () => {
    const local = memoryStorage(), session = memoryStorage();
    const storage = createAuthStorage(local, session);
    storage.setItem("sb-project-flow-abc12345-code-verifier", "fixture-verifier");
    storage.setItem("sb-project-flows-code-verifier", '["abc12345"]');
    storage.setItem("sb-project-auth-token", "fixture-session");
    expect(local.getItem("sb-project-flow-abc12345-code-verifier")).toBe("fixture-verifier");
    expect(local.getItem("sb-project-flows-code-verifier")).toBe('["abc12345"]');
    expect(session.getItem("sb-project-auth-token")).toBe("fixture-session");
    expect(local.getItem("sb-project-auth-token")).toBeNull();
  });
});

describe("Supabase Auth boundary", () => {
  const config = { url: "https://example.supabase.co", key: "sb_publishable_test" };
  it("signout revokes only the current session, not other test browsers", async () => {
    let logoutUrl = "";
    const client = createAuthClient(config, async (input) => {
      if (String(input).includes("/logout")) {
        logoutUrl = String(input);
        return new Response(null, { status: 204 });
      }
      return Response.json({ access_token: "fixture-token", refresh_token: "fixture-refresh",
        expires_in: 3600, token_type: "bearer",
        user: { id: "fixture-user", aud: "authenticated", app_metadata: {}, user_metadata: {} } });
    });
    await client.auth.signInWithPassword({ email: "fixture@example.invalid", password: "fixture-only" });
    await signOutCurrentSession(client);
    expect(new URL(logoutUrl).searchParams.get("scope")).toBe("local");
    expect((await client.auth.getSession()).data.session).toBeNull();
  });
  it("uses the official SDK password grant without treating publishable key as user JWT", async () => {
    let requestBody = "";
    let grant = "";
    const client = createAuthClient(config, async (input, init) => {
      grant = String(input);
      requestBody = String(init?.body);
      return new Response(JSON.stringify({ error: "invalid_grant", error_description: "Invalid login credentials" }),
        { status: 400, headers: { "content-type": "application/json" } });
    });
    const { error } = await client.auth.signInWithPassword({ email: "test@example.invalid", password: "not-a-real-password" });
    expect(error).not.toBeNull();
    expect(grant).toContain("/auth/v1/token?grant_type=password");
    expect(JSON.parse(requestBody).email).toBe("test@example.invalid");
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it("callback without code never creates a successful session", async () => {
    const client = createAuthClient(config, async () => { throw new Error("No network expected"); });
    await expect(finishAuthCallback(client, "?error=access_denied")).rejects.toThrow("callback_failed");
    expect((await client.auth.getSession()).data.session).toBeNull();
  });

  it("rejects an exchange error instead of returning to a protected page", async () => {
    const client = createAuthClient(config, async () => new Response(
      JSON.stringify({ error: "invalid_grant", error_description: "Expired code" }),
      { status: 400, headers: { "content-type": "application/json" } }));
    await expect(finishAuthCallback(client, "?code=expired")).rejects.toThrow("callback_failed");
  });
});
