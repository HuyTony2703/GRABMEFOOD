import { useEffect, useState } from "react";
import { useAccount } from "./AccountProvider";
import { safeReturnPath } from "./authClient";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { NotificationsPage } from "../community/NotificationsPage";

export type Kind = "restaurant" | "dish";
export interface Collection { id: string; kind: Kind; name: string }
export interface SavedItem {
  targetId: string; kind: Kind; available: boolean;
  content: { name_vi?: string; name_en?: string; restaurant_id?: string };
}
export const itemHref = (item: SavedItem, locale: Locale) => catalogHref(item.kind === "restaurant"
  ? `/quan/${item.targetId}` : `/quan/${item.content.restaurant_id}/mon/${item.targetId}`, locale);

export function AccountPages({ path, locale, search }: { path: string; locale: Locale; search: string }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  return <main className="catalog-detail account-page">
    <h1>{path === "/bo-suu-tap" ? text("Bộ sưu tập", "Collections")
      : path === "/thong-bao" ? text("Thông báo", "Notifications")
      : path === "/random" ? "Random" : text("Tài khoản", "Account")}</h1>
    {account.status === "loading" ? <p role="status">{text("Đang tải tài khoản…", "Loading your account…")}</p>
      : account.status === "error" ? <p role="alert">{text("Không tải được tài khoản. Tải lại trang để thử lại.", "Account unavailable. Reload this page to retry.")}</p>
      : path === "/thong-bao" ? <NotificationsPage locale={locale} />
      : path.startsWith("/tai-khoan") ? <AuthForm locale={locale} path={path} search={search} />
      : account.status !== "signed-in" ? <p>
        <a href={catalogHref("/tai-khoan", locale, `returnTo=${encodeURIComponent(path)}`)}>{text("Đăng nhập", "Sign in")}</a>
        {" · "}{text("Để sử dụng dữ liệu đã lưu riêng tư.", "To use your private saved items.")}
      </p> : path === "/random" ? <RandomPage key={account.userId} locale={locale} />
      : <CollectionsPage key={account.userId} locale={locale} />}
  </main>;
}

function AuthForm({ locale, path, search }: { locale: Locale; path: string; search: string }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const recoveryReady = Boolean(account.recovery) && account.status === "signed-in";
  const missingRecoverySession = path.endsWith("khoi-phuc") && account.status !== "signed-in";
  const [mode, setMode] = useState<"login" | "signup" | "recover" | "password">(
    recoveryReady ? "password" : path.endsWith("khoi-phuc") ? "recover" : "login");
  useEffect(() => { if (recoveryReady) setMode("password"); }, [recoveryReady]);
  const [busy, setBusy] = useState(false);
  const callbackError = new URLSearchParams(search).has("error") || account.callbackFailed || missingRecoverySession;
  const [message, setMessage] = useState(missingRecoverySession
    ? text("Chưa có phiên khôi phục hợp lệ. Gửi lại email và mở liên kết mới trong trình duyệt này; không cần đăng ký lại.",
      "No valid recovery session. Request a new email and open its link in this browser; do not sign up again.") : callbackError
    ? text("Đăng nhập chưa hoàn tất. Thử lại; liên kết có thể đã hết hạn.", "Sign-in was not completed. Retry; the link may have expired.") : "");
  const [failed, setFailed] = useState(callbackError);
  const returnTo = safeReturnPath(new URLSearchParams(search).get("returnTo") ?? sessionStorage.getItem("gmf-return"));
  async function action(work: () => Promise<void>) {
    setBusy(true); setFailed(false); setMessage("");
    try { await work(); } catch (error) {
      setFailed(true);
      const code = (error as { code?: unknown } | null)?.code;
      setMessage(code === "over_email_send_rate_limit"
        ? text("Đã gửi quá nhiều email. Đợi khoảng một giờ rồi thử lại; đừng đăng ký lại.",
          "Too many emails were sent. Wait about an hour, then try again; do not sign up again.")
        : text("Không thực hiện được. Kiểm tra thông tin hoặc thử lại; liên kết có thể đã hết hạn.",
          "Unable to continue. Check your details or retry; the link may have expired."));
    } finally { setBusy(false); }
  }
  if (account.status === "signed-in" && mode !== "password") return <section>
    <p>{text("Bạn đã đăng nhập. Hãy xác nhận lại thao tác lưu nếu cần.", "You are signed in. Confirm your save action again if needed.")}</p>
    <a href={returnTo}>{text("Quay lại trang trước", "Return to previous page")}</a>{" · "}
    <a href={catalogHref("/quan-tri", locale)}>{text("Khu quản trị (cần quyền admin)", "Administration (admin access required)")}</a>{" · "}
    <button disabled={busy} onClick={() => void action(account.logout)}>{text("Đăng xuất", "Sign out")}</button>
    {message && <p role="alert">{message}</p>}
  </section>;
  if (!account.client) return null;
  const client = account.client;
  return <section>
    <div className="account-actions">
      {(["login", "signup", "recover"] as const).map(value => <button key={value} type="button"
        aria-pressed={mode === value} onClick={() => { setMode(value); setMessage(""); }}>
        {value === "login" ? text("Đăng nhập", "Sign in") : value === "signup" ? text("Đăng ký", "Sign up") : text("Quên mật khẩu", "Forgot password")}
      </button>)}
    </div>
    <form className="account-form" onSubmit={event => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      void action(async () => {
        const email = String(values.get("email") ?? "");
        const password = String(values.get("password") ?? "");
        sessionStorage.setItem("gmf-return", returnTo);
        const callback = `${location.origin}/tai-khoan/callback?lang=${locale}`;
        if (mode === "login") {
          const result = await client.auth.signInWithPassword({ email, password });
          if (result.error) throw result.error;
          location.assign(returnTo);
        } else if (mode === "signup") {
          const result = await client.auth.signUp({ email, password, options: { emailRedirectTo: callback } });
          if (result.error) throw result.error;
          // The product requires email confirmation; never silently accept an unconfirmed signup session.
          if (result.data.session) await client.auth.signOut({ scope: "local" });
          setMessage(text("Nếu đăng ký hợp lệ, hãy kiểm tra email xác thực rồi đăng nhập.", "If eligible, check your verification email, then sign in."));
        } else if (mode === "recover") {
          const result = await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/tai-khoan/khoi-phuc?lang=${locale}` });
          if (result.error) throw result.error;
          setMessage(text("Nếu email hợp lệ, hướng dẫn khôi phục sẽ được gửi.", "If eligible, recovery instructions will be emailed."));
        } else {
          const result = await client.auth.updateUser({ password });
          if (result.error) throw result.error;
          await account.logout();
          setMode("login");
          setMessage(text("Đã đổi mật khẩu. Đăng nhập lại để tiếp tục.", "Password changed. Sign in again to continue."));
        }
      });
    }}>
      {mode !== "password" && <label>Email<input name="email" type="email" autoComplete="email" required /></label>}
      {mode !== "recover" && <label>{text("Mật khẩu", "Password")}<input name="password" type="password"
        autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "login" ? 1 : 8} required /></label>}
      <button disabled={busy} type="submit">{busy ? text("Đang xử lý…", "Working…") : mode === "login" ? text("Đăng nhập bằng email", "Sign in with email")
        : mode === "signup" ? text("Tạo tài khoản", "Create account") : mode === "recover" ? text("Gửi email khôi phục", "Send recovery email") : text("Đặt mật khẩu mới", "Set new password")}</button>
    </form>
    {mode === "login" && <button disabled={busy} onClick={() => void action(async () => {
      sessionStorage.setItem("gmf-return", returnTo);
      const result = await client.auth.signInWithOAuth({ provider: "google", options: {
        redirectTo: `${location.origin}/tai-khoan/callback?lang=${locale}`,
        queryParams: { prompt: "select_account" },
      } });
      if (result.error) throw result.error;
    })}>{text("Tiếp tục với Google", "Continue with Google")}</button>}
    {message && <p role={failed ? "alert" : "status"}>{message}</p>}
  </section>;
}

function CollectionsPage({ locale }: { locale: Locale }) {
  const { request } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [collections, setCollections] = useState<Collection[]>([]);
  const [chosen, setChosen] = useState<Collection | null>(null);
  const [items, setItems] = useState<SavedItem[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [deleteId, setDeleteId] = useState("");
  async function perform(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch { setError(text("Không tải/lưu được. Thử lại hoặc đăng nhập lại.", "Unable to load/save. Retry or sign in again.")); }
    finally { setBusy(false); }
  }
  const reload = async () => setCollections(await request<Collection[]>("/api/collections") ?? []);
  useEffect(() => { let live = true;
    request<Collection[]>("/api/collections").then(rows => { if (live) setCollections(rows ?? []); })
      .catch(() => { if (live) setError(text("Không tải được. Thử lại.", "Unable to load. Retry.")); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [request]);
  return <section aria-busy={busy}>
    <a href={catalogHref("/random", locale)}>{text("Random từ mục đã lưu", "Random from saved items")}</a>
    <form className="account-form" onSubmit={e => {
      e.preventDefault(); const form = e.currentTarget; const data = new FormData(form);
      void perform(async () => { await request("/api/collections", { method: "POST",
        body: JSON.stringify({ name: data.get("name"), kind: data.get("kind") }) }); form.reset(); await reload(); });
    }}>
      <label>{text("Tên bộ mới", "New collection name")}<input name="name" maxLength={80} required /></label>
      <label>{text("Loại", "Type")}<select name="kind"><option value="restaurant">{text("Quán", "Restaurants")}</option><option value="dish">{text("Món", "Dishes")}</option></select></label>
      <button disabled={busy}>{text("Tạo bộ", "Create collection")}</button>
    </form>
    {!busy && !error && !collections.length && <p>{text("Chưa có bộ sưu tập. Tạo bộ đầu tiên để lưu quán hoặc món.", "No collections yet. Create your first collection to save restaurants or dishes.")}</p>}
    <ul className="account-list">{collections.map(c => <li key={c.id}><button disabled={busy} onClick={() => {
      setChosen(c); setItems([]); setDeleteId("");
      void perform(async () => setItems(await request<SavedItem[]>(`/api/collections/${c.id}/items`) ?? []));
    }}>{c.name}</button> <span>{c.kind === "restaurant" ? text("Quán", "Restaurants") : text("Món", "Dishes")}</span></li>)}</ul>
    {chosen && <section>
      <h2>{chosen.name}</h2>
      <form className="account-form" key={chosen.id} onSubmit={e => {
        e.preventDefault(); const name = String(new FormData(e.currentTarget).get("rename"));
        void perform(async () => { await request(`/api/collections/${chosen.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
          setChosen({ ...chosen, name: name.trim() }); await reload(); });
      }}>
        <label>{text("Tên bộ", "Collection name")}<input name="rename" defaultValue={chosen.name} maxLength={80} required /></label>
        <button disabled={busy}>{text("Đổi tên", "Rename")}</button>
      </form>
      {!busy && !items.length && <p>{text("Bộ này chưa có mục nào.", "This collection is empty.")}</p>}
      <ul className="account-list">{items.map(item => <li key={item.targetId}>
        {item.available ? <a href={itemHref(item, locale)}>{locale === "en" ? item.content.name_en : item.content.name_vi}</a>
          : <span>{text("Không còn khả dụng", "No longer available")}</span>}
        <button disabled={busy} onClick={() => void perform(async () => {
          await request(`/api/collections/${chosen.id}/items/${item.kind}/${item.targetId}`, { method: "DELETE" });
          setItems(old => old.filter(i => i.targetId !== item.targetId));
        })}>{text("Bỏ khỏi bộ", "Remove from collection")}</button>
      </li>)}</ul>
      <button disabled={busy} onClick={() => setDeleteId(chosen.id)}>{text("Xóa bộ", "Delete collection")}</button>
      {deleteId && <div role="group" aria-label={text("Xác nhận xóa bộ", "Confirm collection deletion")}>
        <p>{text("Chỉ xóa bộ và mục lưu trong bộ này, không xóa quán/món.", "Only this collection and its saved entries are removed, not the restaurants/dishes.")}</p>
        <button disabled={busy} onClick={() => void perform(async () => {
          await request(`/api/collections/${deleteId}`, { method: "DELETE" }); setChosen(null); setItems([]); setDeleteId(""); await reload();
        })}>{text("Xác nhận xóa", "Confirm deletion")}</button>
        <button onClick={() => setDeleteId("")}>{text("Hủy", "Cancel")}</button>
      </div>}
    </section>}
    {busy && <p role="status">{text("Đang xử lý…", "Working…")}</p>}
    {error && <p role="alert">{error} <button onClick={() => void perform(reload)}>{text("Thử lại", "Retry")}</button></p>}
  </section>;
}

function RandomPage({ locale }: { locale: Locale }) {
  const { request } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [kind, setKind] = useState<Kind>("restaurant");
  const [selectedMode, setSelectedMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [items, setItems] = useState<SavedItem[]>([]);
  const [result, setResult] = useState<{ state: string; item?: SavedItem } | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => { let live = true; setBusy(true); setError(false); setResult(null); setSelected([]); setItems([]);
    (async () => {
      const collections = await request<Collection[]>("/api/collections") ?? [];
      const rows = (await Promise.all(collections.filter(c => c.kind === kind)
        .map(c => request<SavedItem[]>(`/api/collections/${c.id}/items`)))).flatMap(r => r ?? []);
      if (live) setItems([...new Map(rows.filter(r => r.available).map(r => [r.targetId, r])).values()]);
    })().catch(() => { if (live) setError(true); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [kind, request]);
  return <section aria-busy={busy}>
    <label>{text("Loại", "Type")}<select disabled={busy} value={kind} onChange={e => setKind(e.target.value as Kind)}><option value="restaurant">{text("Quán", "Restaurants")}</option><option value="dish">{text("Món", "Dishes")}</option></select></label>
    <fieldset disabled={busy}><legend>{text("Tập mục tham gia", "Candidate set")}</legend>
      <label><input type="radio" checked={!selectedMode} onChange={() => { setSelectedMode(false); setResult(null); }} />{text("Toàn bộ đã lưu", "All saved items")}</label>
      <label><input type="radio" checked={selectedMode} onChange={() => { setSelectedMode(true); setResult(null); }} />{text("Tự chọn mục đã lưu", "Choose saved items")}</label>
    </fieldset>
    {selectedMode && <fieldset disabled={busy}><legend>{text("Chọn các mục", "Select items")}</legend>{items.map(item => <label key={item.targetId}>
      <input type="checkbox" checked={selected.includes(item.targetId)} onChange={e => setSelected(old => e.target.checked ? [...old, item.targetId] : old.filter(id => id !== item.targetId))} />
      {locale === "en" ? item.content.name_en : item.content.name_vi}
    </label>)}</fieldset>}
    <button disabled={busy} onClick={() => {
      setBusy(true); setError(false); setResult(null);
      void request<{ state: string; item?: SavedItem }>("/api/random", { method: "POST",
        body: JSON.stringify({ kind, ...(selectedMode ? { selected } : {}) }) })
        .then(setResult).catch(() => setError(true)).finally(() => setBusy(false));
    }}>{text("Bắt đầu random", "Start random")}</button>
    {busy && <p role="status">{text("Đang xử lý…", "Working…")}</p>}
    {error && <p role="alert">{text("Không thực hiện được. Thử lại hoặc đăng nhập lại.", "Unable to continue. Retry or sign in again.")}</p>}
    {result?.state === "empty" && <p role="status">{text("Không có mục đã lưu khả dụng. Hãy lưu/chọn mục rồi thử lại.", "No available saved items. Save or select items and try again.")}</p>}
    {result?.item && <p role="status"><a href={itemHref(result.item, locale)}>{locale === "en" ? result.item.content.name_en : result.item.content.name_vi}</a>
      {" · "}{text("Có thể lặp ở lượt sau.", "May repeat on the next draw.")}</p>}
  </section>;
}
