import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CatalogRelations } from "./CatalogRelations";
afterEach(cleanup);
const parent = "98000000-0000-0000-0000-000000000002";
const area = "98000000-0000-0000-0000-000000000007";
function show(request: unknown, kind: "restaurant" | "editorial_selection" = "restaurant") {
  render(<CatalogRelations request={request as never} kind={kind} id={parent} locale="en" />);
}
it("restaurant areas load and add only the selected area id", async () => {
  let linked = false;
  const request = vi.fn().mockImplementation((path, options) => {
    if (path.endsWith("/catalog/areas")) return Promise.resolve([{ id: area, name_vi: "Khu", name_en: "Local area" }]);
    if (options) { linked = true; return Promise.resolve([{ restaurant_id: parent, area_id: area }]); }
    return Promise.resolve(linked ? [{ restaurant_id: parent, area_id: area }] : []);
  });
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Link area" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith(`/api/admin/catalog/restaurant/${parent}/areas`,
    { method: "POST", body: JSON.stringify({ areaId: area }) }));
  expect(await screen.findByRole("button", { name: "Unlink Local area" })).toBeTruthy();
});
it("uncertain relation write requires reload before another change", async () => {
  const request = vi.fn().mockImplementation((path, options) => {
    if (options) return Promise.reject(new Error("unconfirmed"));
    return Promise.resolve(path.endsWith("/catalog/areas") ? [{ id: area, name_en: "Local area" }] : []);
  });
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Link area" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.getByRole("button", { name: "Link area" }).hasAttribute("disabled")).toBe(true);
});
it("selection position PATCH is bound to exactly one membership", async () => {
  const request = vi.fn().mockImplementation((path, options) => {
    if (path.endsWith("/catalog/restaurant")) return Promise.resolve([{ id: area, name_en: "Local restaurant" }]);
    if (path.endsWith("/catalog/dish")) return Promise.resolve([]);
    return Promise.resolve([{ selection_id: parent, item_kind: "restaurant", item_id: area,
      position: options ? JSON.parse(options.body).position : 2 }]);
  });
  show(request, "editorial_selection");
  fireEvent.change(await screen.findByLabelText("Position for Local restaurant"), { target: { value: "8" } });
  fireEvent.click(screen.getByRole("button", { name: "Save position for Local restaurant" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith(
    `/api/admin/catalog/editorial_selection/${parent}/items/restaurant/${area}`,
    { method: "PATCH", body: '{"position":8}' }));
});
it("failed relation read never pretends the selection is empty", async () => {
  show(vi.fn().mockRejectedValue(new Error("denied")), "editorial_selection");
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Add selection item" })).toBeNull();
});
