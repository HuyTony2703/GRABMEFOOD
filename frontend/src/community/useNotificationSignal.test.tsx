import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";
import type { AccountState } from "../account/AccountProvider";
import { useNotificationSignal } from "./useNotificationSignal";
afterEach(cleanup);

type FakeChannel = {
  subscribed: boolean;
  on: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
};

// Mirrors supabase-js: `channel(topic)` returns the existing open channel for
// a topic, and adding a callback after subscribe() throws.
function fakeClient() {
  const channels = new Map<string, FakeChannel>();
  const channel = vi.fn((topic: string) => {
    const existing = channels.get(topic);
    if (existing) return existing;
    const created = {
      subscribed: false,
      on: vi.fn(function (this: FakeChannel) {
        if (this.subscribed) throw new Error("cannot add callbacks after subscribe()");
        return this;
      }),
      subscribe: vi.fn(function (this: FakeChannel) {
        this.subscribed = true;
        return { unsubscribe: vi.fn() };
      }),
    } as FakeChannel;
    channels.set(topic, created);
    return created;
  });
  return { channel, removeChannel: vi.fn(), channels };
}

function Subscriber({ client, onChange = () => {} }: {
  client: ReturnType<typeof fakeClient>; onChange?: () => void;
}) {
  useNotificationSignal({
    status: "signed-in", client: client as never, userId: "user-a",
    request: vi.fn(), logout: async () => {},
  } as unknown as AccountState, onChange);
  return null;
}

it("keeps simultaneous subscribers on distinct realtime channels", () => {
  const client = fakeClient();
  expect(() => render(<>
    <Subscriber client={client} />
    <Subscriber client={client} />
  </>)).not.toThrow();
  const topics = client.channel.mock.calls.map(([topic]) => topic as string);
  expect(topics).toHaveLength(2);
  expect(new Set(topics).size).toBe(2);
});

it("refetches after SUBSCRIBED and removes the channel on unmount", () => {
  const client = fakeClient();
  const onChange = vi.fn();
  const view = render(<Subscriber client={client} onChange={onChange} />);
  const [channel] = [...client.channels.values()];
  const onStatus = channel.subscribe.mock.calls[0][0] as (status: string) => void;
  onStatus("SUBSCRIBED");
  expect(onChange).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(client.removeChannel).toHaveBeenCalledTimes(1);
});
