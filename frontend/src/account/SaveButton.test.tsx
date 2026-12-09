import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const newCollection = { id: "new-list", name: "Weekend", kind: "dish" };

it.each([
  { response: "a collection", created: newCollection },
  { response: "a collection array", created: [newCollection] },
  { response: "no collection", created: null },
])("creates and selects a collection inline when POST returns $response", async ({ created }) => {
  const existing = { ...newCollection, id: "existing-list" };
  const wrongKind = { ...newCollection, id: "restaurant-list", kind: "restaurant" };
  let posted = false;
  const request = vi.fn(async (path: string, options?: RequestInit) => {
    if (path !== "/api/collections") return null;
    if (options?.method === "POST") { posted = true; return created; }
    return posted ? [existing, wrongKind, newCollection] : [existing];
  });
  const currentUrl = location.href;
  render(<AccountContext.Provider value={{ status: "signed-in", userId: "a", request } as unknown as AccountState}>
    <SaveButton kind="dish" targetId="target" locale="en" />
  </AccountContext.Provider>);

  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  const dialog = within(screen.getByRole("dialog", { name: "Save to..." }));
  await dialog.findByRole("radio", { name: "Weekend" });
  fireEvent.click(dialog.getByRole("button", { name: "New collection" }));
  const input = dialog.getByRole<HTMLInputElement>("textbox", { name: "New collection name" });
  expect(document.activeElement).toBe(input);
  expect(location.href).toBe(currentUrl);
  fireEvent.change(input, { target: { value: "  Weekend  " } });
  fireEvent.click(dialog.getByRole("button", { name: "Create" }));

  await dialog.findByText("Collection created.");
  expect(request).toHaveBeenCalledWith("/api/collections", {
    method: "POST", body: JSON.stringify({ name: "Weekend", kind: "dish" }),
  });
  expect(dialog.getAllByRole("radio", { name: "Weekend" })).toHaveLength(2);
  expect(dialog.getByRole("radio", { name: "Weekend", checked: true })).toBeTruthy();
  expect(dialog.queryByRole("textbox", { name: "New collection name" })).toBeNull();
  fireEvent.click(dialog.getByRole("button", { name: "Save to collection" }));

  expect(await screen.findByText("Saved to the selected collection.")).toBeTruthy();
  expect(request).toHaveBeenCalledWith("/api/collections/new-list/items", {
    method: "POST", body: JSON.stringify({ kind: "dish", targetId: "target" }),
  });
  expect(location.href).toBe(currentUrl);
});
