import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { useNotificationSignal } from "./useNotificationSignal";
import { notifyDigestKey, useNotificationPreference } from "../account/displayPreferences";

interface Row { id: string; kind: string; read_at: string | null }

export function NotificationBell({ locale }: { locale: Locale }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [rows, setRows] = useState<Row[]>([]);
  const showSavedAlerts = useNotificationPreference(notifyDigestKey);

  const load = useCallback(async () => {
    if (account.status !== "signed-in") return;
    try {
      const rows = await account.request<Row[]>("/api/notifications") ?? [];
      setRows(rows);
    } catch {
      // Keep the last known count; the inbox page surfaces the error.
    }
  }, [account]);

  useEffect(() => { void load(); }, [load]);
  useNotificationSignal(account, useCallback(() => { void load(); }, [load]));

  if (account.status !== "signed-in") return null;
  const unread = rows.filter(row => !row.read_at && (showSavedAlerts || row.kind !== "saved_target_unavailable")).length;
  const label = unread
    ? text(`Thông báo, ${unread} chưa đọc`, `Notifications, ${unread} unread`)
    : text("Thông báo", "Notifications");
  return <a className="notification-bell" href={catalogHref("/thong-bao", locale)} aria-label={label}>
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
    {unread > 0 && <span className="notification-bell__dot" aria-hidden="true" />}
  </a>;
}
