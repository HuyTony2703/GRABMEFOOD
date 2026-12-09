import { useEffect, useId, useRef, useState } from "react";
import { SiteIcon } from "../SiteIcon";
import { useAccount } from "./AccountProvider";
import type { Collection, Kind } from "./AccountPages";
import { catalogHref, type Locale } from "../catalog/catalogPage";

type SaveProps = { kind: Kind; targetId: string; locale: Locale; previewMedia?: { src: string; alt: string } };

export function SaveButton({ kind, targetId, locale, previewMedia }: SaveProps) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  if (account.status === "loading") return <button disabled>{text("Đang tải…", "Loading…")}</button>;
  if (account.status !== "signed-in") return <a className="save-guest-link" href={catalogHref("/tai-khoan", locale,
    typeof location === "undefined" ? "" : `returnTo=${encodeURIComponent(location.pathname + location.search)}`)}>
    <SiteIcon name="bookmark" />
    <span>{text("Đăng nhập để lưu", "Sign in to save")}</span></a>;
  return <SaveChooser key={account.userId} kind={kind} targetId={targetId} locale={locale} previewMedia={previewMedia} />;
}
function SaveChooser({ kind, targetId, locale, previewMedia }: SaveProps) {
  const { request } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Collection[]>([]);
  const [selected, setSelected] = useState("");
  const [phase, setPhase] = useState<"idle" | "loading" | "creating" | "saving">("idle");
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const busy = phase !== "idle";
  const writing = phase === "creating" || phase === "saving";
  const [message, setMessage] = useState("");
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const newNameInput = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);
  const loadingRequest = useRef<AbortController | null>(null);

  useEffect(() => () => loadingRequest.current?.abort(), []);

  useEffect(() => {
    const panel = dialog.current;
    if (panel) {
      if (typeof panel.showModal === "function") {
        if (!panel.open) panel.showModal();
      } else panel.open = true;
      title.current?.focus();
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (creating) newNameInput.current?.focus();
  }, [creating]);

  function close(feedback = "") {
    loadingRequest.current?.abort();
    restoreFocus.current = true;
    dialog.current?.close?.();
    setOpen(false);
    setPhase("idle");
    setCreating(false);
    setNewName("");
    setMessage(feedback);
  }

  async function load() {
    const pending = new AbortController();
    loadingRequest.current = pending;
    setRows([]); setSelected(""); setMessage(""); setPhase("loading");
    try {
      const collections = await request<Collection[]>("/api/collections", {
        signal: AbortSignal.any([pending.signal, AbortSignal.timeout(15000)]),
      });
      if (!pending.signal.aborted) setRows((collections ?? []).filter(c => c.kind === kind));
    } catch {
      if (!pending.signal.aborted) setMessage(text("Không tải được bộ sưu tập. Mở lại để thử lại.", "Unable to load collections. Reopen to retry."));
    } finally {
      if (loadingRequest.current === pending) loadingRequest.current = null;
      if (!pending.signal.aborted) setPhase("idle");
    }
  }

  async function createCollection() {
    const trimmed = newName.trim();
    if (!trimmed || busy) return;
    setPhase("creating");
    setMessage("");
    try {
      const res = await request<Collection | Collection[]>("/api/collections", {
        method: "POST", body: JSON.stringify({ name: trimmed, kind }),
      });
      const created = Array.isArray(res) ? res[0] : res;
      if (created?.id) {
        setRows(current => current.some(row => row.id === created.id)
          ? current.map(row => row.id === created.id ? created : row)
          : [...current, created]);
        setSelected(created.id);
      } else {
        const collections = await request<Collection[]>("/api/collections");
        const matching = (collections ?? []).filter(row => row.kind === kind);
        const existingIds = new Set(rows.map(row => row.id));
        const added = matching.find(row => row.name === trimmed && !existingIds.has(row.id));
        setRows(matching);
        if (added) setSelected(added.id);
      }
      setCreating(false);
      setNewName("");
      setMessage(text("Đã tạo bộ sưu tập mới.", "Collection created."));
    } catch {
      setMessage(text("Chưa tạo được bộ sưu tập. Thử lại.", "Unable to create collection. Retry."));
    } finally {
      setPhase("idle");
    }
  }

  async function save() {
    setPhase("saving"); setMessage("");
    try {
      await request(`/api/collections/${selected}/items`, { method: "POST", body: JSON.stringify({ kind, targetId }) });
      close(text("Đã lưu vào bộ đã chọn.", "Saved to the selected collection."));
    } catch (e) { setMessage(e instanceof Error && e.message === "already_saved"
      ? text("Mục đã có trong bộ này.", "Already saved in this collection.")
      : text("Chưa lưu được. Thử lại hoặc đăng nhập lại.", "Not saved. Retry or sign in again.")); }
    finally { setPhase("idle"); }
  }

  return <div className="save-chooser">
    <button ref={trigger} type="button" className="save-trigger" disabled={busy} aria-expanded={open}
      aria-haspopup="dialog" aria-controls={open ? id : undefined} onClick={() => {
        if (open) close();
        else { setOpen(true); void load(); }
      }}>
      <SiteIcon name="bookmark" /><span>{text("Lưu", "Save")}</span>
    </button>
    {open && <dialog id={id} ref={dialog} className="save-chooser__dialog" aria-labelledby={`${id}-title`}
      onCancel={event => { event.preventDefault(); if (!writing) close(); }}>
      <section className="save-chooser__panel" aria-label={text("Chọn một bộ sưu tập", "Choose one collection")}>
        <header className="save-chooser__header">
          <h2 id={`${id}-title`} ref={title} tabIndex={-1}>{text("Lưu vào...", "Save to...")}</h2>
          <button type="button" disabled={writing} onClick={() => close()} aria-label={text("Đóng", "Close")}><SiteIcon name="close" /></button>
        </header>
        <fieldset disabled={busy}>
          <legend className="sr-only">{text("Chọn một bộ phù hợp loại", "Choose one matching collection")}</legend>
          {rows.length > 0 && <div className="yt-save-list">
            {rows.map((row, index) => <label className="yt-save-row" key={row.id}>
              <input className="sr-only" type="radio" name={`${id}-selection`} checked={selected === row.id}
                aria-labelledby={`${id}-name-${index}`} aria-describedby={`${id}-kind-${index}`}
                onChange={() => setSelected(row.id)} />
              <span className="yt-save-row__thumb" aria-hidden="true">
                {previewMedia ? <img src={previewMedia.src} alt={previewMedia.alt} /> : <SiteIcon name="utensils" />}
              </span>
              <span className="yt-save-row__copy">
                <strong id={`${id}-name-${index}`}>{row.name}</strong>
                <small id={`${id}-kind-${index}`}>{row.kind === "restaurant"
                  ? text("Riêng tư · Quán", "Private · Restaurants") : text("Riêng tư · Món", "Private · Dishes")}</small>
              </span>
              <span className="yt-save-row__bookmark" aria-hidden="true"><SiteIcon name="bookmark" /></span>
            </label>)}
          </div>}
        </fieldset>
        {busy && <p role="status">{text("Đang xử lý…", "Working…")}</p>}
        {message && <p role="status">{message}</p>}
        {!busy && !message && !rows.length && <p>{text("Chưa có bộ phù hợp.", "No matching collection yet.")}</p>}
        <footer className="save-chooser__footer">
          {!creating ? <button type="button" className="save-chooser__new" disabled={busy}
            onClick={() => { setCreating(true); setMessage(""); }}>
            <SiteIcon name="plus" />{text("Bộ sưu tập mới", "New collection")}
          </button> : <form className="save-chooser__create" onSubmit={event => {
            event.preventDefault();
            void createCollection();
          }}>
            <label className="sr-only" htmlFor={`${id}-new-name`}>{text("Tên bộ sưu tập mới", "New collection name")}</label>
            <input id={`${id}-new-name`} ref={newNameInput} type="text" maxLength={80} required disabled={busy}
              value={newName} placeholder={text("Nhập tên bộ sưu tập mới…", "New collection name…")}
              onChange={event => setNewName(event.target.value)} />
            <div className="save-chooser__create-actions">
              <button type="submit" className="save-chooser__submit" disabled={busy || !newName.trim()}>{text("Tạo bộ", "Create")}</button>
              <button type="button" disabled={busy} onClick={() => { setCreating(false); setNewName(""); }}>{text("Hủy", "Cancel")}</button>
            </div>
          </form>}
          <div className="save-chooser__actions">
            {!creating && <button type="button" disabled={writing} onClick={() => close()}>{text("Hủy", "Cancel")}</button>}
            <button type="button" className="save-chooser__submit" disabled={!selected || busy} onClick={() => void save()}>
              {text("Lưu vào bộ", "Save to collection")}
            </button>
          </div>
        </footer>
      </section>
    </dialog>}
    {!open && message && <p className="save-chooser__feedback" role="status">{message}</p>}
  </div>;
}
