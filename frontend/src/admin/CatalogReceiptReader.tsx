import { useEffect, useRef, useState } from "react";
import type { AccountState } from "../account/AccountProvider";
import type { Locale } from "../catalog/catalogPage";
import { catalogReceipt, type CatalogOperation } from "./catalogReceipt";
export function CatalogReceiptReader({ request, locale }: { request: AccountState["request"]; locale: Locale }) {
  const t = (vi: string, en: string) => locale === "en" ? en : vi;
  const [id, setId] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false);
  const [operation, setOperation] = useState<CatalogOperation | null>(null);
  const live = useRef(true), running = useRef(false), alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);
  async function read() {
    if (running.current) return;
    const normalized = id.trim().toLowerCase();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(normalized)) {
      setError(t("Mã thao tác phải là UUID hợp lệ.", "Enter a valid operation ID.")); return;
    }
    running.current = true; setBusy(true); setError(""); setOperation(null);
    try {
      const result = catalogReceipt(await request(`/api/admin/catalog-operations/${normalized}`), normalized);
      if (live.current) setOperation(result);
    } catch {
      if (live.current) setError(t("Chưa đọc được biên nhận đã xác minh. Giữ mã và thử đọc lại.",
        "Receipt not confirmed. Keep the ID and try reading again."));
    } finally { running.current = false; if (live.current) setBusy(false); }
  }
  const kindLabels: Record<string, [string, string]> = {
    restaurant: ["Quán", "Restaurant"], dish: ["Món", "Dish"], article: ["Bài viết", "Article"],
    editorial_selection: ["Tuyển chọn", "Editorial selection"],
  };
  const actionLabels: Record<string, [string, string]> = {
    publish: ["đăng ảnh", "publish image"], delete: ["xóa nội dung", "delete content"],
  };
  const kind = operation ? (kindLabels[operation.kind] ?? [operation.kind, operation.kind]) : null;
  const action = operation ? (actionLabels[operation.action] ?? [operation.action, operation.action]) : null;
  const kindText = kind ? t(kind[0], kind[1]) : "";
  const actionText = action ? t(action[0], action[1]) : "";
  const statusText = operation?.status === "complete" ? t("hoàn tất", "complete")
    : operation?.status === "cancelled" ? t("đã hủy, không hoàn tất", "cancelled")
      : operation?.status === "partial" ? t("chưa hoàn tất", "partial") : t("đang chờ", "pending");
  return <section aria-label={t("Tra cứu biên nhận Catalog", "Catalog receipt lookup")}>
    <h2>{t("Tra cứu biên nhận Catalog", "Catalog receipt lookup")}</h2>
    <form className="account-form" onSubmit={e => { e.preventDefault(); void read(); }}>
      <label htmlFor="catalog-existing-operation">{t("Mã thao tác Catalog đã có", "Existing Catalog operation ID")}
        <input id="catalog-existing-operation" value={id} spellCheck={false} disabled={busy} onChange={e => setId(e.target.value)} />
      </label>
      <button disabled={busy}>{t("Đọc biên nhận Catalog", "Read Catalog receipt")}</button>
    </form>
    {busy && <p role="status">{t("Đang đọc biên nhận…", "Reading receipt…")}</p>}
    {error && <p role="alert" ref={alert} tabIndex={-1}>{error}</p>}
    {operation && <><p role="status">{t("Biên nhận Catalog: ", "Catalog receipt: ")}{statusText}</p>
      <p className="admin-operation-id">{operation.targetId}</p><p>{kindText} · {actionText}</p></>}
  </section>;
}
