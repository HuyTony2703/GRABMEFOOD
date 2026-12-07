import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AccountOperations } from "./AccountOperations";
afterEach(cleanup);
const actor = "00000000-0000-0000-0000-000000000001";
const target = "00000000-0000-0000-0000-000000000003";
function prepare(request: unknown) {
  render(<AccountOperations userId={actor} request={request as never} locale="en" />);
  fireEvent.change(screen.getByLabelText("Target account ID"), { target: { value: target } });
}
function confirm() {
  fireEvent.click(screen.getByRole("button", { name: "Review account action" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm account action" }));
}
const receipt = (id: string, status = "complete", action = "lock") => ({
  id, targetId: target, action, status, completedAt: status === "complete" ? "2026-12-04T00:00:00Z" : null,
});
it("requires confirmation naming target and consequences before posting", async () => {
  const request = vi.fn().mockImplementation((_path, options) => Promise.resolve(receipt(JSON.parse(options.body).requestId)));
  prepare(request);
  fireEvent.click(screen.getByRole("button", { name: "Review account action" }));
  expect(request).not.toHaveBeenCalled();
  expect(screen.getByRole("group", { name: "Confirm account action" }).textContent).toContain(target);
  fireEvent.click(screen.getByRole("button", { name: "Confirm account action" }));
  expect(await screen.findByText("Account action completed.")).toBeTruthy();
  expect(request.mock.calls[0][0]).toBe(`/api/admin/accounts/${target}/operations`);
  expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({ action: "lock" });
});
it("blocks self and malformed target without a command", () => {
  const request = vi.fn(); prepare(request);
  fireEvent.change(screen.getByLabelText("Target account ID"), { target: { value: actor.toUpperCase() } });
  fireEvent.click(screen.getByRole("button", { name: "Review account action" }));
  expect(screen.getByRole("alert").textContent).toContain("another account");
  expect(request).not.toHaveBeenCalled();
});
it("pending and partial never announce complete; refresh reads the same receipt only", async () => {
  let id = "";
  const request = vi.fn().mockImplementation((_path, options) => {
    if (options?.method === "POST") { id = JSON.parse(options.body).requestId; return Promise.resolve(receipt(id, "partial")); }
    return Promise.resolve(receipt(id));
  });
  prepare(request); confirm();
  expect(await screen.findByText(/requires operational reconciliation/)).toBeTruthy();
  expect(screen.queryByText("Account action completed.")).toBeNull();
  expect(screen.getByRole("button", { name: "Review account action" }).hasAttribute("disabled")).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Refresh receipt" }));
  expect(await screen.findByText("Account action completed.")).toBeTruthy();
  expect(request.mock.calls[1]).toEqual([`/api/admin/account-operations/${id}`]);
  expect(request.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
});
it("unconfirmed network outcome keeps request id and blocks a new command", async () => {
  const request = vi.fn().mockRejectedValue(new Error("upstream_unavailable"));
  prepare(request); confirm();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.getByLabelText("Operation ID").textContent).toMatch(/^[0-9a-f-]{36}$/);
  expect(screen.getByRole("button", { name: "Review account action" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("button", { name: "Refresh receipt" })).toBeTruthy();
});
it.each(["invalid_request", "access_denied", "forbidden", "not_found", "already_saved", "session_changed"])(
  "a POST error %s cannot prove reservation never happened", async code => {
  const request = vi.fn().mockRejectedValue(new Error(code));
  prepare(request); confirm();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.getByLabelText("Operation ID").textContent).toBe(JSON.parse(request.mock.calls[0][1].body).requestId);
  expect(screen.getByRole("button", { name: "Review account action" }).hasAttribute("disabled")).toBe(true);
});
it.each(["access_denied", "forbidden", "not_found", "session_changed"])(
  "failed receipt read %s retains the original command binding", async code => {
  const request = vi.fn().mockImplementation((_path, options) => options
    ? Promise.resolve(receipt(JSON.parse(options.body).requestId, "partial"))
    : Promise.reject(new Error(code)));
  prepare(request); confirm();
  await screen.findByText(/requires operational reconciliation/);
  const id = screen.getByLabelText("Operation ID").textContent;
  fireEvent.click(screen.getByRole("button", { name: "Refresh receipt" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Operation ID").textContent).toBe(id);
  expect(screen.getByRole("button", { name: "Review account action" }).hasAttribute("disabled")).toBe(true);
  expect(request.mock.calls.filter(([, options]) => options?.method === "POST")).toHaveLength(1);
});
it("mismatched receipt never marks a different target or action complete", async () => {
  const request = vi.fn().mockImplementation((_path, options) =>
    Promise.resolve({ ...receipt(JSON.parse(options.body).requestId), targetId: actor }));
  prepare(request); confirm();
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.queryByText("Account action completed.")).toBeNull();
});
it("delete confirmation explains irreversible private data and public image handling", () => {
  prepare(vi.fn());
  fireEvent.change(screen.getByLabelText("Account action"), { target: { value: "delete" } });
  fireEvent.click(screen.getByRole("button", { name: "Review account action" }));
  const group = screen.getByRole("group", { name: "Confirm account action" });
  expect(group.textContent).toContain("Catalog images are retained");
  expect(group.textContent).toContain("cannot be undone");
});
it("can recover a receipt by id after navigation without resending a command", async () => {
  const id = "00000000-0000-0000-0000-000000000007";
  const request = vi.fn().mockResolvedValue(receipt(id, "pending", "unlock"));
  prepare(request);
  fireEvent.change(screen.getByLabelText("Existing operation ID"), { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Read receipt" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith(`/api/admin/account-operations/${id}`));
  expect(await screen.findByText("Account action is pending.")).toBeTruthy();
  expect(screen.getByLabelText("Target account ID")).toHaveProperty("value", target);
});
it("changing the next action does not show a previous completion as its result", async () => {
  const request = vi.fn().mockImplementation((_path, options) => Promise.resolve(receipt(JSON.parse(options.body).requestId)));
  prepare(request); confirm();
  await screen.findByText("Account action completed.");
  fireEvent.change(screen.getByLabelText("Account action"), { target: { value: "delete" } });
  expect(screen.queryByText("Account action completed.")).toBeNull();
  expect(screen.queryByLabelText("Operation ID")).toBeNull();
});
