import { SiteIcon } from "../SiteIcon";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { useAccount } from "./AccountProvider";

export function accountAvatar(meta: Record<string, unknown> | undefined) {
  return {
    displayName: typeof meta?.display_name === "string" ? meta.display_name.trim() : "",
    color: typeof meta?.avatar_color === "string" && meta.avatar_color.trim() ? meta.avatar_color : "#bd242a",
  };
}

export function avatarInitial(name: string, locale: Locale) {
  return Array.from(name.trim())[0]?.toLocaleUpperCase(locale) || "?";
}

export function AccountHeaderButton({ locale, current }: { locale: Locale; current: boolean }) {
  const account = useAccount();
  const en = locale === "en";
  const href = catalogHref("/tai-khoan", locale);
  const ariaCurrent = current ? "page" : undefined;
  if (account.status === "signed-in") {
    const { displayName, color } = accountAvatar(account.userMeta);
    return <a className="site-header__avatar" href={href} aria-current={ariaCurrent}
      aria-label={en ? "Your account" : "Tài khoản của bạn"} style={{ backgroundColor: color }}>
      <span aria-hidden="true">{avatarInitial(displayName || account.userEmail || "", locale)}</span>
    </a>;
  }
  return <a className="site-header__account" href={href} aria-current={ariaCurrent}>
    <SiteIcon name="user" /> <span>{en ? "Account" : "Tài khoản"}</span>
  </a>;
}
