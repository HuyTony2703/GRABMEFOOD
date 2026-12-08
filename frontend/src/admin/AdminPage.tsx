import { useEffect, useRef, useState } from "react";
import { useAccount, type AccountState } from "../account/AccountProvider";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { publicMedia } from "../catalog/publicMedia";
import { SiteIcon } from "../SiteIcon";
import { catalogFields, kindLabels, type CatalogKind } from "./catalogFields";
import { AccountOperations } from "./AccountOperations";
import { CatalogOperations } from "./CatalogOperations";
import { CatalogReceiptReader } from "./CatalogReceiptReader";
import { CatalogRelations } from "./CatalogRelations";

interface Row { id: string; is_public: boolean; [key: string]: unknown }
export function AdminPage({ locale }: { locale: Locale }) {
  const account = useAccount();
  const en = locale === "en";
  return <main className="catalog-detail account-page admin-page">
    <header className="page-banner"><h1>{en ? "Content administration" : "Quản trị nội dung"}</h1></header>
    {account.status === "loading" ? <p role="status">{en ? "Checking your account…" : "Đang kiểm tra tài khoản…"}</p>
      : account.status === "error" ? <p role="alert">{en ? "Account unavailable. Reload this page." : "Không tải được tài khoản. Hãy tải lại trang."}</p>
      : account.status !== "signed-in" ? <div className="private-gate-card">
        <p>{en ? "This page requires an administrator account and the Spring Boot backend (127.0.0.1:8080)."
          : "Trang này yêu cầu tài khoản quản trị và backend Spring Boot (127.0.0.1:8080)."}</p>
        <a className="private-gate-card__cta" href={catalogHref("/tai-khoan", locale, "returnTo=%2Fquan-tri")}>{en ? "Sign in" : "Đăng nhập"}</a>
      </div>
      : <Workspace key={account.userId} account={account} locale={locale} />}
  </main>;
}

function Workspace({ account, locale }: { account: AccountState; locale: Locale }) {
  const t = (vi: string, en: string) => locale === "en" ? en : vi;
  const [kind, setKind] = useState<CatalogKind>("restaurant");
  const [rows, setRows] = useState<Row[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "error" | "denied">("loading");
  const [reload, setReload] = useState(0);
  const [verified, setVerified] = useState(false);
  const [catalogTarget, setCatalogTarget] = useState<{ kind: CatalogKind; row: Row } | null>(null);
  const [catalogBlocked, setCatalogBlocked] = useState(false);
  const [relationsTarget, setRelationsTarget] = useState<{ kind: "restaurant" | "editorial_selection"; id: string } | null>(null);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [editor, setEditor] = useState<Row | "new" | null>(null);
  const [confirm, setConfirm] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const alert = useRef<HTMLParagraphElement>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const openMenu = useRef<HTMLDivElement>(null);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const catalogHeading = useRef<HTMLHeadingElement>(null);
  const relationsHeading = useRef<HTMLHeadingElement>(null);
  const catalogTrigger = useRef<HTMLButtonElement | null>(null);
  const relationsTrigger = useRef<HTMLButtonElement | null>(null);
  const base = `/api/admin/catalog/${kind}`;
  useEffect(() => {
    let current = true;
    setPhase("loading"); setEditor(null); setConfirm(null); setOpenMenuId(null); setMessage("");
    account.request<Row[]>(base).then(result => {
      if (!current) return;
      if (!Array.isArray(result)) throw new Error("unconfirmed");
      setRows(result); setPhase("ready"); setUncertain(false); setVerified(true);
    }).catch(error => {
      if (!current) return;
      setRows([]); setPhase(error instanceof Error && error.message === "forbidden" ? "denied" : "error");
    });
    return () => { current = false; };
  }, [account.request, base, reload]);
  useEffect(() => { if (failed && message) alert.current?.focus(); }, [failed, message]);
  useEffect(() => { if (catalogTarget) catalogHeading.current?.focus(); }, [catalogTarget]);
  useEffect(() => { if (relationsTarget) relationsHeading.current?.focus(); }, [relationsTarget]);
  useEffect(() => {
    if (!openMenuId) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !openMenu.current?.contains(event.target)) setOpenMenuId(null);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [openMenuId]);

  async function write(path: string, method: string, body: Record<string, unknown>) {
    setBusy(true); setMessage(""); setFailed(false);
    try {
      const result = await account.request<Row[]>(path, { method, body: JSON.stringify(body) });
      if (!Array.isArray(result) || result.length !== 1 || !result[0].id) throw new Error("unconfirmed");
      const saved = result[0];
      setRows(old => old.some(r => r.id === saved.id) ? old.map(r => r.id === saved.id ? saved : r) : [saved, ...old]);
      setEditor(null); setConfirm(null); setMessage(t("Đã lưu thay đổi được xác nhận.", "Changes confirmed and saved."));
      trigger.current?.focus();
    } catch (error) {
      setFailed(true); setUncertain(true); setConfirm(null);
      if (error instanceof Error && error.message === "forbidden") {
        setPhase("denied"); setRows([]); setEditor(null);
      }
      setMessage(t("Chưa xác nhận được thay đổi. Tải lại danh sách và kiểm tra trước khi thử lại.",
        "Change not confirmed. Reload the list and check it before trying again."));
    } finally { setBusy(false); }
  }

  const publicCount = rows.filter(row => row.is_public).length;
  if (phase === "denied") return <p role="alert">{t("Bạn không có quyền quản trị.", "An administrator account is required.")}</p>;
  return <>
    {phase === "ready" && <nav className="admin-jump-nav" aria-label={t("Điều hướng quản trị", "Admin navigation")}>
      <a href="#admin-content">{t("Nội dung", "Content")}</a>
      <a href="#admin-accounts">{t("Tài khoản", "Accounts")}</a>
    </nav>}
    <section className="section-card" id="admin-content">
      <h2>{t("Nội dung", "Content")}</h2>
      <p>{t("Quản lý nội dung VI/EN và trạng thái Công khai/Ẩn. Quyền được kiểm lại ở server.",
        "Manage VI/EN content and Public/Hidden visibility. The server checks permissions for every action.")}</p>
      {phase === "ready" && <dl className="admin-stats">
        <div><dt>{t("Tổng số mục", "Total items")}</dt><dd>{rows.length}</dd></div>
        <div><dt>{t("Đang công khai", "Public count")}</dt><dd>{publicCount}</dd></div>
        <div><dt>{t("Đang ẩn", "Hidden count")}</dt><dd>{rows.length - publicCount}</dd></div>
      </dl>}
      <div className="admin-toolbar">
        <label htmlFor="admin-kind">{t("Loại nội dung", "Content type")}</label>
        <select id="admin-kind" value={kind} disabled={busy}
          onChange={e => setKind(e.target.value as CatalogKind)}>
          {(Object.keys(kindLabels) as CatalogKind[]).map(k => <option key={k} value={k}>{kindLabels[k][locale]}</option>)}
        </select>
        <button disabled={busy} onClick={() => setReload(n => n + 1)}>{t("Tải lại danh sách", "Reload list")}</button>
        {phase === "ready" && <button disabled={busy || uncertain} onClick={() => setEditor("new")}>
          {t("Tạo nội dung", "New content")}</button>}
      </div>
      {message && <p ref={alert} tabIndex={-1} role={failed ? "alert" : "status"}>{message}</p>}
      {phase === "loading" && <p role="status">{t("Đang tải nội dung…", "Loading content…")}</p>}
      {phase === "error" && <>
        <p role="alert">{t("Không xác minh được quyền hoặc tải nội dung. Hãy thử tải lại.",
          "Unable to verify access or load content. Reload the list to retry.")}</p>
        <p className="admin-hint">{t("Kiểm tra backend Spring Boot đang chạy trên cổng 8080 và tài khoản có quyền quản trị.",
          "Check that the Spring Boot backend is running on port 8080 and that your account has admin access.")}</p>
      </>}
      {phase === "ready" && <>
        {editor && <ContentEditor key={editor === "new" ? `new-${kind}` : editor.id} kind={kind}
          row={editor === "new" ? null : editor} locale={locale} disabled={busy || uncertain}
          cancel={() => { setEditor(null); trigger.current?.focus(); }}
          save={body => void write(editor === "new" ? base : `${base}/${editor.id}`,
            editor === "new" ? "POST" : "PATCH", body)} />}
        {!rows.length && <p>{t("Chưa có nội dung loại này.", "No content of this type yet.")}</p>}
        <ul className="admin-list">{rows.map(row => {
          const menuOpen = openMenuId === row.id;
          const menuId = `admin-row-menu-${row.id}`;
          const media = publicMedia(typeof row.image_key === "string" ? row.image_key : null, locale, account.storageOrigin);
          const subtitle = kind === "dish" && typeof row.price_vnd === "number"
            ? new Intl.NumberFormat(t("vi-VN", "en-VN"), { style: "currency", currency: "VND" }).format(row.price_vnd)
            : typeof row.slug === "string" ? row.slug : "";
          const closeMenu = () => {
            const button = menuTrigger.current;
            button?.focus();
            setOpenMenuId(null);
            return button;
          };

          return <li key={row.id}>
            {media ? <img className="admin-list__thumbnail" src={media.src} alt={media.alt}
              title={media.credit} width={64} height={48} loading="lazy" />
              : <span className="admin-list__thumbnail" aria-hidden="true"><SiteIcon name="utensils" /></span>}
            <div className="admin-list__copy">
              <div className="admin-list__heading">
                <strong>{String(row[`name_${locale}`] ?? row[`title_${locale}`] ?? row.id)}</strong>
                <span className={`status-badge status-badge--${row.is_public ? "public" : "hidden"}`}>
                  {row.is_public ? t("Công khai", "Public") : t("Đang ẩn", "Hidden")}
                </span>
              </div>
              {subtitle && <small>{subtitle}</small>}
            </div>
            <div className="admin-row-actions" ref={menuOpen ? openMenu : undefined}
              onBlur={event => {
                if (menuOpen && !event.currentTarget.contains(event.relatedTarget)) setOpenMenuId(null);
              }}
              onKeyDown={event => {
                if (menuOpen && event.key === "Escape") { event.stopPropagation(); closeMenu(); }
              }}>
              <button type="button" className="admin-row-toggle" ref={menuOpen ? menuTrigger : undefined}
                disabled={busy || uncertain} aria-label={t("Thao tác", "Actions")} aria-expanded={openMenuId === row.id}
                aria-controls={menuOpen ? menuId : undefined}
                onClick={() => setOpenMenuId(menuOpen ? null : row.id)}><SiteIcon name="more" /></button>
              {menuOpen && <div className="admin-row-menu" id={menuId}>
                <button type="button" onClick={() => { trigger.current = closeMenu(); setEditor(row); }}>{t("Sửa", "Edit")}</button>
                <button type="button" onClick={() => { trigger.current = closeMenu(); setConfirm(row); }}>
                  {row.is_public ? t("Ẩn", "Hide") : t("Công khai", "Make public")}</button>
                <button type="button" disabled={catalogBlocked} onClick={() => {
                  catalogTrigger.current = closeMenu();
                  setCatalogTarget({ kind, row });
                }}>{t("Ảnh và xóa nội dung", "Media and deletion")}</button>
                {(kind === "restaurant" || kind === "editorial_selection") && <button type="button" disabled={catalogBlocked}
                  onClick={() => {
                    relationsTrigger.current = closeMenu();
                    setRelationsTarget({ kind, id: row.id });
                  }}>{kind === "restaurant" ? t("Quản lý khu vực", "Manage areas") : t("Quản lý mục", "Manage items")}</button>}
              </div>}
            </div>
          </li>;
        })}</ul>
        {confirm && <section role="group" aria-label={t("Xác nhận thay đổi hiển thị", "Confirm visibility change")}>
          <h2>{confirm.is_public ? t("Ẩn nội dung?", "Hide content?") : t("Công khai nội dung?", "Make content public?")}</h2>
          <p><strong>{String(confirm[locale === "en" ? "name_en" : "name_vi"]
            ?? confirm[locale === "en" ? "title_en" : "title_vi"] ?? confirm.id)}</strong></p>
          <p>{kind === "restaurant" ? t("Ẩn quán làm các món thuộc quán không còn khả dụng. Công khai lại không bật món bị ẩn riêng.",
            "Hiding a restaurant makes its dishes unavailable. Republishing does not enable individually hidden dishes.")
            : t("Trạng thái sẽ áp dụng cho nội dung đã chọn.", "This changes visibility of the selected content.")}</p>
          <div className="admin-actions">
            <button disabled={busy} onClick={() => { setConfirm(null); trigger.current?.focus(); }}>{t("Hủy", "Cancel")}</button>
            <button disabled={busy} onClick={() => void write(`${base}/${confirm.id}/visibility`, "PATCH", { visible: !confirm.is_public })}>
              {confirm.is_public ? t("Xác nhận ẩn", "Confirm hide") : t("Xác nhận công khai", "Confirm publish")}</button>
          </div>
        </section>}
      </>}
    </section>
    {verified && catalogTarget && <section className="section-card" id="admin-catalog" aria-labelledby="admin-catalog-heading">
      <header className="admin-panel-heading">
        <h2 ref={catalogHeading} tabIndex={-1} id="admin-catalog-heading">{t("Vận hành Catalog", "Catalog operations")}</h2>
        <button type="button" disabled={catalogBlocked} onClick={() => {
          setCatalogTarget(null);
          catalogTrigger.current?.focus();
        }}>{t("Đóng", "Close")}</button>
      </header>
      <CatalogOperations key={`${catalogTarget.kind}/${catalogTarget.row.id}`}
        kind={catalogTarget.kind} targetId={catalogTarget.row.id}
        label={String(catalogTarget.row[`name_${locale}`] ?? catalogTarget.row[`title_${locale}`] ?? catalogTarget.row.id)}
        locale={locale} request={account.request} client={account.client} userId={account.userId}
        onBlocked={setCatalogBlocked} onComplete={() => setReload(n => n + 1)} />
    </section>}
    {verified && relationsTarget && <section className="section-card" id="admin-relations" aria-labelledby="admin-relations-heading">
      <header className="admin-panel-heading">
        <h2 ref={relationsHeading} tabIndex={-1} id="admin-relations-heading">{t("Quan hệ", "Relations")}</h2>
        <button type="button" onClick={() => {
          setRelationsTarget(null);
          relationsTrigger.current?.focus();
        }}>{t("Đóng", "Close")}</button>
      </header>
      <CatalogRelations key={`${relationsTarget.kind}/${relationsTarget.id}`}
        kind={relationsTarget.kind} id={relationsTarget.id} locale={locale} request={account.request} />
    </section>}
    {verified && <details className="admin-advanced">
      <summary>{t("Tra cứu biên nhận", "Look up receipts")}</summary>
      <CatalogReceiptReader request={account.request} locale={locale} />
    </details>}
    {verified && <div className="section-card" id="admin-accounts">
      <AccountOperations userId={account.userId} request={account.request} locale={locale} />
    </div>}
  </>;
}

function ContentEditor({ kind, row, locale, disabled, cancel, save }: {
  kind: CatalogKind; row: Row | null; locale: Locale; disabled: boolean;
  cancel: () => void; save: (body: Record<string, unknown>) => void;
}) {
  const fields = catalogFields(kind);
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(
    fields.map(f => [f.key, String(row?.[f.key] ?? (f.key === "sort_order" ? 0 : ""))])));
  const [visible, setVisible] = useState("false");
  return <form aria-label={locale === "en" ? "Content editor" : "Sửa nội dung"} className="account-form admin-editor"
    onSubmit={e => {
      e.preventDefault();
      const body: Record<string, unknown> = {};
      for (const field of fields) {
        const value = values[field.key];
        body[field.key] = field.nullable && value === "" ? null : field.number ? Number(value) : value;
      }
      if (!row) body.is_public = visible === "true";
      save(body);
    }}>
    <h2>{row ? (locale === "en" ? "Edit content" : "Sửa nội dung") : (locale === "en" ? "Create content" : "Tạo nội dung")}</h2>
    {fields.map(field => <label key={field.key} htmlFor={`admin-${field.key}`}>
      {field[locale]}
      {field.multiline ? <textarea id={`admin-${field.key}`} value={values[field.key]} disabled={disabled}
        rows={5} onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))} />
        : <input id={`admin-${field.key}`} value={values[field.key]} disabled={disabled} required={field.required}
          type={field.number ? "number" : "text"} step={field.key === "latitude" || field.key === "longitude" ? "any" : "1"}
          onChange={e => setValues(v => ({ ...v, [field.key]: e.target.value }))} />}
    </label>)}
    {!row && <label htmlFor="admin-visibility">{locale === "en" ? "Visibility" : "Hiển thị"}
      <select id="admin-visibility" value={visible} disabled={disabled} onChange={e => setVisible(e.target.value)}>
        <option value="false">{locale === "en" ? "Hidden" : "Ẩn"}</option>
        <option value="true">{locale === "en" ? "Public" : "Công khai"}</option>
      </select>
    </label>}
    <div className="admin-actions">
      <button type="submit" disabled={disabled}>{locale === "en" ? "Save content" : "Lưu nội dung"}</button>
      <button type="button" disabled={disabled} onClick={cancel}>{locale === "en" ? "Cancel editing" : "Hủy sửa"}</button>
    </div>
  </form>;
}
