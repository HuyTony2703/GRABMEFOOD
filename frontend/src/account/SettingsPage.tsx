import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { termsParagraphs } from "../catalog/EditorialContent";
import { SiteIcon } from "../SiteIcon";
import { useAccount } from "./AccountProvider";
import { InlineConfirmation } from "./InlineConfirmation";
import {
  applyDensity, applyTheme, defaultAreaKey, densityKey, notifyDigestKey, notifyRealtimeKey,
  readPreference, themeKey, useNotificationPreference, writePreference,
} from "./displayPreferences";

interface Area { id: string; name_vi: string; name_en: string }
type Icon = ComponentProps<typeof SiteIcon>["name"];

function IconBadge({ name }: { name: Icon }) {
  return <span className="settings-icon-badge"><SiteIcon name={name} /></span>;
}

function SettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section className="settings-group" id={id} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{title}</h2>
    {children}
  </section>;
}

function SettingsRow({ icon, title, children }: { icon: Icon; title: string; children: ReactNode }) {
  return <div className="settings-row">
    <div className="settings-row__heading"><IconBadge name={icon} /><h3>{title}</h3></div>
    <div className="settings-row__controls">{children}</div>
  </div>;
}

function SettingsDisclosure({ icon, title, children }: { icon: Icon; title: string; children: ReactNode }) {
  return <details className="settings-disclosure">
    <summary><IconBadge name={icon} /><span>{title}</span><SiteIcon name="down" /></summary>
    <div className="settings-disclosure__content">{children}</div>
  </details>;
}

function NotificationSwitch({ label, preference, onSave }: {
  label: string;
  preference: typeof notifyRealtimeKey | typeof notifyDigestKey;
  onSave: (saved: boolean) => void;
}) {
  const enabled = useNotificationPreference(preference);
  return <button type="button" role="switch" aria-checked={enabled} className="settings-switch"
    onClick={() => onSave(writePreference(preference, enabled ? "off" : "on"))}>
    <span>{label}</span><span className="settings-switch__track" aria-hidden="true" />
  </button>;
}

export function SettingsPage({ locale }: { locale: Locale }) {
  const { client, status, userId, userMeta } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [areaDraft, setAreaDraft] = useState<string | null>(null);
  const [storedArea, setStoredArea] = useState<string | null>(null);
  const [density, setDensity] = useState("comfortable");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [displayError, setDisplayError] = useState(false);
  const [notificationError, setNotificationError] = useState(false);
  const [areas, setAreas] = useState<Area[] | null>(null);
  const [areaError, setAreaError] = useState(false);
  const [areaStatus, setAreaStatus] = useState<"idle" | "saving" | "saved" | "local" | "error">("idle");
  const profileArea = typeof userMeta?.default_area === "string" ? userMeta.default_area : "";
  const area = areaDraft ?? storedArea ?? profileArea;

  useEffect(() => {
    setStoredArea(readPreference(defaultAreaKey));
    setDensity(readPreference(densityKey) === "compact" ? "compact" : "comfortable");
    setTheme(readPreference(themeKey) === "dark" ? "dark" : "light");
  }, []);

  useEffect(() => {
    if (typeof client?.from !== "function") return;
    let active = true;
    const load = async () => {
      const { data, error } = await client.from("areas").select("id,name_vi,name_en")
        .order(locale === "en" ? "name_en" : "name_vi");
      if (error) throw error;
      if (active) { setAreas(data ?? []); setAreaError(false); }
    };
    void load().catch(() => { if (active) { setAreas(null); setAreaError(true); } });
    return () => { active = false; };
  }, [client, locale]);

  const signedIn = status === "signed-in";
  const accountHref = catalogHref("/tai-khoan", locale);
  const groups = [
    { id: "settings-account", title: text("Tài khoản", "Account") },
    { id: "settings-preferences", title: text("Cài đặt", "Preferences") },
    { id: "settings-support", title: text("Hỗ trợ", "Support") },
    { id: "settings-session", title: text("Phiên đăng nhập", "Session") },
  ] as const;
  return <div className="settings-layout">
    <nav className="settings-nav" aria-label={text("Các mục cài đặt", "Settings sections")}>
      {(signedIn ? groups : groups.slice(0, 3)).map(({ id, title }) =>
        <a key={id} href={`#${id}`}>{title}<SiteIcon name="right" /></a>)}
    </nav>
    <div className="settings-groups">
      <SettingsGroup {...groups[0]}>
        <SettingsRow icon="user" title={text("Tài khoản và bảo mật", "Account and security")}>
          {signedIn ? <>
            <a className="settings-link" href={accountHref}>{text("Hồ sơ & Avatar", "Profile & avatar")}</a>
            <AccountSecurity key={userId} locale={locale} />
          </> : status === "loading" ? <p role="status">{text("Đang tải tài khoản…", "Loading your account…")}</p>
            : <a className="settings-link" href={catalogHref("/tai-khoan", locale,
              new URLSearchParams({ returnTo: catalogHref("/cai-dat", locale) }).toString())}>
              {text("Đăng nhập", "Sign in")}</a>}
        </SettingsRow>
        <SettingsRow icon="pin" title={text("Địa chỉ & Khu vực mặc định", "Address & default area")}>
          <form className="settings-inline-form" onSubmit={async event => {
            event.preventDefault();
            setAreaStatus("saving");
            const savedHere = writePreference(defaultAreaKey, area);
            if (savedHere) setStoredArea(area);
            try {
              if (status === "signed-in") {
                if (!client) throw new Error("auth_unavailable");
                const { error } = await client.auth.updateUser({ data: { default_area: area } });
                if (error) throw error;
              } else if (!savedHere) {
                throw new Error("storage_unavailable");
              }
              setAreaStatus("saved");
            } catch {
              setAreaStatus(savedHere ? "local" : "error");
            }
          }}>
            <label>{text("Khu vực mặc định", "Default area")}
              <select value={area} disabled={areaStatus === "saving"}
                onChange={event => { setAreaDraft(event.target.value); setAreaStatus("idle"); }}>
                <option value="">{text("Tất cả khu vực", "All areas")}</option>
                {area && !areas?.some(option => option.id === area) &&
                  <option value={area}>{text("Khu vực đã lưu", "Saved area")}</option>}
                {areas?.map(option => <option key={option.id} value={option.id}>
                  {locale === "en" ? option.name_en : option.name_vi}
                </option>)}
              </select>
            </label>
            <button type="submit" disabled={areaStatus === "saving"}>{text("Lưu khu vực", "Save area")}</button>
            {(areaError || status === "error") && <p>{text("Chưa tải được danh sách khu vực.", "Area options are unavailable.")}</p>}
            {areaStatus === "saved" && <p role="status">{text("Đã lưu khu vực mặc định.", "Default area saved.")}</p>}
            {areaStatus === "local" && <p role="alert">{text("Đã lưu trên trình duyệt này. Chưa đồng bộ được với tài khoản.",
              "Saved in this browser. Account sync did not complete.")}</p>}
            {areaStatus === "error" && <p role="alert">{text("Không lưu được khu vực. Thử lại.", "Could not save the area. Try again.")}</p>}
          </form>
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup {...groups[1]}>
        <SettingsRow icon="bell" title={text("Cài đặt thông báo", "Notification settings")}>
          <NotificationSwitch label={text("Thông báo tức thời (Realtime)", "Realtime notifications")}
            preference={notifyRealtimeKey} onSave={saved => setNotificationError(!saved)} />
          <NotificationSwitch label={text("Cảnh báo mục đã lưu thay đổi", "Saved item change alerts")}
            preference={notifyDigestKey} onSave={saved => setNotificationError(!saved)} />
          {notificationError && <p role="alert">{text("Không lưu được tùy chọn thông báo.", "Could not save notification preferences.")}</p>}
          <a className="settings-link" href={catalogHref("/thong-bao", locale)}>{text("Xem thông báo", "View notifications")}</a>
        </SettingsRow>
        <SettingsRow icon="globe" title={text("Ngôn ngữ", "Language")}>
          <div className="settings-segments" role="group" aria-label={text("Ngôn ngữ", "Language")}>
            <a href="/cai-dat" lang="vi" aria-current={locale === "vi" ? "page" : undefined}>Tiếng Việt</a>
            <a href={catalogHref("/cai-dat", "en")} lang="en" aria-current={locale === "en" ? "page" : undefined}>English</a>
          </div>
        </SettingsRow>
        <SettingsRow icon="palette" title={text("Giao diện", "Appearance")}>
          <fieldset className="settings-choice">
            <legend>{text("Chế độ Sáng / Tối", "Color theme")}</legend>
            <div className="settings-segments">
              {(["light", "dark"] as const).map(value => <button type="button" key={value}
                aria-pressed={theme === value} onClick={() => {
                  setTheme(value);
                  applyTheme(value);
                  setDisplayError(!writePreference(themeKey, value));
                }}>{value === "light" ? text("Sáng", "Light") : text("Tối", "Dark")}</button>)}
            </div>
          </fieldset>
          <fieldset className="settings-choice">
            <legend>{text("Mật độ hiển thị", "Display density")}</legend>
            <div className="settings-segments">
              {(["comfortable", "compact"] as const).map(value => <button type="button" key={value}
                aria-pressed={density === value} onClick={() => {
                  setDensity(value);
                  applyDensity(value);
                  setDisplayError(!writePreference(densityKey, value));
                }}>{value === "comfortable" ? text("Thoải mái", "Comfortable") : text("Gọn", "Compact")}</button>)}
            </div>
          </fieldset>
          {displayError && <p role="alert">{text("Tùy chọn hiển thị chỉ áp dụng tới khi tải lại trang.",
            "Display preferences apply until the page is reloaded.")}</p>}
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup {...groups[2]}>
        <SettingsDisclosure icon="help" title={text("Trung tâm hỗ trợ", "Help center")}>
          <p>{text("Liên hệ", "Contact")} <a href="mailto:contact@grabmefood.local">contact@grabmefood.local</a></p>
          <dl>
            <dt>{text("Tại sao tôi không thấy mục đã lưu?", "Why is a saved item missing?")}</dt>
            <dd>{text("Hãy đăng nhập đúng tài khoản. Mục đã bị ẩn hoặc gỡ có thể không còn mở được.",
              "Sign in to the account you used to save it. Hidden or removed items may no longer open.")}</dd>
          </dl>
        </SettingsDisclosure>
        <SettingsDisclosure icon="document" title={text("Điều khoản của GrabMeFood", "GrabMeFood terms")}>
          {termsParagraphs[locale].map(paragraph => <p key={paragraph}>{paragraph}</p>)}
        </SettingsDisclosure>
        <SettingsDisclosure icon="book" title={text("Hướng dẫn sử dụng", "Quick start")}>
          <ol>
            <li><a href={`${catalogHref("/", locale)}#explore`}>{text("Khám phá", "Explore")}</a>{text(" quán và món quanh bạn.", " restaurants and dishes nearby.")}</li>
            <li>{text("Lưu quán hoặc món vào ", "Save a restaurant or dish to ")}<a href={catalogHref("/bo-suu-tap", locale)}>{text("Bộ sưu tập", "Collections")}</a>.</li>
            <li>{text("Mở ", "Open ")}<a href={catalogHref("/random", locale)}>Random</a>{text(" để chọn một mục đã lưu.", " to pick a saved item.")}</li>
          </ol>
        </SettingsDisclosure>
      </SettingsGroup>
      {signedIn && <SettingsGroup {...groups[3]}><SessionSettings key={userId} locale={locale} /></SettingsGroup>}
    </div>
  </div>;
}

function AccountSecurity({ locale }: { locale: Locale }) {
  const account = useAccount();
  const { client } = account;
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"idle" | "updated" | "incorrect" | "password-error">("idle");
  const trigger = useRef<HTMLButtonElement>(null);
  const current = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (editing) current.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus();
    }
  }, [editing]);

  return <>
    <button type="button" ref={trigger} className="settings-session-button" hidden={editing}
      onClick={() => {
        restoreFocus.current = true;
        setStatus("idle");
        setEditing(true);
      }}>{text("Đổi mật khẩu", "Change password")}</button>
    {editing && <form className="settings-password-form" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      const currentPw = String(fields.get("current-password") ?? "");
      const newPw = String(fields.get("new-password") ?? "");
      if (busy || !currentPw || newPw.length < 8) return;
      setBusy(true);
      setStatus("idle");
      try {
        if (!client) throw new Error("auth_unavailable");
        if (account.userEmail && typeof client.auth.signInWithPassword === "function") {
          const check = await client.auth.signInWithPassword({ email: account.userEmail, password: currentPw });
          if (check.error) { setStatus("incorrect"); return; }
        }
        const { error } = await client.auth.updateUser({ password: newPw });
        if (error) throw error;
        form.reset();
        setStatus("updated");
        setEditing(false);
      } catch {
        setStatus("password-error");
      } finally {
        setBusy(false);
      }
    }}>
      <label htmlFor="settings-current-pw">{text("Mật khẩu hiện tại", "Current password")}</label>
      <input id="settings-current-pw" ref={current} name="current-password" type="password"
        autoComplete="current-password" required disabled={busy} />
      <label htmlFor="settings-new-pw">{text("Mật khẩu mới", "New password")}</label>
      <input id="settings-new-pw" name="new-password" type="password" autoComplete="new-password" minLength={8}
        required disabled={busy} />
      <div className="account-actions">
        <button type="submit" disabled={busy}>{text("Lưu mật khẩu mới", "Save new password")}</button>
        <button type="button" disabled={busy} onClick={() => {
          setStatus("idle");
          setEditing(false);
        }}>{text("Hủy", "Cancel")}</button>
      </div>
    </form>}
    {status === "updated" && <p role="status">{text("Đã đổi mật khẩu.", "Password changed.")}</p>}
    {status === "incorrect" && <p role="alert">{text("Mật khẩu hiện tại không đúng.", "Current password is incorrect.")}</p>}
    {status === "password-error" && <p role="alert">{text("Không đổi được mật khẩu. Thử lại hoặc đăng nhập lại.",
      "Could not change your password. Retry or sign in again.")}</p>}
  </>;
}

function SessionSettings({ locale }: { locale: Locale }) {
  const { logout } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<"switch" | "logout" | null>(null);
  const [confirmAction, setConfirmAction] = useState<"switch" | "logout" | null>(null);
  const actions = [
    { icon: "switch", title: text("Chuyển đổi tài khoản", "Switch accounts"), label: text("Đăng nhập tài khoản khác", "Sign in to another account") },
    { icon: "logout", title: text("Đăng xuất", "Sign out"), label: text("Đăng xuất", "Sign out") },
  ] as const;

  return actions.map(({ icon, title, label }) => <SettingsRow key={icon} icon={icon} title={title}>
    <button type="button" className="settings-session-button" disabled={busy} aria-expanded={confirmAction === icon}
      onClick={() => { setFailed(null); setConfirmAction(icon); }}>{label}</button>
    {confirmAction === icon && <InlineConfirmation locale={locale}
      message={text("Bạn có chắc muốn đăng xuất?", "Are you sure you want to sign out?")}
      confirmLabel={text("Xác nhận đăng xuất", "Confirm sign out")} cancelLabel={text("Hủy", "Cancel")}
      busy={busy} onCancel={() => setConfirmAction(null)} onConfirm={async () => {
        setBusy(true);
        setFailed(null);
        try {
          await logout();
          setConfirmAction(null);
          if (icon === "switch") location.assign(catalogHref("/tai-khoan", locale));
        } catch {
          setFailed(icon);
        } finally {
          setBusy(false);
        }
      }} />}
    {failed === icon && <p role="alert">{text("Không hoàn tất đăng xuất. Thử lại.", "Could not complete sign-out. Try again.")}</p>}
  </SettingsRow>);
}
