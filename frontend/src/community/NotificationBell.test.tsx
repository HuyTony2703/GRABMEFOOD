import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { AccountContext, type AccountState } from "../account/AccountProvider";
import { NotificationBell } from "./NotificationBell";
afterEach(cleanup);

function client() {
  const channel = {
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnValue({ unsubscribe: vi.fn() }),
  };
  return { channel: vi.fn(() => channel), removeChannel: vi.fn(), __channel: channel };
}

it("renders nothing for guests", () => {
  const request = vi.fn();
  render(<AccountContext.Provider value={{ status: "anonymous", client: null, request } as unknown as AccountState}>
    <NotificationBell locale="en" />
  </AccountContext.Provider>);
  expect(screen.queryByRole("link")).toBeNull();
  expect(request).not.toHaveBeenCalled();
});

it("shows an unread dot and count label from the real API", async () => {
  const request = vi.fn().mockResolvedValue([{ id: "n1", read_at: null }, { id: "n2", read_at: "2026-11-28T00:00:00Z" }]);
  const supabase = client();
  render(<AccountContext.Provider value={{
    status: "signed-in", client: supabase as never, userId: "user-a", request, logout: async () => {},
  }}>
    <NotificationBell locale="en" />
  </AccountContext.Provider>);
  const link = await screen.findByRole("link", { name: "Notifications, 1 unread" });
  expect(link.getAttribute("href")).toBe("/thong-bao?lang=en");
  expect(link.querySelector(".notification-bell__dot")).toBeTruthy();
  expect(supabase.channel).toHaveBeenCalledWith(expect.stringMatching(/^gmf-notifications-user-a/));
});

it("shows no dot when everything is read", async () => {
  const request = vi.fn().mockResolvedValue([{ id: "n1", read_at: "2026-11-28T00:00:00Z" }]);
  const supabase = client();
  render(<AccountContext.Provider value={{
    status: "signed-in", client: supabase as never, userId: "user-a", request, logout: async () => {},
  }}>
    <NotificationBell locale="vi" />
  </AccountContext.Provider>);
  const link = await screen.findByRole("link", { name: "Thông báo" });
  expect(link.querySelector(".notification-bell__dot")).toBeNull();
});
