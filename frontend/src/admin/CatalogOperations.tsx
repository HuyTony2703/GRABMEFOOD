import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AccountState } from "../account/AccountProvider";
import type { Locale } from "../catalog/catalogPage";
import type { CatalogKind } from "./catalogFields";
import { catalogReceipt, type CatalogOperation as Operation } from "./catalogReceipt";

export function CatalogOperations({ kind, targetId, label, request, client, userId, locale, onComplete, onBlocked }: {
  kind: CatalogKind; targetId: string; label: string; request: AccountState["request"]; client: SupabaseClient | null;
  userId?: string; locale: Locale; onComplete: () => void; onBlocked: (value: boolean) => void;
}) {
  const t = (vi: string, en: string) => locale === "en" ? en : vi;
  const [file, setFile] = useState<File | null>(null), [confirmation, setConfirmation] = useState(false);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [binding, setBinding] = useState<{ id: string; action: "publish" | "delete" } | null>(null);
  const [operation, setOperation] = useState<Operation | null>(null), [stagingPath, setStagingPath] = useState("");
  const live = useRef(true), running = useRef(false), notified = useRef("");
  const alert = useRef<HTMLParagraphElement>(null), confirmButton = useRef<HTMLButtonElement>(null);
  const unresolved = !!binding && operation?.status !== "complete" && operation?.status !== "cancelled";
  const disabled = busy || unresolved || (operation?.action === "delete" && operation.status === "complete");
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => { onBlocked(busy || unresolved); }, [busy, unresolved, onBlocked]);
  useEffect(() => () => onBlocked(false), [onBlocked]);
  useEffect(() => { if (error) alert.current?.focus(); }, [error]);
  useEffect(() => { if (confirmation) confirmButton.current?.focus(); }, [confirmation]);
  function parse(value: unknown, id: string, action: "publish" | "delete") {
    return catalogReceipt(value, id, { kind, targetId, action });
  }
  function dismiss() {
    setBinding(null); setOperation(null); setStagingPath(""); setFile(null); setError("");
  }
  function accept(result: Operation) {
    if (!live.current) return;
    setOperation(result);
    if (["complete", "cancelled"].includes(result.status) && notified.current !== result.id) {
      notified.current = result.id; onComplete();
    }
  }
  async function command(action: "publish" | "delete", uploadId?: string, extension?: string) {
    const id = crypto.randomUUID();
    setBinding({ id, action }); setOperation(null);
    // HTTP errors/session changes do not prove that reservation never committed.
    const result = await request(`/api/admin/catalog/${kind}/${targetId}/operations`,
      { method: "POST", body: JSON.stringify({ requestId: id, action, uploadId, extension }) });
    accept(parse(result, id, action));
  }
  async function discardStaging(path: string) {
    if (!client) return false;
    try { return !(await client.storage.from("gmf-staging").remove([path])).error; }
    catch { return false; }
  }
  async function publish() {
    if (running.current || disabled) return;
    if (!file || file.size < 1 || file.size > 5_242_880 || !["image/png", "image/jpeg"].includes(file.type)) {
      setError(t("Chọn JPEG/PNG không quá 5 MiB. Server kiểm thêm giới hạn 20 megapixel.",
        "Choose JPEG/PNG up to 5 MiB. The server also checks the 20-megapixel limit.")); return;
    }
    if (!client || !userId) { setError(t("Không có phiên upload hợp lệ.", "Upload session unavailable.")); return; }
    running.current = true; setBusy(true); setError(""); setConfirmation(false); setOperation(null); setBinding(null);
    let uploaded = false, path = "";
    try {
      const uploadId = crypto.randomUUID(), extension = file.type === "image/png" ? "png" : "jpg";
      path = `${userId}/${uploadId}.${extension}`; setStagingPath(path);
      const result = await client.storage.from("gmf-staging").upload(path, file, { contentType: file.type, upsert: false });
      if (result.error) { if (live.current) throw new Error("upload_unconfirmed"); return; }
      uploaded = true;
      if (!live.current) { await discardStaging(path); return; }
      await command("publish", uploadId, extension);
    } catch {
      if (!live.current) return;
      if (uploaded) setError(t("Chưa xác nhận kết quả publish. Giữ mã thao tác và đọc lại biên nhận.",
        "Publish outcome not confirmed. Keep the operation ID and refresh the receipt."));
      else setError(t("Chưa xác nhận upload staging; chưa gửi lệnh Catalog. Giữ đường dẫn để kiểm tra/dọn upload dở.",
        "Staging upload not confirmed; no Catalog command was sent. Keep the path to inspect or clean unfinished uploads."));
    } finally { running.current = false; if (live.current) setBusy(false); }
  }
  async function remove() {
    if (running.current || disabled || !confirmation) return;
    running.current = true; setBusy(true); setError(""); setConfirmation(false);
    try { await command("delete"); }
    catch {
      if (!live.current) return;
      setError(t("Chưa xác nhận kết quả xóa. Đọc lại biên nhận trước khi thử thao tác khác.",
        "Deletion outcome not confirmed. Refresh the receipt before another action."));
    }
    finally { running.current = false; if (live.current) setBusy(false); }
  }
  async function refresh() {
    if (!binding || running.current) return;
    const current = binding;
    running.current = true; setBusy(true); setError("");
    try { accept(parse(await request(`/api/admin/catalog-operations/${current.id}`), current.id, current.action)); }
    catch {
      if (!live.current) return;
      setError(t("Chưa đọc được biên nhận. Giữ mã thao tác và thử đọc lại.",
        "Receipt not confirmed. Keep the operation ID and try reading again."));
    }
    finally { running.current = false; if (live.current) setBusy(false); }
  }
  return <section aria-label={t("Ảnh và xóa nội dung", "Catalog media and deletion")}>
    <h2>{label}</h2>
    <p>{t("Publish chỉ hoàn tất sau khi server kiểm ảnh, gắn nội dung và xác nhận cleanup.",
      "Publishing completes only after server image validation, Catalog attachment and confirmed cleanup.")}</p>
    <form className="account-form" onSubmit={e => { e.preventDefault(); void publish(); }}>
      <label htmlFor="catalog-image-file">{t("Ảnh Catalog (JPEG/PNG)", "Catalog image (JPEG/PNG)")}
        <input id="catalog-image-file" type="file" accept="image/png,image/jpeg" disabled={disabled}
          onChange={e => { setFile(e.target.files?.[0] ?? null); setError(""); }} />
      </label>
      <button disabled={disabled}>{t("Kiểm tra và publish ảnh", "Validate and publish image")}</button>
    </form>
    <button disabled={disabled} onClick={() => { setConfirmation(true); setOperation(null); setBinding(null); setError(""); }}>
      {t("Xóa nội dung", "Delete content")}</button>
    {confirmation && <section role="group" aria-label={t("Xác nhận xóa nội dung", "Confirm content deletion")}>
      <h3>{t("Xóa nội dung này?", "Delete this content?")}</h3><p>{label} · {targetId}</p>
      <p>{t("Nội dung không còn khả dụng; xóa món, bình luận/reply liên quan và giữ marker đã lưu. Chỉ dọn ảnh upload hết tham chiếu. Không thể hoàn tác.",
        "Makes the content unavailable, removes related dishes/comments/replies and keeps saved markers. Cleans only uploaded images with no remaining references. This cannot be undone.")}</p>
      <div className="admin-actions">
        <button onClick={() => setConfirmation(false)}>{t("Hủy", "Cancel")}</button>
        <button ref={confirmButton} disabled={busy} onClick={() => void remove()}>
          {t("Xác nhận xóa nội dung", "Confirm content deletion")}</button>
      </div>
    </section>}
    {error && <p role="alert" tabIndex={-1} ref={alert}>{error}</p>}
    {stagingPath && <p className="admin-operation-id">{t("Staging: ", "Staging: ")}{stagingPath}</p>}
    {binding && <p className="admin-operation-id">{t("Mã thao tác: ", "Operation ID: ")}{binding.id}</p>}
    {busy && <p role="status">{t("Đang xác minh tiến trình…", "Verifying Catalog operation…")}</p>}
    {!busy && operation && <p role="status">{operation.status === "complete"
      ? t("Thao tác Catalog đã hoàn tất.", "Catalog operation completed.")
      : operation.status === "cancelled" ? t("Thao tác Catalog đã hủy. Không báo hoàn tất.", "Catalog operation cancelled. No completion was reported.")
      : operation.status === "pending" ? t("Thao tác Catalog đang chờ xử lý.", "Catalog operation is pending.")
        : t("Thao tác Catalog chưa hoàn tất; cần đối soát vận hành.", "Catalog operation is partial and requires operational reconciliation.")}</p>}
    {binding && <button disabled={busy} onClick={() => void refresh()}>{t("Tải lại biên nhận Catalog", "Refresh Catalog receipt")}</button>}
    {(operation?.status === "complete" || operation?.status === "cancelled")
      && <button disabled={busy} onClick={dismiss}>{t("Đóng kết quả", "Dismiss result")}</button>}
  </section>;
}
