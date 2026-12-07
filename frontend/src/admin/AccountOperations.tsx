import { useEffect, useRef, useState } from "react";
import type { AccountState } from "../account/AccountProvider";
import type { Locale } from "../catalog/catalogPage";

type Action = "lock" | "unlock" | "delete";
interface Operation { id: string; targetId: string; action: Action; status: "pending" | "partial" | "complete"; completedAt: string | null }
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function parse(value: unknown, id: string, target?: string, action?: Action): Operation {
  if (!value || typeof value !== "object") throw new Error("unconfirmed");
  const r = value as Operation;
  if (r.id !== id || typeof r.targetId !== "string" || !uuid.test(r.targetId)
    || !["lock", "unlock", "delete"].includes(r.action) || !["pending", "partial", "complete"].includes(r.status)
    || (target !== undefined && target !== r.targetId) || (action !== undefined && action !== r.action)
    || (r.status === "complete" ? typeof r.completedAt !== "string" || !Number.isFinite(Date.parse(r.completedAt))
      : r.completedAt !== null)) throw new Error("unconfirmed");
  return r;
}

export function AccountOperations({ userId, request, locale }: {
  userId?: string; request: AccountState["request"]; locale: Locale;
}) {
  const t = (vi: string, en: string) => locale === "en" ? en : vi;
  const [target, setTarget] = useState("");
  const [action, setAction] = useState<Action>("lock");
  const [confirmation, setConfirmation] = useState(false);
  const [operation, setOperation] = useState<Operation | null>(null);
  const [requestId, setRequestId] = useState("");
  const [existing, setExisting] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const live = useRef(true), running = useRef(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const confirmButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);
  useEffect(() => { if (confirmation) confirmButton.current?.focus(); }, [confirmation]);
  const unresolved = !!requestId && operation?.status !== "complete";
  const frozen = busy || unresolved;
  const normalized = target.trim().toLowerCase();
  function resetCompleted() {
    setConfirmation(false); setError("");
    if (operation?.status === "complete") { setOperation(null); setRequestId(""); }
  }
  function review() {
    if (running.current || frozen) return;
    if (!uuid.test(normalized) || !userId || normalized === userId.toLowerCase()) {
      setError(t("Nhập UUID hợp lệ của tài khoản khác.", "Enter a valid ID for another account.")); return;
    }
    setError(""); setConfirmation(true);
  }
  async function execute() {
    if (running.current || frozen || !confirmation) return;
    running.current = true; setBusy(true); setError(""); setConfirmation(false);
    const id = crypto.randomUUID();
    setRequestId(id); setOperation(null);
    try {
      const value = await request(`/api/admin/accounts/${normalized}/operations`,
        { method: "POST", body: JSON.stringify({ requestId: id, action }) });
      const result = parse(value, id, normalized, action);
      if (live.current) setOperation(result);
    } catch {
      // A denial/session change may arrive AFTER reservation committed.
      if (live.current) setError(t("Chưa xác nhận được kết quả. Giữ mã thao tác và đọc lại biên nhận; không tạo yêu cầu khác.",
        "Outcome not confirmed. Keep the operation ID and refresh its receipt; do not create another command."));
    } finally {
      running.current = false;
      if (live.current) setBusy(false);
    }
  }
  async function read(id: string, recovery: boolean) {
    if (running.current || !uuid.test(id)) {
      if (!running.current) setError(t("Mã thao tác phải là UUID hợp lệ.", "Enter a valid operation ID."));
      return;
    }
    running.current = true; setBusy(true); setError("");
    try {
      const value = await request(`/api/admin/account-operations/${id}`);
      const result = parse(value, id, recovery ? undefined : normalized, recovery ? undefined : action);
      if (live.current) {
        setRequestId(id); setOperation(result); setTarget(result.targetId); setAction(result.action); setConfirmation(false);
      }
    } catch {
      if (live.current) setError(t("Chưa đọc được biên nhận đã xác minh. Giữ mã thao tác và thử đọc lại.",
        "Receipt not confirmed. Keep the operation ID and try reading it again."));
    } finally { running.current = false; if (live.current) setBusy(false); }
  }
  const labels: Record<Action, string> = {
    lock: t("Khóa tài khoản", "Lock account"), unlock: t("Mở khóa tài khoản", "Unlock account"), delete: t("Xóa tài khoản", "Delete account"),
  };
  return <section aria-labelledby="account-admin-heading">
    <h2 id="account-admin-heading">{t("Quản trị tài khoản", "Account administration")}</h2>
    <p>{t("Nhập ID tài khoản cần quản trị. Server kiểm lại quyền và bảo vệ admin active cuối.",
      "Enter the account ID to manage. The server rechecks permissions and protects the last active administrator.")}</p>
    <form className="account-form" onSubmit={e => { e.preventDefault(); review(); }}>
      <label htmlFor="account-admin-target">{t("ID tài khoản đích", "Target account ID")}
        <input id="account-admin-target" value={target} disabled={frozen} spellCheck={false}
          onChange={e => { setTarget(e.target.value); resetCompleted(); }} />
      </label>
      <label htmlFor="account-admin-action">{t("Thao tác tài khoản", "Account action")}
        <select id="account-admin-action" value={action} disabled={frozen}
          onChange={e => { setAction(e.target.value as Action); resetCompleted(); }}>
          {(["lock", "unlock", "delete"] as Action[]).map(a => <option key={a} value={a}>{labels[a]}</option>)}
        </select>
      </label>
      <button disabled={frozen}>{t("Xem lại thao tác tài khoản", "Review account action")}</button>
    </form>
    {confirmation && <section role="group" aria-label={t("Xác nhận thao tác tài khoản", "Confirm account action")}>
      <h3>{labels[action]}</h3><p>{normalized}</p>
      <p>{action === "delete"
        ? t("Xóa Auth, dữ liệu riêng và bình luận/reply liên quan; không thể hoàn tác. Giữ ảnh Catalog; chỉ dọn staging riêng.",
          "Deletes Auth, private data and related comments/replies; this cannot be undone. Catalog images are retained; only private staging is cleaned.")
        : action === "lock" ? t("Chặn thao tác từ phiên đang mở; không xóa dữ liệu.",
          "Blocks actions from existing sessions without deleting data.")
          : t("Chỉ mở khóa sau khi Auth và trạng thái ứng dụng đã được xác nhận.",
            "Unlocks only after Auth and application state are confirmed.")}</p>
      <div className="admin-actions">
        <button onClick={() => setConfirmation(false)}>{t("Hủy", "Cancel")}</button>
        <button ref={confirmButton} disabled={busy} onClick={() => void execute()}>
          {t("Xác nhận thao tác tài khoản", "Confirm account action")}</button>
      </div>
    </section>}
    {error && <p role="alert" tabIndex={-1} ref={alert}>{error}</p>}
    {requestId && <p>{t("Mã thao tác: ", "Operation ID: ")}<output aria-label={t("Mã thao tác", "Operation ID")}>{requestId}</output></p>}
    {busy && <p role="status">{t("Đang xác minh thao tác…", "Verifying account action…")}</p>}
    {!busy && operation && <p role="status">{operation.status === "complete"
      ? t("Thao tác tài khoản đã hoàn tất.", "Account action completed.")
      : operation.status === "pending" ? t("Thao tác tài khoản đang chờ xử lý.", "Account action is pending.")
        : t("Thao tác chưa hoàn tất; cần đối soát vận hành. Không tự gửi lại lệnh Auth.",
          "Account action is partial and requires operational reconciliation. Do not resend Auth commands.")}</p>}
    {requestId && <button disabled={busy} onClick={() => void read(requestId, false)}>
      {t("Tải lại biên nhận", "Refresh receipt")}</button>}
    <form className="account-form" onSubmit={e => { e.preventDefault(); void read(existing.trim().toLowerCase(), true); }}>
      <label htmlFor="account-admin-existing">{t("Mã thao tác đã có", "Existing operation ID")}
        <input id="account-admin-existing" value={existing} spellCheck={false} disabled={busy || unresolved}
          onChange={e => setExisting(e.target.value)} />
      </label>
      <button disabled={busy || unresolved}>{t("Đọc biên nhận", "Read receipt")}</button>
    </form>
  </section>;
}
