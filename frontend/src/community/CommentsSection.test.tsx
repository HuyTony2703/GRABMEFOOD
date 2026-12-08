import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { AccountContext, type AccountState } from "../account/AccountProvider";
import { CommentsSection } from "./CommentsSection";
afterEach(cleanup);

const state = (request: unknown, extra = {}) => ({
  status: "signed-in", client: null, userId: "user-a", request,
  logout: async () => {}, ...extra,
}) as unknown as AccountState;

const comment = (overrides: Record<string, unknown> = {}) => ({
  id: "comment-1", author_id: "user-b", target_kind: "restaurant",
  target_id: "restaurant-1", parent_id: null, body: "Hello", created_at: "2026-11-28T00:00:00Z",
  ...overrides,
});
it.each(["restaurant", "dish"] as const)("an admin can delete but never edit another author's comment on a %s page", async kind => {
  const targetId = `${kind}-1`;
  let removed = false;
  const request = vi.fn().mockImplementation((_path, options) => {
    if (options?.method === "DELETE") { removed = true; return Promise.resolve(null); }
    return Promise.resolve(removed ? [] : [comment({ target_kind: kind, target_id: targetId })]);
  });
  render(<AccountContext.Provider value={state(request, { isAdmin: true })}>
    <CommentsSection kind={kind} targetId={targetId} locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Comment options" }));
  expect(request).toHaveBeenCalledWith(`/api/comments?kind=${kind}&targetId=${targetId}`);
  expect(screen.getByLabelText("Write a comment")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.getByRole("link", { name: "Account administration" }).getAttribute("href")).toBe("/quan-tri?lang=en");
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/comments/comment-1", { method: "DELETE" }));
});

it("guest is asked to sign in and never calls the API", () => {
  const request = vi.fn();
  render(<AccountContext.Provider value={{ status: "anonymous", client: null, request } as unknown as AccountState}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  expect(screen.getByRole("link", { name: "Sign in to view and comment" })).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
});

it("loads the thread and posts a top-level comment", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([comment()])
    .mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  expect(await screen.findByText("Hello")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Write a comment"), { target: { value: "  Nice place  " } });
  fireEvent.click(screen.getByRole("button", { name: "Post" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/comments", {
    method: "POST", body: JSON.stringify({ kind: "restaurant", targetId: "restaurant-1", body: "Nice place" }),
  }));
});

it.each([["root comment", "comment-1"], ["reply", "comment-2"]])(
  "posts a one-level reply from a %s through the root reply endpoint", async (_label, target) => {
  const request = vi.fn()
    .mockResolvedValueOnce([comment(), comment({ id: "comment-2", parent_id: "comment-1", body: "First reply" })])
    .mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  await screen.findByText("First reply");
  const trigger = screen.getAllByRole("button", { name: "Reply" }).find(button => button.dataset.replyTo === target)!;
  fireEvent.click(trigger);
  const field = screen.getByLabelText("Reply to comment");
  const composer = field.closest("form")!;
  expect(trigger.closest("article")?.nextElementSibling).toBe(composer);
  fireEvent.change(field, { target: { value: "Thanks" } });
  fireEvent.click(within(composer).getByRole("button", { name: "Post" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/comments/comment-1/replies", {
    method: "POST", body: JSON.stringify({ body: "Thanks" }),
  }));
});

it("shows edit and delete only for the signed-in author", async () => {
  const request = vi.fn().mockResolvedValue([comment({ author_id: "user-a" })]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Comment options" }));
  expect(screen.getByRole("button", { name: "Edit" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
  expect(screen.queryByRole("link", { name: "Account administration" })).toBeNull();
});

it("hides author actions on someone else's comment", async () => {
  const request = vi.fn().mockResolvedValue([comment()]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  await screen.findByText("Hello");
  expect(screen.queryByRole("button", { name: "Comment options" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
  expect(screen.queryByRole("link", { name: "Account administration" })).toBeNull();
});

it("edits through PATCH with a trimmed body", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([comment({ author_id: "user-a" })])
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Comment options" }));
  fireEvent.click(screen.getByRole("button", { name: "Edit" }));
  fireEvent.change(screen.getByLabelText("Edit comment"), { target: { value: "  Updated  " } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/comments/comment-1", {
    method: "PATCH", body: JSON.stringify({ body: "Updated" }),
  }));
});

it("confirms before deleting and then shows the empty state", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([comment({ author_id: "user-a" })])
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Comment options" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/comments/comment-1", { method: "DELETE" }));
  expect(await screen.findByText("No comments yet. Be the first.")).toBeTruthy();
});

it("shows a retry state when loading fails", async () => {
  const request = vi.fn().mockRejectedValue(new Error("upstream_unavailable"));
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="dish" targetId="dish-1" locale="en" />
  </AccountContext.Provider>);
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
});
