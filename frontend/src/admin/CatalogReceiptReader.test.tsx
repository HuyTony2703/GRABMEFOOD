import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CatalogReceiptReader } from "./CatalogReceiptReader";
afterEach(cleanup);
const id = "98000000-0000-0000-0000-000000000003";
const op = { id, targetId: "98000000-0000-0000-0000-000000000002", kind: "restaurant", action: "delete",
  status: "partial", completedAt: null, assetKey: null };
it("receipt survives navigation through explicit ID lookup without a new command", async () => {
  const request = vi.fn().mockResolvedValue(op);
  const view = render(<CatalogReceiptReader request={request as never} locale="en" />);
  view.unmount();
  render(<CatalogReceiptReader request={request as never} locale="en" />);
  fireEvent.change(screen.getByLabelText("Existing Catalog operation ID"), { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Read Catalog receipt" }));
  expect(await screen.findByText("Catalog receipt: partial")).toBeTruthy();
  expect(request.mock.calls).toEqual([[`/api/admin/catalog-operations/${id}`]]);
  expect(screen.getByText(op.targetId)).toBeTruthy();
});
it("receipt lookup rejects a mismatched ID rather than announcing completion", async () => {
  const request = vi.fn().mockResolvedValue({ ...op, id: op.targetId, status: "complete", completedAt: "2026-12-04T00:00:00Z" });
  render(<CatalogReceiptReader request={request as never} locale="en" />);
  fireEvent.change(screen.getByLabelText("Existing Catalog operation ID"), { target: { value: id } });
  fireEvent.click(screen.getByRole("button", { name: "Read Catalog receipt" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("not confirmed"));
  expect(screen.queryByText("Catalog receipt: complete")).toBeNull();
});
