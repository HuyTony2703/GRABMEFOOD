import { useEffect, useRef, useState } from "react";
import { SiteIcon } from "../SiteIcon";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import { useAccount } from "./AccountProvider";

const swatches = [
  { color: "#bd242a", vi: "Đỏ", en: "Crimson" },
  { color: "#1d1d1b", vi: "Than", en: "Charcoal" },
  { color: "#8c5a2b", vi: "Nâu", en: "Brown" },
  { color: "#2d5a43", vi: "Xanh lá", en: "Green" },
  { color: "#3b4d6b", vi: "Xanh lam", en: "Blue" },
];

export function AccountProfile({ locale }: { locale: Locale }) {
  const { client, userEmail, userMeta } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [name, setName] = useState(typeof userMeta?.display_name === "string" ? userMeta.display_name : "");
  const [color, setColor] = useState(swatches.find(swatch => swatch.color === userMeta?.avatar_color)?.color ?? swatches[0].color);
  const [bio, setBio] = useState(typeof userMeta?.bio === "string" ? userMeta.bio : "");
  const [favoriteFood, setFavoriteFood] = useState(typeof userMeta?.favorite_food === "string" ? userMeta.favorite_food : "");
  const favoriteArea = typeof userMeta?.favorite_area === "string" ? userMeta.favorite_area : "";
  const [view, setView] = useState<"profile" | "comments">("profile");
  const currentSwatch = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const initials = (name.trim() || userEmail?.split("@")[0] || "").split(/\s+/u).slice(0, 2)
    .map(word => Array.from(word)[0]).join("").toLocaleUpperCase(locale);
  return <>
    <h1 className="profile-title">{text("Tài khoản của tôi", "My account")}</h1>
    <nav className="account-subtabs" aria-label={text("Tài khoản của tôi", "My account")}>
      <button type="button" aria-pressed={view === "profile"} onClick={() => setView("profile")}>
        {text("Hồ sơ của tôi", "My profile")}
      </button>
      <button type="button" aria-pressed={view === "comments"} onClick={() => setView("comments")}>
        {text("Bình luận của tôi", "My comments")}
      </button>
      <a href={catalogHref("/cai-dat", locale)}>{text("Cài đặt", "Settings")}</a>
    </nav>
    <section className="section-card profile-card" aria-label={text("Hồ sơ cá nhân", "Your profile")} hidden={view !== "profile"}>
      <div className="profile-avatar-hero">
        <div className="profile-avatar-hero__portrait">
          <span className="profile-avatar" aria-hidden="true" style={{ backgroundColor: color }}>
            {initials || <SiteIcon name="user" />}
          </span>
          <button type="button" className="profile-avatar__edit" disabled={status === "saving"}
            aria-label={text("Đổi màu đại diện", "Change avatar color")} onClick={() => currentSwatch.current?.focus()}>
            <SiteIcon name="edit" />
          </button>
        </div>
        <div>
          <p className="profile-avatar-hero__name">{name.trim() || text("Tài khoản GrabMeFood", "GrabMeFood account")}</p>
          <p>{text("Thành viên GrabMeFood", "GrabMeFood member")}</p>
          {userEmail && <small>{userEmail}</small>}
        </div>
      </div>
      <form className="account-form profile-card__form" onSubmit={async event => {
        event.preventDefault();
        setStatus("saving");
        try {
          const displayName = name.trim();
          if (!client || !displayName) throw new Error("profile_unavailable");
          const { error } = await client.auth.updateUser({ data: {
            display_name: displayName, avatar_color: color, bio: bio.trim(), favorite_food: favoriteFood.trim(), favorite_area: favoriteArea,
          } });
          if (error) throw error;
          setName(displayName);
          setBio(bio.trim());
          setFavoriteFood(favoriteFood.trim());
          setStatus("saved");
        } catch {
          setStatus("error");
        }
      }}>
        <div className="profile-prompt">
          <label>{text("Tên hiển thị", "Display name")}
            <input autoComplete="nickname" value={name} maxLength={80} required aria-describedby="profile-name-count"
              disabled={status === "saving"} onChange={event => { setName(event.target.value); setStatus("idle"); }} />
          </label>
          <small id="profile-name-count">{name.length}/80</small>
        </div>
        <div className="profile-prompt">
          <label>{text("Giới thiệu ngắn về bạn", "A short introduction")}
            <textarea value={bio} maxLength={200} rows={3} aria-describedby="profile-bio-count" disabled={status === "saving"}
              onChange={event => { setBio(event.target.value); setStatus("idle"); }} />
          </label>
          <small id="profile-bio-count">{bio.length}/200</small>
        </div>
        <div className="profile-prompt">
          <label>{text("Món ăn yêu thích quanh TP.HCM", "Favorite food around Ho Chi Minh City")}
            <input value={favoriteFood} maxLength={200} aria-describedby="profile-food-count" disabled={status === "saving"}
              onChange={event => { setFavoriteFood(event.target.value); setStatus("idle"); }} />
          </label>
          <small id="profile-food-count">{favoriteFood.length}/200</small>
        </div>
        <fieldset className="avatar-swatches" disabled={status === "saving"}>
          <legend>{text("Màu đại diện (Avatar)", "Avatar color")}</legend>
          <div>
            {swatches.map(swatch => <label key={swatch.color} title={swatch[locale]}>
              <input ref={swatch.color === color ? currentSwatch : undefined} type="radio" name="avatar-color"
                aria-label={swatch[locale]} checked={swatch.color === color}
                onChange={() => { setColor(swatch.color); setStatus("idle"); }} />
              <span aria-hidden="true" style={{ backgroundColor: swatch.color }} />
            </label>)}
          </div>
        </fieldset>
        <button type="submit" disabled={status === "saving" || !name.trim()}>
          {status === "saving" ? text("Đang lưu…", "Saving…") : text("Lưu hồ sơ", "Save profile")}
        </button>
        {status === "saved" && <p role="status">{text("Đã lưu hồ sơ.", "Profile saved.")}</p>}
        {status === "error" && <p role="alert">{text("Không lưu được hồ sơ. Thử lại hoặc đăng nhập lại.",
          "Could not save your profile. Retry or sign in again.")}</p>}
      </form>
    </section>
    {view === "comments" && <MyComments locale={locale} />}
  </>;
}

interface Comment {
  id: string;
  target_kind: "restaurant" | "dish";
  target_id: string;
  body: string;
  created_at: string;
}

function MyComments({ locale }: { locale: Locale }) {
  const { client, userId } = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const canLoad = !!userId && typeof client?.from === "function";
  const [result, setResult] = useState<{ rows: Comment[]; dishParents?: Map<string, string>; error?: boolean } | null>(null);
  useEffect(() => {
    if (!userId || typeof client?.from !== "function") return;
    let active = true;
    const load = async () => {
      const { data, error } = await client.from("comments").select("id,target_kind,target_id,body,created_at")
        .eq("author_id", userId).order("created_at", { ascending: false }).limit(10);
      if (error) throw error;
      const rows = (data ?? []) as Comment[];
      const dishIds = [...new Set(rows.filter(row => row.target_kind === "dish").map(row => row.target_id))];
      const dishParents = new Map<string, string>();
      if (dishIds.length) {
        try {
          const { data: dishes } = await client.from("dishes").select("id,restaurant_id").in("id", dishIds);
          for (const dish of dishes ?? []) dishParents.set(dish.id, dish.restaurant_id);
        } catch {
          // The comment remains visible if its target cannot be resolved.
        }
      }
      if (active) setResult({ rows, dishParents });
    };
    void load().catch(() => { if (active) setResult({ rows: [], error: true }); });
    return () => { active = false; };
  }, [client, userId]);
  const date = new Intl.DateTimeFormat(locale === "en" ? "en" : "vi", { dateStyle: "medium" });
  return <section className="section-card profile-comments">
    <h2>{text("Bình luận của tôi", "My comments")}</h2>
    {canLoad && !result ? <p role="status">{text("Đang tải bình luận…", "Loading comments…")}</p>
      : result?.error ? <p role="alert">{text("Không tải được bình luận. Tải lại trang để thử lại.",
        "Could not load your comments. Reload the page to retry.")}</p>
      : !result?.rows.length ? <p>{text("Bạn chưa viết bình luận nào.", "You haven’t written any comments yet.")}</p>
      : <ul>
        {result.rows.map(comment => {
          const parent = result.dishParents?.get(comment.target_id);
          const path = comment.target_kind === "restaurant" ? `/quan/${comment.target_id}`
            : parent ? `/quan/${parent}/mon/${comment.target_id}` : "";
          const snippet = Array.from(comment.body);
          const timestamp = new Date(comment.created_at);
          return <li key={comment.id}>
            <p>{snippet.length > 160 ? snippet.slice(0, 160).join("") + "…" : comment.body}</p>
            <div>
              <time dateTime={comment.created_at}>{Number.isNaN(timestamp.getTime()) ? "" : date.format(timestamp)}</time>
              {path && <a href={catalogHref(path, locale)}>{comment.target_kind === "restaurant"
                ? text("Xem quán", "View restaurant") : text("Xem món", "View dish")}</a>}
            </div>
          </li>;
        })}
      </ul>}
  </section>;
}
