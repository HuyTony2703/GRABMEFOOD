import { useEffect, useRef, useState, type ComponentProps } from "react";
import { useAccount } from "./AccountProvider";
import { safeReturnPath } from "./authClient";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { publicMedia } from "../catalog/publicMedia";
import { NotificationsPage } from "../community/NotificationsPage";
import { AccountProfile } from "./AccountProfile";
import { SettingsPage } from "./SettingsPage";
import { InlineConfirmation } from "./InlineConfirmation";
import { BrandLogo } from "../BrandLogo";
import { SiteIcon } from "../SiteIcon";

export type Kind = "restaurant" | "dish";
export interface Collection { id: string; kind: Kind; name: string }
export interface SavedItem {
  targetId: string; kind: Kind; available: boolean;
  content: { name_vi?: string; name_en?: string; restaurant_id?: string; image_key?: string | null };
}
export const itemHref = (item: SavedItem, locale: Locale) => catalogHref(item.kind === "restaurant"
  ? `/quan/${item.targetId}` : `/quan/${item.content.restaurant_id}/mon/${item.targetId}`, locale);

export function AccountPages({ path, locale, search }: { path: string; locale: Locale; search: string }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const authRoute = path.startsWith("/tai-khoan");
  const signedIn = account.status === "signed-in";
  const showAuthCard = authRoute && (account.status === "anonymous" ||
    (signedIn && path === "/tai-khoan/khoi-phuc" && account.recovery)) && Boolean(account.client);
  const hasOwnHeading = signedIn &&
    (path === "/random" || path === "/bo-suu-tap" || path === "/tai-khoan" || path === "/tai-khoan/callback");
  const banners: Record<string, { title: string; icon: ComponentProps<typeof SiteIcon>["name"] }> = {
    "/bo-suu-tap": { title: text("Bộ sưu tập", "Collections"), icon: "bookmark" },
    "/thong-bao": { title: text("Thông báo", "Notifications"), icon: "bell" },
    "/cai-dat": { title: text("Cài đặt", "Settings"), icon: "settings" },
    "/random": { title: "Random", icon: "switch" },
  };
  const banner = banners[path] ?? { title: text("Tài khoản", "Account"), icon: "user" };
  return <main className={path === "/cai-dat" ? "catalog-detail account-page settings-page" : "catalog-detail account-page"}>
    {!showAuthCard && !hasOwnHeading && <header className="page-banner account-banner">
      <span className="account-icon"><SiteIcon name={banner.icon} /></span>
      <h1>{banner.title}</h1>
    </header>}
    {path === "/cai-dat" ? <SettingsPage locale={locale} />
      : account.status === "loading" ? <p role="status">{text("Đang tải tài khoản…", "Loading your account…")}</p>
      : account.status === "error" ? <p role="alert">{text("Không tải được tài khoản. Tải lại trang để thử lại.", "Account unavailable. Reload this page to retry.")}</p>
      : path === "/thong-bao" ? <NotificationsPage locale={locale} />
      : path.startsWith("/tai-khoan") ? <AuthForm locale={locale} path={path} search={search} />
      : account.status !== "signed-in" ? <div className="private-gate-card">
        <span className="account-icon"><SiteIcon name="lock" /></span>
        <p>{text("Để sử dụng dữ liệu đã lưu riêng tư.", "To use your private saved items.")}</p>
        <a className="private-gate-card__cta" href={catalogHref("/tai-khoan", locale, `returnTo=${encodeURIComponent(path)}`)}>{text("Đăng nhập", "Sign in")}</a>
      </div> : path === "/random" ? <RandomPage key={account.userId} locale={locale} />
      : <CollectionsPage key={account.userId} locale={locale} />}
  </main>;
}

const oauthProviders = [
  { provider: "google", name: "Google" },
  { provider: "facebook", name: "Facebook" },
  { provider: "github", name: "GitHub" },
] as const;

function OAuthIcon({ provider }: { provider: typeof oauthProviders[number]["provider"] }) {
  return <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24">
    {provider === "google" ? <>
      <path fill="#4285F4" d="M21.8 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.5a4.7 4.7 0 0 1-2.04 3.08v2.55h3.3c1.93-1.77 3.04-4.38 3.04-7.46Z" />
      <path fill="#34A853" d="M12 22c2.75 0 5.05-.91 6.74-2.31l-3.3-2.55c-.91.61-2.07.98-3.44.98-2.66 0-4.92-1.81-5.73-4.24h-3.4v2.63A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.27 13.88a6.1 6.1 0 0 1 0-3.76V7.49h-3.4a10 10 0 0 0 0 9.02Z" />
      <path fill="#EA4335" d="M12 5.88c1.5 0 2.85.52 3.91 1.54l2.93-2.93A9.59 9.59 0 0 0 12 2a10 10 0 0 0-9.13 5.49l3.4 2.63C7.08 7.69 9.34 5.88 12 5.88Z" />
    </> : provider === "facebook" ? <>
      <circle cx="12" cy="12" r="11" fill="#0866FF" />
      <path fill="#fff" d="M13.8 22.86V15h2.63l.4-3.06H13.8V9.99c0-.89.25-1.49 1.52-1.49h1.62V5.76a21 21 0 0 0-2.36-.12c-2.33 0-3.92 1.42-3.92 4.03v2.27H8.03V15h2.63v7.92a11 11 0 0 0 3.14-.06Z" />
    </> : <path fill="currentColor" d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54l-.02-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 1.71 2.62 1.22 3.29 1.01.1-.73.39-1.23.71-1.52-2.5-.28-5.12-1.25-5.12-5.56 0-1.23.44-2.23 1.16-3.02-.12-.28-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.15a10.7 10.7 0 0 1 5.62 0c2.14-1.45 3.08-1.15 3.08-1.15.61 1.55.23 2.7.11 2.98.72.79 1.16 1.79 1.16 3.02 0 4.32-2.63 5.27-5.13 5.55.4.35.76 1.04.76 2.09l-.01 3.04c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z" />}
  </svg>;
}

function AuthForm({ locale, path, search }: { locale: Locale; path: string; search: string }) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const recoveryRoute = path === "/tai-khoan/khoi-phuc";
  const callbackRoute = path === "/tai-khoan/callback";
  const recoveryReady = recoveryRoute && Boolean(account.recovery) && account.status === "signed-in";
  const missingRecoverySession = recoveryRoute && account.status !== "signed-in";
  const [mode, setMode] = useState<"login" | "signup" | "recover" | "password">(
    recoveryReady ? "password" : recoveryRoute ? "recover" : "login");
  useEffect(() => { if (recoveryReady) setMode("password"); }, [recoveryReady]);
  const [busy, setBusy] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const callbackError = new URLSearchParams(search).has("error") || account.callbackFailed || missingRecoverySession;
  const [message, setMessage] = useState(missingRecoverySession
    ? text("Chưa có phiên khôi phục hợp lệ. Gửi lại email và mở liên kết mới trong trình duyệt này; không cần đăng ký lại.",
      "No valid recovery session. Request a new email and open its link in this browser; do not sign up again.") : callbackError
    ? text("Đăng nhập chưa hoàn tất. Thử lại; liên kết có thể đã hết hạn.", "Sign-in was not completed. Retry; the link may have expired.") : "");
  const [failed, setFailed] = useState(callbackError);
  const [returnTo] = useState(() => {
    const requested = new URLSearchParams(search).get("returnTo") ??
      (callbackRoute || recoveryRoute ? sessionStorage.getItem("gmf-return") : null);
    return safeReturnPath(requested, catalogHref("/", locale));
  });
  const [redirecting, setRedirecting] = useState(false);
  const shouldRedirect = redirecting || (callbackRoute && account.status === "signed-in");
  const signingIn = busy && (mode === "login" || mode === "signup") && account.status === "signed-in";
  const redirected = useRef(false);
  useEffect(() => {
    if (shouldRedirect && !redirected.current) {
      redirected.current = true;
      sessionStorage.removeItem("gmf-return");
      location.replace(returnTo);
    }
  }, [shouldRedirect, returnTo]);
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
  if (shouldRedirect || signingIn) return <p role="status">{text("Đang chuyển tới trang khám phá…", "Redirecting to discovery…")}</p>;
  if (account.status === "signed-in" && path === "/tai-khoan") return <div className="profile-hub">
    <AccountProfile key={account.userId} locale={locale} />
  </div>;
  if (account.status === "signed-in" && recoveryRoute && mode !== "password") return <section className="section-card">
    <p>{text("Bạn đã đăng nhập. Hãy xác nhận lại thao tác lưu nếu cần.", "You are signed in. Confirm your save action again if needed.")}</p>
    <div className="account-actions profile-hub__actions">
      <a href={returnTo}>{text("Quay lại trang trước", "Return to previous page")}</a>
      {account.isAdmin && <a href={catalogHref("/quan-tri", locale)}>{text("Khu quản trị (cần quyền admin)", "Administration (admin access required)")}</a>}
      <button type="button" disabled={busy} aria-expanded={confirmSignOut}
        onClick={() => setConfirmSignOut(true)}>{text("Đăng xuất", "Sign out")}</button>
    </div>
    {confirmSignOut && <InlineConfirmation locale={locale} message={text("Bạn có chắc muốn đăng xuất?", "Are you sure you want to sign out?")}
      confirmLabel={text("Xác nhận đăng xuất", "Confirm sign out")} cancelLabel={text("Hủy", "Cancel")}
      busy={busy} onCancel={() => setConfirmSignOut(false)} onConfirm={() => void action(async () => {
        await account.logout();
        setConfirmSignOut(false);
      })} />}
    {message && <p role="alert">{message}</p>}
  </section>;
  if (!account.client) return null;
  const client = account.client;
  const headings = {
    login: text("Đăng nhập", "Sign in"),
    signup: text("Đăng ký", "Sign up"),
    recover: text("Quên mật khẩu", "Forgot password"),
    password: text("Đặt mật khẩu mới", "Set new password"),
  };
  return <section className="auth-card" aria-labelledby="auth-heading">
    <header className="auth-card__header">
      {mode !== "password" && <BrandLogo size="lg" showWordmark />}
      <h1 id="auth-heading">{headings[mode]}</h1>
    </header>
    {message && <p className="auth-feedback" role={failed ? "alert" : "status"}>{message}</p>}
    <form className="auth-form" onSubmit={event => {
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
          setRedirecting(true);
        } else if (mode === "signup") {
          const result = await client.auth.signUp({ email, password, options: { emailRedirectTo: callback } });
          if (result.error) throw result.error;
          if (result.data.session) {
            setRedirecting(true);
          } else {
            setMessage(text("Nếu đăng ký hợp lệ, hãy kiểm tra email xác thực rồi đăng nhập.", "If eligible, check your verification email, then sign in."));
          }
        } else if (mode === "recover") {
          const result = await client.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/tai-khoan/khoi-phuc?lang=${locale}` });
          if (result.error) throw result.error;
          setMessage(text("Nếu email hợp lệ, hướng dẫn khôi phục sẽ được gửi.", "If eligible, recovery instructions will be emailed."));
        } else {
          const result = await client.auth.updateUser({ password });
          if (result.error) throw result.error;
          await account.logout();
          setMode("login");
          setShowPw(false);
          setMessage(text("Đã đổi mật khẩu. Đăng nhập lại để tiếp tục.", "Password changed. Sign in again to continue."));
        }
      });
    }}>
      {mode !== "password" && <div className="auth-field">
        <label htmlFor="auth-email">Email</label>
        <div className="auth-input-wrap"><SiteIcon name="mail" />
          <input id="auth-email" name="email" type="email" autoComplete="email" required />
        </div>
      </div>}
      {mode !== "recover" && <div className="auth-field">
        <label htmlFor="auth-password">{text("Mật khẩu", "Password")}</label>
        <div className="auth-input-wrap auth-input-wrap--password"><SiteIcon name="lock" />
          <input id="auth-password" name="password" type={showPw ? "text" : "password"}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "login" ? 1 : 8} required />
          <button className="auth-password-toggle" type="button" aria-controls="auth-password"
            aria-label={showPw ? text("Ẩn mật khẩu", "Hide password") : text("Hiện mật khẩu", "Show password")}
            onClick={() => setShowPw(!showPw)}><SiteIcon name={showPw ? "eyeOff" : "eye"} /></button>
        </div>
        {mode === "login" && <div className="auth-field__footer">
          <button className="auth-inline-link" type="button" disabled={busy}
            onClick={() => { setMode("recover"); setShowPw(false); setMessage(""); }}>
            {text("Quên mật khẩu", "Forgot password")}
          </button>
        </div>}
      </div>}
      <button className="auth-submit" disabled={busy} type="submit">{busy ? text("Đang xử lý…", "Working…") : mode === "login" ? text("Đăng nhập bằng email", "Sign in with email")
        : mode === "signup" ? text("Tạo tài khoản", "Create account") : mode === "recover" ? text("Gửi email khôi phục", "Send recovery email") : text("Đặt mật khẩu mới", "Set new password")}</button>
    </form>
    {(mode === "login" || mode === "signup") && <>
      <div className="auth-divider"><span>{text("hoặc", "or")}</span></div>
      <div className="auth-oauth-row">
        {oauthProviders.map(({ provider, name }) => {
          const label = text(`Tiếp tục với ${name}`, `Continue with ${name}`);
          return <button key={provider} type="button" className="auth-oauth-btn"
            aria-label={label} title={label} disabled={busy} onClick={() => void action(async () => {
              sessionStorage.setItem("gmf-return", returnTo);
              const redirectTo = `${location.origin}/tai-khoan/callback?lang=${locale}`;
              const options = provider === "google"
                ? { redirectTo, queryParams: { prompt: "select_account" } } : { redirectTo };
              const result = await client.auth.signInWithOAuth({ provider, options });
              if (result.error) throw result.error;
            })}>
            <OAuthIcon provider={provider} />{name}
          </button>;
        })}
      </div>
    </>}
    {mode === "login" && <p className="auth-switch">
      <span>{text("Chưa có tài khoản?", "Don't have an account?")}</span>{" "}
      <button className="auth-inline-link" type="button" disabled={busy}
        onClick={() => { setMode("signup"); setShowPw(false); setMessage(""); }}>
        {text("Đăng ký", "Sign up")}
      </button>
    </p>}
    {mode === "signup" && <p className="auth-switch">
      <span>{text("Đã có tài khoản?", "Already have an account?")}</span>{" "}
      <button className="auth-inline-link" type="button" disabled={busy}
        onClick={() => { setMode("login"); setShowPw(false); setMessage(""); }}>
        {text("Đăng nhập", "Sign in")}
      </button>
    </p>}
    {mode === "recover" && <p className="auth-switch">
      <button className="auth-inline-link" type="button" disabled={busy}
        onClick={() => { setMode("login"); setShowPw(false); setMessage(""); }}>
        {text("Quay lại đăng nhập", "Back to sign in")}
      </button>
    </p>}
    {(mode === "login" || mode === "signup") && <p className="auth-terms">
      {text("Bằng cách đăng nhập / đăng ký, bạn đồng ý với ", "By signing in or up, you agree to GrabMeFood's ")}
      <a href={catalogHref("/dieu-khoan", locale)}>{text("điều khoản sử dụng", "terms of use")}</a>
      {text(" của GrabMeFood.", ".")}
    </p>}
  </section>;
}

function SavedItemPreview({ item, locale }: { item: SavedItem; locale: Locale }) {
  const { storageOrigin } = useAccount();
  const media = item.available ? publicMedia(item.content.image_key, locale, storageOrigin) : undefined;
  return <span className="saved-item-preview" aria-hidden={media ? undefined : true}>
    {media ? <>
      <img src={media.src} alt={media.alt} loading="lazy" />
      <small className="sr-only">{media.credit}</small>
    </> : <SiteIcon name={item.available ? "utensils" : "bookmark"} />}
  </span>;
}

function savedItemName(item: SavedItem, locale: Locale) {
  return locale === "en" ? item.content.name_en || item.content.name_vi : item.content.name_vi || item.content.name_en;
}

const pickCoverItem = (rows: SavedItem[]) => rows.find(item => item.available) ?? rows[0];

function CollectionsPage({ locale }: { locale: Locale }) {
  const { request, storageOrigin } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [collections, setCollections] = useState<Collection[]>([]);
  const [chosen, setChosen] = useState<Collection | null>(null);
  const [items, setItems] = useState<SavedItem[]>([]);
  const [firstItems, setFirstItems] = useState<Record<string, SavedItem | undefined>>({});
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [removal, setRemoval] = useState<"selected" | "collection" | SavedItem | null>(null);
  const createName = useRef<HTMLInputElement>(null);
  const listsHeading = useRef<HTMLHeadingElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const focusAfterRemoval = useRef<HTMLHeadingElement | null>(null);
  const previewBatch = useRef<Set<string> | null>(null);
  const chosenId = chosen?.id;
  useEffect(() => {
    if (!chosenId) return;
    detailHeading.current?.focus({ preventScroll: true });
    detailHeading.current?.closest("section")?.scrollIntoView?.();
  }, [chosenId]);
  useEffect(() => {
    if (removal || !focusAfterRemoval.current) return;
    focusAfterRemoval.current.focus({ preventScroll: true });
    focusAfterRemoval.current = null;
  }, [removal]);
  async function perform(work: () => Promise<void>) {
    setBusy(true); setError("");
    try { await work(); } catch { setError(text("Không tải/lưu được. Thử lại hoặc đăng nhập lại.", "Unable to load/save. Retry or sign in again.")); }
    finally { setBusy(false); }
  }
  async function loadPreviews(list: Collection[], isLive: () => boolean) {
    // Opening a collection or removing items may update its cover before this batch returns.
    const updatedCovers = new Set<string>();
    previewBatch.current = updatedCovers;
    const previews = await Promise.allSettled(list.map(async c =>
      [c.id, await request<SavedItem[]>(`/api/collections/${c.id}/items`) ?? []] as const));
    if (!isLive() || previewBatch.current !== updatedCovers) return;
    const covers = Object.fromEntries(previews.flatMap(result => {
      if (result.status !== "fulfilled") return [];
      const [id, rows] = result.value;
      return updatedCovers.has(id) ? [] : [[id, pickCoverItem(rows)] as const];
    }));
    setFirstItems(old => ({ ...old, ...covers }));
  }
  const reload = async () => {
    const rows = await request<Collection[]>("/api/collections") ?? [];
    setCollections(rows);
    void loadPreviews(rows, () => previewBatch.current !== null);
  };
  const loadItems = async (id: string) => {
    const rows = await request<SavedItem[]>(`/api/collections/${id}/items`) ?? [];
    setItems(rows);
    previewBatch.current?.add(id);
    setFirstItems(old => ({ ...old, [id]: pickCoverItem(rows) }));
    setSelectedIds(old => old.filter(targetId => rows.some(item => item.targetId === targetId)));
  };
  async function removeItems(collectionId: string, targets: SavedItem[]) {
    const results = await Promise.allSettled(targets.map(async item => {
      await request(`/api/collections/${collectionId}/items/${item.kind}/${item.targetId}`, { method: "DELETE" });
    }));
    const removed = new Set(targets.filter((_, index) => results[index].status === "fulfilled").map(item => item.targetId));
    const remaining = items.filter(item => !removed.has(item.targetId));
    setItems(remaining);
    previewBatch.current?.add(collectionId);
    setFirstItems(old => ({ ...old, [collectionId]: pickCoverItem(remaining) }));
    setSelectedIds(old => old.filter(id => !removed.has(id)));
    if (removed.size !== targets.length) throw new Error("collection_removal_failed");
    focusAfterRemoval.current = detailHeading.current;
    setRemoval(null);
  }
  useEffect(() => { let live = true;
    request<Collection[]>("/api/collections").then(collections => {
      if (!live) return;
      const rows = collections ?? [];
      setCollections(rows);
      void loadPreviews(rows, () => live);
    })
      .catch(() => { if (live) setError(text("Không tải được. Thử lại.", "Unable to load. Retry.")); })
      .finally(() => { if (live) setBusy(false); });
    return () => { live = false; previewBatch.current = null; };
  }, [request]);
  const toggleItem = (targetId: string) => {
    if (busy) return;
    setSelectedIds(old => old.includes(targetId) ? old.filter(id => id !== targetId) : [...old, targetId]);
  };
  return <div className="collections-page" aria-busy={busy}>
    <header className="lists-header">
      <h1 ref={listsHeading} id="lists-heading" tabIndex={-1}>{text("Bộ sưu tập", "Collections")}</h1>
      <div className="lists-header__actions">
        <a className="lists-random-link" href={catalogHref("/random", locale)}>
          <SiteIcon name="dice" /> {text("Random từ mục đã lưu", "Random from saved items")}
        </a>
        <button type="button" className="lists-add" aria-label={text("Tạo bộ mới", "New collection")}
          onClick={() => createName.current?.focus()}><SiteIcon name="plus" /></button>
      </div>
    </header>
    <form className="account-form lists-create-bar" onSubmit={e => {
      e.preventDefault(); const form = e.currentTarget; const data = new FormData(form);
      void perform(async () => {
        await request("/api/collections", { method: "POST", body: JSON.stringify({ name: data.get("name"), kind: data.get("kind") }) });
        form.reset(); await reload();
      });
    }}>
      <label>{text("Tên bộ mới", "New collection name")}<input ref={createName} name="name" maxLength={80} required /></label>
      <label>{text("Loại", "Type")}<select name="kind"><option value="restaurant">{text("Quán", "Restaurants")}</option><option value="dish">{text("Món", "Dishes")}</option></select></label>
      <button type="submit" disabled={busy}>{text("Tạo bộ", "Create collection")}</button>
    </form>
    {!busy && !error && !collections.length && <p className="account-empty">{text("Chưa có bộ sưu tập. Tạo bộ đầu tiên để lưu quán hoặc món.", "No collections yet. Create your first collection to save restaurants or dishes.")}</p>}
    {collections.length > 0 && <ul className="lists-grid">{collections.map(c => {
      const firstItem = firstItems[c.id];
      const media = firstItem?.available ? publicMedia(firstItem.content.image_key, locale, storageOrigin) : undefined;
      return <li key={c.id}>
        <button type="button" className="list-card" aria-pressed={chosenId === c.id} aria-label={c.name}
          aria-describedby={`collection-kind-${c.id}`} disabled={busy} onClick={() => {
            setChosen(c); setItems([]); setSelectedIds([]); setRemoval(null);
            if (chosenId === c.id) detailHeading.current?.focus();
            void perform(() => loadItems(c.id));
          }}>
          <span className="list-card__preview" aria-hidden="true">
            {media ? <img src={media.src} alt="" loading="lazy" /> : <SiteIcon name="utensils" />}
            <span>{chosenId === c.id ? text("Đang mở", "Open") : text("Nhấn để mở bộ", "Open collection")}</span>
          </span>
          <span className="list-card__body">
            <span>{c.name}</span>
            <span className="kind-badge" id={`collection-kind-${c.id}`}>
              {c.kind === "restaurant" ? text("Quán", "Restaurants") : text("Món", "Dishes")}
            </span>
          </span>
        </button>
      </li>;
    })}</ul>}
      {chosen && <section className="collection-items" aria-labelledby="selected-list-heading">
        <a className="collection-items__back" href="#lists-heading"><SiteIcon name="left" />{text("Bộ sưu tập", "Collections")}</a>
        <div className="collection-items__heading">
          <h2 ref={detailHeading} id="selected-list-heading" tabIndex={-1}>{chosen.name}</h2>
          {!busy && !error && <span className="kind-badge">{items.length} {text("mục", items.length === 1 ? "item" : "items")}</span>}
        </div>
        <form className="account-form" key={chosen.id} onSubmit={e => {
          e.preventDefault();
          const name = String(new FormData(e.currentTarget).get("rename"));
          void perform(async () => {
            await request(`/api/collections/${chosen.id}`, { method: "PATCH", body: JSON.stringify({ name }) });
            setChosen({ ...chosen, name: name.trim() });
            await reload();
          });
        }}>
          <label>{text("Tên bộ", "Collection name")}<input name="rename" defaultValue={chosen.name} maxLength={80} required /></label>
          <button type="submit" disabled={busy}>{text("Đổi tên", "Rename")}</button>
        </form>
        {!busy && !error && !items.length && <p className="account-empty">{text("Bộ này chưa có mục nào.", "This collection is empty.")}</p>}
        {items.length > 0 && <div className="account-actions selection-toolbar">
          <button type="button" disabled={busy} onClick={() => {
            setRemoval(null);
            setSelectedIds(selectedIds.length === items.length ? [] : items.map(item => item.targetId));
          }}>{selectedIds.length === items.length ? text("Bỏ chọn tất cả", "Deselect all") : text("Chọn tất cả", "Select all")}</button>
          {selectedIds.length > 0 && <button type="button" className="button-danger" disabled={busy}
             aria-expanded={removal === "selected"} onClick={() => { setError(""); setRemoval("selected"); }}>
            {text(`Xóa tất cả (${selectedIds.length})`, `Delete selected (${selectedIds.length})`)}
          </button>}
        </div>}
         {removal === "selected" && selectedIds.length > 0 && <InlineConfirmation locale={locale}
          message={text(`Xóa ${selectedIds.length} mục đã chọn khỏi bộ sưu tập?`,
            `Remove ${selectedIds.length} selected ${selectedIds.length === 1 ? "item" : "items"} from this collection?`)}
          confirmLabel={text("Xác nhận xóa", "Confirm removal")} cancelLabel={text("Hủy", "Cancel")} busy={busy}
           feedback={error} onCancel={() => setRemoval(null)}
          onConfirm={() => void perform(() => removeItems(chosen.id, items.filter(item => selectedIds.includes(item.targetId))))} />}
         {items.length > 0 && <ul className="saved-items-grid">{items.map(item => <li key={item.targetId}
           onClick={() => toggleItem(item.targetId)}>
           <input type="checkbox" className="sr-only" disabled={busy} checked={selectedIds.includes(item.targetId)}
             aria-label={`${text("Chọn", "Select")} ${savedItemName(item, locale) || text("mục không còn khả dụng", "unavailable item")}`}
             onClick={event => event.stopPropagation()} onChange={() => toggleItem(item.targetId)} />
          <SavedItemPreview item={item} locale={locale} />
          <div className="saved-item__body">
             {item.available ? <a href={itemHref(item, locale)} onClick={event => event.stopPropagation()}>{savedItemName(item, locale)} <SiteIcon name="arrow" /></a>
              : <span className="kind-badge">{text("Không còn khả dụng", "No longer available")}</span>}
          </div>
          <div className="saved-item__actions">
             <button type="button" disabled={busy} aria-expanded={removal === item}
               onClick={event => { event.stopPropagation(); setError(""); setRemoval(item); }}>
              {text("Bỏ khỏi bộ", "Remove from collection")}
            </button>
          </div>
        </li>)}</ul>}
         {removal && typeof removal === "object" && <InlineConfirmation locale={locale}
           message={text("Xóa mục này khỏi bộ sưu tập?", "Remove this item from the collection?")}
           confirmLabel={text("Xác nhận xóa", "Confirm removal")} cancelLabel={text("Hủy", "Cancel")} busy={busy}
           feedback={error} onCancel={() => setRemoval(null)}
           onConfirm={() => void perform(() => removeItems(chosen.id, [removal]))} />}
         <button type="button" className="collection-items__delete" disabled={busy}
           onClick={() => { setError(""); setRemoval("collection"); }}>{text("Xóa bộ", "Delete collection")}</button>
         {removal === "collection" && <InlineConfirmation locale={locale}
           message={text("Chỉ xóa bộ và mục lưu trong bộ này, không xóa quán/món.", "Only this collection and its saved entries are removed, not the restaurants/dishes.")}
           confirmLabel={text("Xác nhận xóa", "Confirm deletion")} cancelLabel={text("Hủy", "Cancel")} busy={busy}
           feedback={error} onCancel={() => setRemoval(null)} onConfirm={() => void perform(async () => {
             await request(`/api/collections/${chosen.id}`, { method: "DELETE" });
             focusAfterRemoval.current = listsHeading.current;
             setChosen(null); setItems([]); setSelectedIds([]); setRemoval(null);
             setFirstItems(old => ({ ...old, [chosen.id]: undefined }));
             await reload();
           })} />}
      </section>}
    {busy && <p role="status">{text("Đang xử lý…", "Working…")}</p>}
    {error && !removal && <p role="alert">{error} <button disabled={busy} onClick={() => void perform(async () => {
      await reload();
      if (chosenId) await loadItems(chosenId);
    })}>{text("Thử lại", "Retry")}</button></p>}
  </div>;
}

function RandomPage({ locale }: { locale: Locale }) {
  const { request } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [kind, setKind] = useState<Kind>("restaurant");
  const [selectedMode, setSelectedMode] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [items, setItems] = useState<SavedItem[]>([]);
  const [result, setResult] = useState<{ state: string; item?: SavedItem } | null>(null);
  const resultCard = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (result?.item) resultCard.current?.scrollIntoView?.({ block: "nearest" });
  }, [result]);
  useEffect(() => { let live = true; setBusy(true); setError(false); setResult(null); setSelected([]); setItems([]);
    (async () => {
      const collections = await request<Collection[]>("/api/collections") ?? [];
      const rows = (await Promise.all(collections.filter(c => c.kind === kind)
        .map(c => request<SavedItem[]>(`/api/collections/${c.id}/items`)))).flatMap(r => r ?? []);
      if (live) setItems([...new Map(rows.filter(r => r.available).map(r => [r.targetId, r])).values()]);
    })().catch(() => { if (live) setError(true); }).finally(() => { if (live) setBusy(false); });
    return () => { live = false; };
  }, [kind, request]);
  return <div className="random-panel" aria-busy={busy}>
    <header className="random-hero">
      <span className="random-hero__badge"><SiteIcon name="dice" /></span>
      <h1>{text("Hôm nay ăn gì?", "What to eat today?")}</h1>
      <p>{text("Để chúng tôi gợi ý cho bạn nhé!", "Let us pick from your saved favorites!")}</p>
      <label className="random-type">{text("Loại", "Type")}
        <select disabled={busy} value={kind} onChange={e => setKind(e.target.value as Kind)}>
          <option value="restaurant">{text("Quán", "Restaurants")}</option>
          <option value="dish">{text("Món", "Dishes")}</option>
        </select>
      </label>
    </header>
    <fieldset className="random-mode" disabled={busy}>
      <legend>{text("Tập mục tham gia", "Candidate set")}</legend>
      <div className="random-mode-tabs">
        <label>
          <input className="sr-only" type="radio" name="random-mode" checked={!selectedMode}
            onChange={() => { setSelectedMode(false); setResult(null); }} />
          <SiteIcon name="bookmark" />{text("Toàn bộ đã lưu", "All saved items")}
        </label>
        <label>
          <input className="sr-only" type="radio" name="random-mode" checked={selectedMode}
            onChange={() => { setSelectedMode(true); setResult(null); }} />
          <SiteIcon name="list" />{text("Tự chọn mục đã lưu", "Choose saved items")}
        </label>
      </div>
    </fieldset>
    {selectedMode && <fieldset className="random-candidates" disabled={busy}>
      <legend>{text("Chọn các mục", "Select items")}</legend>
      {items.length > 0 && <div className="account-actions selection-toolbar random-candidates__toolbar">
        <span className="kind-badge" role="status">{selected.length}/{items.length}</span>
        <button type="button" onClick={() => { setSelected(items.map(item => item.targetId)); setResult(null); }}>
          {text("Chọn tất cả", "Select all")}
        </button>
        {selected.length > 0 && <button type="button" onClick={() => { setSelected([]); setResult(null); }}>
          {text("Xóa tất cả", "Clear all")}
        </button>}
      </div>}
      {items.length > 0 && <div className="random-candidates-grid">
        {items.map(item => <label key={item.targetId} className="random-item-card">
          <input type="checkbox" className="sr-only" aria-labelledby={`random-name-${item.targetId}`}
            checked={selected.includes(item.targetId)} onChange={e => setSelected(old => e.target.checked
              ? [...old, item.targetId] : old.filter(id => id !== item.targetId))} />
          <SavedItemPreview item={item} locale={locale} />
          <strong id={`random-name-${item.targetId}`}>{savedItemName(item, locale)}</strong>
          <span className="random-item-card__kind">{item.kind === "restaurant" ? text("Quán đã lưu", "Saved restaurant") : text("Món đã lưu", "Saved dish")}</span>
          <span className="random-item-card__check" aria-hidden="true"><SiteIcon name="check" /></span>
        </label>)}
      </div>}
      {!busy && !error && !items.length && <p className="account-empty">{text("Chưa có mục khả dụng để chọn.", "There are no available items to select.")}</p>}
    </fieldset>}
    <button type="button" className="random-submit-btn" disabled={busy} data-empty={selectedMode && selected.length === 0}
      onClick={() => {
        setBusy(true); setError(false); setResult(null);
        void request<{ state: string; item?: SavedItem }>("/api/random", { method: "POST",
          body: JSON.stringify({ kind, ...(selectedMode ? { selected } : {}) }) })
          .then(setResult).catch(() => setError(true)).finally(() => setBusy(false));
      }}><SiteIcon name="dice" />{text("Bắt đầu random", "Start random")}</button>
    {busy && <p role="status">{text("Đang xử lý…", "Working…")}</p>}
    {error && <p role="alert">{text("Không thực hiện được. Thử lại hoặc đăng nhập lại.", "Unable to continue. Retry or sign in again.")}</p>}
    {result?.state === "empty" && <p role="status" className="account-empty">{text("Không có mục đã lưu khả dụng. Hãy lưu/chọn mục rồi thử lại.", "No available saved items. Save or select items and try again.")}</p>}
    {result?.item && <section ref={resultCard} className="random-result-card" aria-label={text("Gợi ý dành cho bạn", "A suggestion for you")}>
       <SavedItemPreview item={result.item} locale={locale} />
      <p className="random-result-card__caption">{text("Gợi ý dành cho bạn", "A suggestion for you")}</p>
      <div role="status"><h2><a href={itemHref(result.item, locale)}>{savedItemName(result.item, locale)}</a></h2></div>
      <a className="random-result-card__link" href={itemHref(result.item, locale)}>
        {text("Mở trang chi tiết", "Open details")} <SiteIcon name="arrow" />
      </a>
      <p>{text("Có thể lặp ở lượt sau.", "May repeat on the next draw.")}</p>
    </section>}
  </div>;
}
