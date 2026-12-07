import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { useNotificationSignal } from "./useNotificationSignal";

interface NotificationRow {
  id: string;
  kind: string;
  message_vi: string;
  message_en: string;
  target_kind: string | null;
  target_id: string | null;
  target_path: string | null;
  read_at: string | null;
  created_at: string;
}

export function NotificationsPage({ locale }: { locale: Locale }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  if (account.status === "loading") return <p role="status">{text("Đang tải thông báo…", "Loading notifications…")}</p>;
  if (account.status !== "signed-in") return <section>
    <p><a href={catalogHref("/tai-khoan", locale,
      `returnTo=${encodeURIComponent("/thong-bao")}`)}>{text("Đăng nhập để xem thông báo", "Sign in to view notifications")}</a></p>
  </section>;
  return <NotificationList key={account.userId} locale={locale} />;
}

function NotificationList({ locale }: { locale: Locale }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [rows, setRows] = useState<NotificationRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await account.request<NotificationRow[]>("/api/notifications") ?? []);
      setState("ready");
    } catch { setState("error"); }
  }, [account]);

  useEffect(() => { void load(); }, [load]);
  useNotificationSignal(account, useCallback(() => { void load(); }, [load]));

  const markOne = async (row: NotificationRow) => {
    if (row.read_at) return;
    setRows(current => current.map(item => item.id === row.id
      ? { ...item, read_at: new Date().toISOString() } : item));
    try { await account.request(`/api/notifications/${row.id}/read`, { method: "PATCH" }); }
    catch { setRows(current => current.map(item => item.id === row.id
      ? { ...item, read_at: null } : item)); }
  };

  const markAll = async () => {
    setBusy(true);
    try {
      await account.request("/api/notifications/read-all", { method: "POST" });
      await load();
    } finally { setBusy(false); }
  };

  if (state === "loading") return <p role="status">{text("Đang tải thông báo…", "Loading notifications…")}</p>;
  if (state === "error") return <div>
    <p role="alert">{text("Không tải được thông báo.", "Unable to load notifications.")}</p>
    <button onClick={() => { setState("loading"); void load(); }}>{text("Thử lại", "Retry")}</button>
  </div>;

  const unread = rows.filter(row => !row.read_at).length;
  return <section className="notification-page" aria-label={text("Thông báo", "Notifications")}>
    <div className="notification-page__toolbar">
      <p role="status">{unread
        ? text(`${unread} thông báo chưa đọc`, `${unread} unread notifications`)
        : text("Không còn thông báo chưa đọc", "No unread notifications")}</p>
      <button disabled={busy || unread === 0} onClick={() => void markAll()}>
        {text("Đánh dấu tất cả đã đọc", "Mark all as read")}</button>
    </div>
    {!rows.length ? <p>{text("Chưa có thông báo.", "No notifications yet.")}</p>
      : <ul className="notification-list">{rows.map(row => {
        const label = <>{!row.read_at && <span className="notification__unread" aria-hidden="true" />}
          <span>{locale === "en" ? row.message_en : row.message_vi}</span></>;
        return <li key={row.id} className="notification" data-unread={!row.read_at}>
          {row.target_path
            ? <a href={catalogHref(row.target_path, locale)} onClick={() => void markOne(row)}>{label}</a>
            : <button className="notification__plain" onClick={() => void markOne(row)}>{label}</button>}
          {row.target_kind && !row.target_path
            && <p className="notification__unavailable">{text(
              "Nội dung liên quan không còn khả dụng.", "Related content is no longer available.")}</p>}
        </li>;
      })}</ul>}
  </section>;
}
