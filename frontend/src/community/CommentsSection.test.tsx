import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
it("admin moderation can delete another author's comment but never edit it", async () => {
  let removed = false;
  const request = vi.fn().mockImplementation((_path, options) => {
    if (options?.method === "DELETE") { removed = true; return Promise.resolve(null); }
    return Promise.resolve(removed ? [] : [comment()]);
  });
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" moderation />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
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

it("posts a one-level reply through the reply endpoint", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([comment()])
    .mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Reply" }));
  fireEvent.change(screen.getByLabelText("Reply to comment"), { target: { value: "Thanks" } });
  fireEvent.click(screen.getByRole("button", { name: "Post" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("/api/comments/comment-1/replies", {
    method: "POST", body: JSON.stringify({ body: "Thanks" }),
  }));
});

it("shows edit and delete only for the signed-in author", async () => {
  const request = vi.fn().mockResolvedValue([comment({ author_id: "user-a" })]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  expect(await screen.findByRole("button", { name: "Edit" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
});

it("hides author actions on someone else's comment", async () => {
  const request = vi.fn().mockResolvedValue([comment()]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  await screen.findByText("Hello");
  expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});

it("edits through PATCH with a trimmed body", async () => {
  const request = vi.fn()
    .mockResolvedValueOnce([comment({ author_id: "user-a" })])
    .mockResolvedValueOnce({})
    .mockResolvedValueOnce([]);
  render(<AccountContext.Provider value={state(request)}>
    <CommentsSection kind="restaurant" targetId="restaurant-1" locale="en" />
  </AccountContext.Provider>);
  fireEvent.click(await screen.findByRole("button", { name: "Edit" }));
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
  fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
  fireEvent.click(screen.getByRole("button", { name: "Delete" }));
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
