import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountContext, type AccountState } from "../account/AccountProvider";
import { NotificationsPage } from "./NotificationsPage";
afterEach(cleanup);

function client() {
  const channel = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnValue({ unsubscribe: vi.fn() }),
  };
  return { channel: vi.fn(() => channel), removeChannel: vi.fn() };
}

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "n1", kind: "comment_reply", message_vi: "Có trả lời", message_en: "Reply",
  target_kind: "restaurant", target_id: "r1", target_path: "/quan/r1",
  read_at: null, created_at: "2026-11-28T00:00:00Z", ...overrides,
});

const state = (request: unknown) => ({
  status: "signed-in", client: client() as never, userId: "user-a", request, logout: async () => {},
}) as unknown as AccountState;

it("guest is asked to sign in", () => {
  const request = vi.fn();
  render(<AccountContext.Provider value={{ status: "anonymous", client: null, request } as unknown as AccountState}>
    <NotificationsPage locale="en" />
  </AccountContext.Provider>);
  expect(screen.getByRole("link", { name: "Sign in to view notifications" })).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});

it("renders unread count, navigable target and marks one read on open", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([row()])
    .mockResolvedValueOnce({});
  render(<AccountContext.Provider value={state(request)}>
    <NotificationsPage locale="en" />
  </AccountContext.Provider>);
  expect(await screen.findByText("1 unread notifications")).toBeTruthy();
  const link = screen.getByRole("link", { name: /Reply/ });
  expect(link.getAttribute("href")).toBe("/quan/r1?lang=en");
  fireEvent.click(link);
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/notifications/n1/read", { method: "PATCH" }));
});

it("shows unavailable targets without a link and still allows marking read", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([row({ target_path: null, target_id: null })])
    .mockResolvedValueOnce({});
  render(<AccountContext.Provider value={state(request)}>
    <NotificationsPage locale="en" />
  </AccountContext.Provider>);
  expect(await screen.findByText("Related content is no longer available.")).toBeTruthy();
  expect(screen.queryByRole("link")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Reply/ }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/notifications/n1/read", { method: "PATCH" }));
});

it("marks all unread rows as read", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([row()])
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce([row({ read_at: "2026-11-28T01:00:00Z" })]);
  render(<AccountContext.Provider value={state(request)}>
    <NotificationsPage locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Mark all as read" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/notifications/read-all", { method: "POST" }));
  expect(await screen.findByText("No unread notifications")).toBeTruthy();
});

it("shows an empty state when the inbox has no rows", async () => {
  const request = vi.fn().mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <NotificationsPage locale="vi" />
  </AccountContext.Provider>);
  expect(await screen.findByText("Chưa có thông báo.")).toBeTruthy();
});

it("shows a retry state when loading fails", async () => {
  const request = vi.fn().mockRejectedValueOnce(new Error("down"));
  render(<AccountContext.Provider value={state(request)}>
    <NotificationsPage locale="en" />
  </AccountContext.Provider>);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});
