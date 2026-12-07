import { afterEach, beforeAll, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CollectionDemoDialog } from "./CollectionDemoDialog";

afterEach(cleanup);

// jsdom has no modal dialog implementation, so stub the two calls the component makes.
beforeAll(() => {
  const proto = window.HTMLDialogElement.prototype;
  proto.showModal = function () { this.open = true; };
  proto.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
});

it("keeps Tab inside the demo dialog and restores focus to the opener", () => {
  render(<CollectionDemoDialog locale="en" kind="restaurant" />);
  const opener = screen.getByRole("button", { name: "Choose a collection (demo)" });
  fireEvent.click(opener);

  const dialog = screen.getByRole("dialog", { name: "Choose one collection" });
  const radios = screen.getAllByRole("radio");
  const cancel = screen.getByRole("button", { name: "Cancel" });

  // Opening moves focus to the first radio inside the dialog.
  expect(document.activeElement).toBe(radios[0]);
  expect(dialog.contains(document.activeElement)).toBe(true);

  fireEvent.keyDown(radios[0], { key: "Tab" });
  expect(document.activeElement).toBe(cancel);

  fireEvent.keyDown(cancel, { key: "Tab" });
  expect(document.activeElement).toBe(radios[0]);

  fireEvent.keyDown(radios[0], { key: "Tab", shiftKey: true });
  expect(document.activeElement).toBe(cancel);

  // Closing restores focus to the button that opened the dialog.
  fireEvent.keyDown(cancel, { key: "Escape" });
  (dialog as HTMLDialogElement).close();
  expect(document.activeElement).toBe(opener);
});

it("renders localised copy and disables confirm until a choice is made", () => {
  render(<CollectionDemoDialog locale="vi" kind="dish" />);
  fireEvent.click(screen.getByRole("button", { name: "Chọn bộ sưu tập (demo)" }));
  const confirm = screen.getByRole("button", { name: "Xác nhận lựa chọn demo" }) as HTMLButtonElement;
  expect(confirm.disabled).toBe(true);
  fireEvent.click(screen.getByRole("radio", { name: "Món muốn thử" }));
  expect(confirm.disabled).toBe(false);
});
