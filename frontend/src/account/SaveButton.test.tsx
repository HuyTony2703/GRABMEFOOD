import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountContext, type AccountState } from "./AccountProvider";
import { SaveButton } from "./SaveButton";
afterEach(cleanup);

it("guest save requires login and never writes data", () => {
  const request = vi.fn();
  render(<AccountContext.Provider value={{ status: "anonymous", client: null, request } as unknown as AccountState}>
    <SaveButton kind="restaurant" targetId="target" locale="en" />
  </AccountContext.Provider>);
  expect(screen.getByRole("link", { name: "Sign in to save" })).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});

it("writes exactly one selected collection and filters out wrong kinds", async () => {
  const request = vi.fn(async (_path: string, options?: RequestInit) => options?.method === "POST" ? {} :
    [{ id: "restaurant-list", name: "Lunch", kind: "restaurant" }, { id: "dish-list", name: "Dishes", kind: "dish" }]);
  render(<AccountContext.Provider value={{ status: "signed-in", userId: "a", request } as unknown as AccountState}>
    <SaveButton kind="restaurant" targetId="target" locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  fireEvent.click(await screen.findByLabelText("Lunch"));
  expect(screen.queryByLabelText("Dishes")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Save to collection" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/collections/restaurant-list/items", {
    method: "POST", body: JSON.stringify({ kind: "restaurant", targetId: "target" }),
  }));
  expect(await screen.findByText("Saved to the selected collection.")).toBeTruthy();
});
