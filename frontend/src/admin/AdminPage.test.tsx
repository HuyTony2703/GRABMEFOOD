import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountContext, type AccountState } from "../account/AccountProvider";
import { AdminPage } from "./AdminPage";
afterEach(cleanup);
const id = "00000000-0000-0000-0000-000000000003";
const row = { id, name_vi: "Quán demo", name_en: "Demo restaurant", slug: "demo",
  address: "Demo address", is_public: true };
function show(request: unknown, status = "signed-in") {
  return render(<AccountContext.Provider value={{ status, request, client: null, userId: "admin" } as AccountState}>
    <AdminPage locale="en" />
  </AccountContext.Provider>);
}
it("guest sees sign-in rather than admin data", () => {
  const request = vi.fn(); show(request, "anonymous");
  expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});
it("denied access never shows editor controls", async () => {
  show(vi.fn().mockRejectedValue(new Error("forbidden")));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("administrator"));
  expect(screen.queryByRole("button", { name: "New content" })).toBeNull();
});
it("loads content and can recover from a failed list request", async () => {
  const request = vi.fn().mockRejectedValueOnce(new Error("down")).mockResolvedValue([row]);
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Reload list" }));
  expect(await screen.findByText("Demo restaurant")).toBeTruthy();
});
it("visibility requires confirmation and preserves the target id", async () => {
  const request = vi.fn().mockResolvedValueOnce([row]).mockResolvedValueOnce([{ ...row, is_public: false }]);
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("group", { name: "Confirm visibility change" }).textContent).toContain("Demo restaurant");
  fireEvent.click(screen.getByRole("button", { name: "Confirm hide" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith(`/api/admin/catalog/restaurant/${id}/visibility`,
    { method: "PATCH", body: '{"visible":false}' }));
  expect(await screen.findByRole("button", { name: "Make public" })).toBeTruthy();
});
it("edit sends content fields without server-owned values", async () => {
  const request = vi.fn().mockResolvedValueOnce([row]).mockResolvedValueOnce([{ ...row, name_vi: "Quán mới" }]);
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("Name (VI)"), { target: { value: "Quán mới" } });
  fireEvent.submit(screen.getByRole("form", { name: "Content editor" }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  const [path, options] = request.mock.calls[1];
  expect(path).toBe(`/api/admin/catalog/restaurant/${id}`);
  expect(JSON.parse(options.body)).toMatchObject({ name_vi: "Quán mới" });
  expect(JSON.parse(options.body)).not.toHaveProperty("id");
  expect(JSON.parse(options.body)).not.toHaveProperty("is_public");
});
it("create exposes both languages and an explicit visibility choice", async () => {
  const request = vi.fn().mockResolvedValue([]);
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "New content" }));
  expect(screen.getByLabelText("Name (VI)")).toBeTruthy();
  expect(screen.getByLabelText("Name (EN)")).toBeTruthy();
  expect(screen.getByLabelText("Visibility")).toBeTruthy();
});
it("verified administrator can reach account lifecycle controls", async () => {
  show(vi.fn().mockResolvedValue([row]));
  expect(await screen.findByRole("heading", { name: "Account administration" })).toBeTruthy();
  expect(screen.getByLabelText("Target account ID")).toBeTruthy();
});
it("content row opens its bound media and deletion workflow", async () => {
  show(vi.fn().mockResolvedValue([row]));
  fireEvent.click(await screen.findByRole("button", { name: "Media and deletion" }));
  expect(screen.getByRole("region", { name: "Catalog media and deletion" })).toBeTruthy();
  expect(screen.getByLabelText("Catalog image (JPEG/PNG)")).toBeTruthy();
});
it("restaurant row exposes its existing area membership workflow", async () => {
  show(vi.fn().mockImplementation(path => Promise.resolve(path.endsWith("/catalog/restaurant") ? [row] : [])));
  fireEvent.click(await screen.findByRole("button", { name: "Manage areas" }));
  expect(await screen.findByRole("heading", { name: "Restaurant areas" })).toBeTruthy();
});
it("public content can open admin comment moderation without edit rights over others", async () => {
  show(vi.fn().mockImplementation(path => Promise.resolve(path.endsWith("/catalog/restaurant") ? [row] : [])));
  fireEvent.click(await screen.findByRole("button", { name: "Moderate comments" }));
  expect(await screen.findByRole("heading", { name: "Comment moderation" })).toBeTruthy();
});
it("hidden content remains reachable for active-admin moderation", async () => {
  const request = vi.fn().mockImplementation(path => Promise.resolve(path.endsWith("/catalog/restaurant")
    ? [{ ...row, is_public: false }] : []));
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Moderate comments" }));
  await screen.findByRole("heading", { name: "Comment moderation" });
  expect(request).toHaveBeenCalledWith(`/api/comments?kind=restaurant&targetId=${id}&moderation=true`);
  expect(screen.queryByLabelText("Write a comment")).toBeNull();
});
it("unconfirmed write does not announce success and requires refresh", async () => {
  const request = vi.fn().mockResolvedValueOnce([row]).mockRejectedValueOnce(new Error("upstream_unavailable"));
  show(request);
  fireEvent.click(await screen.findByRole("button", { name: "Hide" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm hide" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.getByRole("button", { name: "Reload list" })).toBeTruthy();
});
