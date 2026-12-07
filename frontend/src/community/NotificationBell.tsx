import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { useNotificationSignal } from "./useNotificationSignal";

interface Row { id: string; read_at: string | null }

export function NotificationBell({ locale }: { locale: Locale }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [unread, setUnread] = useState(0);

  const load = useCallback(async () => {
    if (account.status !== "signed-in") return;
    try {
      const rows = await account.request<Row[]>("/api/notifications") ?? [];
      setUnread(rows.filter(row => !row.read_at).length);
    } catch {
      // Keep the last known count; the inbox page surfaces the error.
    }
  }, [account]);

  useEffect(() => { void load(); }, [load]);
  useNotificationSignal(account, useCallback(() => { void load(); }, [load]));

  if (account.status !== "signed-in") return null;
  const label = unread
    ? text(`Thông báo, ${unread} chưa đọc`, `Notifications, ${unread} unread`)
    : text("Thông báo", "Notifications");
  return <a className="notification-bell" href={catalogHref("/thong-bao", locale)} aria-label={label}>
    <span aria-hidden="true">🔔</span>
    {unread > 0 && <span className="notification-bell__dot" aria-hidden="true" />}
  </a>;
}
