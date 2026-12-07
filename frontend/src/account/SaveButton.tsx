import { useState } from "react";
import { useAccount } from "./AccountProvider";
import type { Collection, Kind } from "./AccountPages";
import { catalogHref, type Locale } from "../catalog/catalogPage";

export function SaveButton({ kind, targetId, locale }: { kind: Kind; targetId: string; locale: Locale }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  if (account.status === "loading") return <button disabled>{text("Đang tải…", "Loading…")}</button>;
  if (account.status !== "signed-in") return <a href={catalogHref("/tai-khoan", locale,
    typeof location === "undefined" ? "" : `returnTo=${encodeURIComponent(location.pathname + location.search)}`)}>
    {text("Đăng nhập để lưu", "Sign in to save")}</a>;
  return <SaveChooser key={account.userId} kind={kind} targetId={targetId} locale={locale} />;
}
function SaveChooser({ kind, targetId, locale }: { kind: Kind; targetId: string; locale: Locale }) {
    const account = useAccount();
    const text = (vi: string, en: string) => locale === "en" ? en : vi;
    const [open, setOpen] = useState(false);
    const [rows, setRows] = useState<Collection[]>([]);
    const [selected, setSelected] = useState("");
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    return <div className="save-chooser">
      <button disabled={busy} aria-expanded={open} onClick={async () => {
        setOpen(!open); setMessage(""); setSelected("");
        if (open) return;
        setBusy(true);
        try { setRows((await account.request<Collection[]>("/api/collections") ?? []).filter(c => c.kind === kind)); }
        catch { setMessage(text("Không tải được bộ sưu tập. Thử lại.", "Unable to load collections. Retry.")); }
        finally { setBusy(false); }
      }}>{text("Lưu", "Save")}</button>
      {open && <section aria-label={text("Chọn một bộ sưu tập", "Choose one collection")}>
        <fieldset disabled={busy}><legend>{text("Chọn một bộ phù hợp loại", "Choose one matching collection")}</legend>
          {rows.map(row => <label key={row.id}><input type="radio" name={`save-${targetId}`} checked={selected === row.id}
            onChange={() => setSelected(row.id)} />{row.name}</label>)}
        </fieldset>
        {!busy && !rows.length && <p>{text("Chưa có bộ phù hợp.", "No matching collection yet.")}</p>}
        <a href={catalogHref("/bo-suu-tap", locale)}>{text("Tạo hoặc quản lý bộ sưu tập", "Create or manage collections")}</a>
        <div className="account-actions">
          <button disabled={!selected || busy} onClick={async () => {
            setBusy(true); setMessage("");
            try {
              await account.request(`/api/collections/${selected}/items`, { method: "POST", body: JSON.stringify({ kind, targetId }) });
              setOpen(false); setMessage(text("Đã lưu vào bộ đã chọn.", "Saved to the selected collection."));
            } catch (e) { setMessage(e instanceof Error && e.message === "already_saved"
              ? text("Mục đã có trong bộ này.", "Already saved in this collection.")
              : text("Chưa lưu được. Thử lại hoặc đăng nhập lại.", "Not saved. Retry or sign in again.")); }
            finally { setBusy(false); }
          }}>{text("Lưu vào bộ", "Save to collection")}</button>
          <button disabled={busy} onClick={() => setOpen(false)}>{text("Hủy", "Cancel")}</button>
        </div>
      </section>}
      {message && <p role="status">{message}</p>}
    </div>;
}
