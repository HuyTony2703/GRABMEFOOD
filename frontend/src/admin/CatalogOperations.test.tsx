import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CatalogOperations } from "./CatalogOperations";
afterEach(cleanup);
const target = "98000000-0000-0000-0000-000000000002";
const actor = "98000000-0000-0000-0000-000000000001";
const asset = "98000000-0000-0000-0000-000000000005";
function show(request: unknown, upload = vi.fn().mockResolvedValue({ error: null }),
  remove = vi.fn().mockResolvedValue({ error: null })) {
  const from = vi.fn(() => ({ upload, remove }));
  render(<CatalogOperations kind="restaurant" targetId={target} label="Local restaurant" locale="en"
    request={request as never} client={{ storage: { from } } as never} userId={actor}
    onComplete={vi.fn()} onBlocked={vi.fn()} />);
  return { from, upload, remove };
}
const result = (id: string, action: string, status = "complete") => ({
  id, kind: "restaurant", targetId: target, action, status,
  completedAt: status === "complete" ? "2026-12-04T00:00:00Z" : null,
  assetKey: action === "publish" && status === "complete" ? `catalog/${asset}.png` : null,
});
it("deletion needs confirmation with target and cascade effects", async () => {
  const request = vi.fn().mockImplementation((_p, o) => Promise.resolve(result(JSON.parse(o.body).requestId, "delete")));
  show(request);
  fireEvent.click(screen.getByRole("button", { name: "Delete content" }));
  expect(request).not.toHaveBeenCalled();
  const group = screen.getByRole("group", { name: "Confirm content deletion" });
  expect(group.textContent).toContain("Local restaurant");
  expect(group.textContent).toContain("saved markers");
  fireEvent.click(screen.getByRole("button", { name: "Confirm content deletion" }));
  expect(await screen.findByText("Catalog operation completed.")).toBeTruthy();
});
it("uploads via caller SDK to private staging then submits only upload id and extension", async () => {
  const request = vi.fn().mockImplementation((_p, o) => Promise.resolve(result(JSON.parse(o.body).requestId, "publish")));
  const { from, upload } = show(request);
  const file = new File(["fixture"], "photo.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText("Catalog image (JPEG/PNG)"), { target: { files: [file] } });
  fireEvent.click(screen.getByRole("button", { name: "Validate and publish image" }));
  expect(await screen.findByText("Catalog operation completed.")).toBeTruthy();
  expect(from).toHaveBeenCalledWith("gmf-staging");
  expect(upload.mock.calls[0][0]).toMatch(new RegExp(`^${actor}/[0-9a-f-]{36}\\.png$`));
  expect(upload.mock.calls[0][2]).toMatchObject({ upsert: false, contentType: "image/png" });
  const body = JSON.parse(request.mock.calls[0][1].body);
  expect(body).toMatchObject({ action: "publish", extension: "png" });
  expect(body).not.toHaveProperty("assetKey");
  expect(body).not.toHaveProperty("ownerId");
});
it("invalid MIME or oversized file never uploads or reserves", async () => {
  const request = vi.fn(); const { upload } = show(request);
  fireEvent.change(screen.getByLabelText("Catalog image (JPEG/PNG)"), {
    target: { files: [new File(["<svg/>"], "photo.svg", { type: "image/svg+xml" })] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Validate and publish image" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("5 MiB"));
  expect(upload).not.toHaveBeenCalled(); expect(request).not.toHaveBeenCalled();
});
it("upload failure never starts a catalog command or exposes SDK error details", async () => {
  const request = vi.fn(); show(request, vi.fn().mockResolvedValue({ error: new Error("private-provider-secret") }));
  fireEvent.change(screen.getByLabelText("Catalog image (JPEG/PNG)"), {
    target: { files: [new File(["fixture"], "photo.png", { type: "image/png" })] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Validate and publish image" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("upload not confirmed"));
  expect(screen.getByRole("alert").textContent).not.toContain("private-provider");
  expect(request).not.toHaveBeenCalled();
});
it("partial cleanup shows partial and refreshes the receipt without another delete", async () => {
  let id = "";
  const request = vi.fn().mockImplementation((_p, o) => {
    if (o) { id = JSON.parse(o.body).requestId; return Promise.resolve(result(id, "delete", "partial")); }
    return Promise.resolve(result(id, "delete"));
  });
  show(request);
  fireEvent.click(screen.getByRole("button", { name: "Delete content" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm content deletion" }));
  expect(await screen.findByText(/requires operational reconciliation/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Refresh Catalog receipt" }));
  expect(await screen.findByText("Catalog operation completed.")).toBeTruthy();
  expect(request.mock.calls[1]).toEqual([`/api/admin/catalog-operations/${id}`]);
});
it.each(["invalid_request", "access_denied", "forbidden", "not_found", "already_saved", "session_changed"])(
  "POST publish error %s retains its ID and staging because reserve may have committed", async code => {
  const request = vi.fn().mockRejectedValue(new Error(code));
  const { remove } = show(request);
  fireEvent.change(screen.getByLabelText("Catalog image (JPEG/PNG)"), {
    target: { files: [new File(["fixture"], "photo.png", { type: "image/png" })] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Validate and publish image" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByText(/Operation ID/).textContent).toContain(JSON.parse(request.mock.calls[0][1].body).requestId);
  expect(screen.getByRole("button", { name: "Delete content" }).hasAttribute("disabled")).toBe(true);
});
it("POST delete error retains operation ID until receipt is confirmed", async () => {
  const request = vi.fn().mockRejectedValue(new Error("invalid_request"));
  show(request);
  fireEvent.click(screen.getByRole("button", { name: "Delete content" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm content deletion" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.getByText(/Operation ID/)).toBeTruthy();
  expect(screen.getByRole("button", { name: "Delete content" }).hasAttribute("disabled")).toBe(true);
});
it.each(["access_denied", "forbidden", "not_found", "session_changed"])(
  "failed receipt read %s never clears the ID or removes an in-flight staging upload", async code => {
  const request = vi.fn().mockImplementation((_path, options) => options
    ? Promise.resolve(result(JSON.parse(options.body).requestId, "publish", "partial"))
    : Promise.reject(new Error(code)));
  const { remove } = show(request);
  fireEvent.change(screen.getByLabelText("Catalog image (JPEG/PNG)"), {
    target: { files: [new File(["fixture"], "photo.png", { type: "image/png" })] },
  });
  fireEvent.click(screen.getByRole("button", { name: "Validate and publish image" }));
  await screen.findByText(/requires operational reconciliation/);
  const id = screen.getByText(/Operation ID/).textContent;
  fireEvent.click(screen.getByRole("button", { name: "Refresh Catalog receipt" }));
  await screen.findByRole("alert");
  expect(screen.getByText(/Operation ID/).textContent).toBe(id);
  expect(remove).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Delete content" }).hasAttribute("disabled")).toBe(true);
  expect(request.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
});
it("operator cancellation is terminal but is never shown as completion", async () => {
  let id = "";
  const request = vi.fn().mockImplementation((_p, o) => {
    if (o) { id = JSON.parse(o.body).requestId; return Promise.resolve(result(id, "delete", "partial")); }
    return Promise.resolve(result(id, "delete", "cancelled"));
  });
  show(request);
  fireEvent.click(screen.getByRole("button", { name: "Delete content" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm content deletion" }));
  await screen.findByText(/requires operational reconciliation/);
  fireEvent.click(screen.getByRole("button", { name: "Refresh Catalog receipt" }));
  expect(await screen.findByText("Catalog operation cancelled. No completion was reported.")).toBeTruthy();
  expect(screen.queryByText("Catalog operation completed.")).toBeNull();
  expect(screen.getByRole("button", { name: "Delete content" }).hasAttribute("disabled")).toBe(false);
});
