import { useEffect, useRef } from "react";
import type { AccountState } from "../account/AccountProvider";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { notifyRealtimeKey, useNotificationPreference } from "../account/displayPreferences";

let subscriptionSeq = 0;

/**
 * Realtime is only a "something changed" signal: every subscriber refetches
 * through the real API so RLS and read state remain the source of truth.
 *
 * Each subscription gets its own channel topic on purpose. supabase-js returns
 * the existing channel for a topic that is still open, and adding a
 * `postgres_changes` callback to an already-subscribed channel throws. With a
 * stable topic the always-mounted bell and the inbox page (or a StrictMode
 * remount while removal is still pending) would collide, so the topic carries
 * a per-subscription suffix.
 */
export function useNotificationSignal(account: AccountState, onChange: () => void) {
  const realtime = useNotificationPreference(notifyRealtimeKey);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const client = account.client;
    const userId = account.userId;
    if (!realtime || account.status !== "signed-in" || !client || !userId) return;
    const channel: RealtimeChannel = client
      .channel(`gmf-notifications-${userId}-${++subscriptionSeq}`)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `recipient_id=eq.${userId}`,
      }, () => onChangeRef.current())
      .subscribe(status => {
        // After subscribe/reconnect, refetch instead of trusting missed events.
        if (status === "SUBSCRIBED") onChangeRef.current();
      });
    return () => {
      void client.removeChannel(channel);
    };
  }, [realtime, account.status, account.client, account.userId]);
}
