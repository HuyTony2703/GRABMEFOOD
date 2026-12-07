import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountContext, type AccountState } from "./AccountProvider";
import { AccountPages } from "./AccountPages";
afterEach(cleanup);

it("asks for a new link instead of a password when the recovery link lost its verifier", () => {
  render(<AccountContext.Provider value={{ status: "anonymous", client: { auth: {} }, callbackFailed: true } as unknown as AccountState}>
    <AccountPages path="/tai-khoan/khoi-phuc" locale="en" search="" />
  </AccountContext.Provider>);
  expect(screen.queryByLabelText("Password")).toBeNull();
  expect(screen.getByRole("button", { name: "Send recovery email" })).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toContain("No valid recovery session");
});

it("offers the new-password form only for a verified recovery session", () => {
  const client = { auth: { updateUser: async () => ({ error: null }) } };
  render(<AccountContext.Provider value={{ status: "signed-in", userId: "a", recovery: true, client } as unknown as AccountState}>
    <AccountPages path="/tai-khoan/khoi-phuc" locale="en" search="" />
  </AccountContext.Provider>);
  expect(screen.getByRole("button", { name: "Set new password" })).toBeTruthy();
});

it("a signed-in user without a recovery session is not offered a silent password change", () => {
  const client = { auth: { updateUser: async () => ({ error: null }) } };
  render(<AccountContext.Provider value={{ status: "signed-in", userId: "a", client } as unknown as AccountState}>
    <AccountPages path="/tai-khoan/khoi-phuc" locale="en" search="" />
  </AccountContext.Provider>);
  expect(screen.queryByRole("button", { name: "Set new password" })).toBeNull();
  expect(screen.getByText("You are signed in. Confirm your save action again if needed.")).toBeTruthy();
});

it("explains the email send rate limit without claiming a link was sent", async () => {
  const client = { auth: { resetPasswordForEmail: async () => ({ error: { code: "over_email_send_rate_limit" } }) } };
  render(<AccountContext.Provider value={{ status: "anonymous", client } as unknown as AccountState}>
    <AccountPages path="/tai-khoan" locale="en" search="" />
  </AccountContext.Provider>);
  fireEvent.click(screen.getByRole("button", { name: "Forgot password" }));
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "fixture@example.invalid" } });
  fireEvent.submit(screen.getByRole("button", { name: "Send recovery email" }).closest("form")!);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Too many emails"));
});

it("asks Google to show the account chooser on each sign in", async () => {
  const signInWithOAuth = vi.fn(async () => ({ error: null }));
  const client = { auth: { signInWithOAuth } };
  render(<AccountContext.Provider value={{ status: "anonymous", client } as unknown as AccountState}>
    <AccountPages path="/tai-khoan" locale="en" search="" />
  </AccountContext.Provider>);
  fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
  await waitFor(() => expect(signInWithOAuth).toHaveBeenCalledWith({
    provider: "google", options: {
      redirectTo: `${location.origin}/tai-khoan/callback?lang=en`,
      queryParams: { prompt: "select_account" },
    },
  }));
});

it("explains a cancelled OAuth callback without claiming login", () => {
  const client = { auth: {} };
  render(<AccountContext.Provider value={{ status: "anonymous", client } as unknown as AccountState}>
    <AccountPages path="/tai-khoan/callback" locale="en" search="?error=callback_failed" />
  </AccountContext.Provider>);
  expect(screen.getByRole("alert").textContent).toContain("Sign-in was not completed");
});

it("anonymous collections show a login link, not a fake private list", () => {
  render(<AccountContext.Provider value={{ status: "anonymous", client: null } as AccountState}>
    <AccountPages path="/bo-suu-tap" locale="vi" search="" />
  </AccountContext.Provider>);
  expect(screen.getByRole("link", { name: "Đăng nhập" }).getAttribute("href")).toContain("/tai-khoan");
  expect(screen.queryByText("Quán gần trường")).toBeNull();
});

it("renders unavailable markers without linking to removed content", async () => {
  const request = vi.fn(async (path: string) => path.endsWith("/items")
    ? [{ targetId: "gone", kind: "restaurant", available: false, content: {} }]
    : [{ id: "owned", kind: "restaurant", name: "Bữa trưa" }]);
  render(<AccountContext.Provider value={{ status: "signed-in", client: null, userId: "a", request } as unknown as AccountState}>
    <AccountPages path="/bo-suu-tap" locale="vi" search="" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Bữa trưa" }));
  expect(await screen.findByText("Không còn khả dụng")).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Không còn khả dụng" })).toBeNull();
});

it("selected random submits no unsaved item when no checkbox was chosen", async () => {
  const request = vi.fn(async (path: string) => path === "/api/random" ? { state: "empty" }
    : path.endsWith("/items") ? [] : []);
  render(<AccountContext.Provider value={{ status: "signed-in", client: null, userId: "a", request } as unknown as AccountState}>
    <AccountPages path="/random" locale="en" search="" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByLabelText("Choose saved items"));
  fireEvent.click(screen.getByRole("button", { name: "Start random" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/random",
    { method: "POST", body: JSON.stringify({ kind: "restaurant", selected: [] }) }));
  expect(await screen.findByText("No available saved items. Save or select items and try again.")).toBeTruthy();
});

it("locks random configuration while a result is pending", async () => {
  const request = vi.fn(async (path: string) => path === "/api/random"
    ? new Promise(() => {}) : []);
  render(<AccountContext.Provider value={{ status: "signed-in", userId: "a", request } as unknown as AccountState}>
    <AccountPages path="/random" locale="en" search="" />
  </AccountContext.Provider>);
  await waitFor(() => expect((screen.getByRole("button", { name: "Start random" }) as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(screen.getByRole("button", { name: "Start random" }));
  expect((screen.getByLabelText("Type") as HTMLSelectElement).disabled).toBe(true);
  expect((screen.getByLabelText("Choose saved items") as HTMLInputElement).disabled
    || screen.getByLabelText("Choose saved items").closest("fieldset")?.disabled).toBe(true);
});

it("password recovery never claims signout when remote revocation failed", async () => {
  const client = { auth: { updateUser: async () => ({ error: null }),
    signOut: async () => ({ error: new Error("upstream") }) } };
  const logout = vi.fn(async () => { throw new Error("logout_remote_failed"); });
  render(<AccountContext.Provider value={{ status: "signed-in", userId: "a", recovery: true, client, logout } as unknown as AccountState}>
    <AccountPages path="/tai-khoan/khoi-phuc" locale="en" search="" />
  </AccountContext.Provider>);
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "fixture-password" } });
  fireEvent.submit(screen.getByLabelText("Password").closest("form")!);
  await waitFor(() => expect(logout).toHaveBeenCalled());
  expect(screen.queryByText("Password changed. Sign in again to continue.")).toBeNull();
});
