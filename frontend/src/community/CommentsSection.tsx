import { useCallback, useEffect, useId, useRef, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import { accountAvatar, avatarInitial } from "../account/AccountHeaderButton";
import { InlineConfirmation } from "../account/InlineConfirmation";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import type { Kind } from "../account/AccountPages";
import { SiteIcon } from "../SiteIcon";

interface Comment {
  id: string;
  author_id: string;
  author_name?: string | null;
  target_kind: Kind;
  target_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
}

const MAX_BODY = 2000;
const avatarColors = ["#79513c", "#285e65", "#405a89", "#704477", "#426539", "#8b434b"];

function authorColor(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return avatarColors[hash % avatarColors.length];
}

function commentTime(value: string, locale: Locale) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
  if (!minutes) return locale === "en" ? "Just now" : "Vừa xong";
  const relative = new Intl.RelativeTimeFormat(locale);
  if (minutes < 60) return relative.format(-minutes, "minute");
  if (minutes < 1440) return relative.format(-Math.floor(minutes / 60), "hour");
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(date);
}

export function CommentsSection({ kind, targetId, locale, moderation = false }: {
  kind: Kind; targetId: string; locale: Locale; moderation?: boolean;
}) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  if (account.status === "loading") return <p role="status">{text("Đang tải bình luận…", "Loading comments…")}</p>;
  if (account.status !== "signed-in") return <section className="comments" aria-labelledby="comments-heading">
    <h2 id="comments-heading">{text("Bình luận", "Comments")}</h2>
    <p><a href={catalogHref("/tai-khoan", locale,
      typeof location === "undefined" ? "" : `returnTo=${encodeURIComponent(location.pathname + location.search)}`)}>
      {text("Đăng nhập để xem và bình luận", "Sign in to view and comment")}</a></p>
  </section>;
  return <CommentsThread key={`${account.userId}/${kind}/${targetId}/${moderation}`} kind={kind} targetId={targetId} locale={locale} moderation={moderation} />;
}

function CommentsThread({ kind, targetId, locale, moderation }: { kind: Kind; targetId: string; locale: Locale; moderation: boolean }) {
  const account = useAccount();
  const { request } = account;
  const canModerate = moderation || Boolean(account.isAdmin);
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [rows, setRows] = useState<Comment[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const replyTrigger = useRef<HTMLButtonElement>(null);
  const loadVersion = useRef(0);

  const load = useCallback(async () => {
    const version = ++loadVersion.current;
    try {
      const result = await request<Comment[]>(
        `/api/comments?kind=${kind}&targetId=${encodeURIComponent(targetId)}${moderation ? "&moderation=true" : ""}`);
      if (version !== loadVersion.current) return;
      setRows(result ?? []);
      setState("ready");
    } catch { if (version === loadVersion.current) setState("error"); }
  }, [request, kind, targetId, moderation]);

  useEffect(() => {
    void load();
    return () => { loadVersion.current++; };
  }, [load]);

  if (state === "loading") return <p role="status">{text("Đang tải bình luận…", "Loading comments…")}</p>;
  if (state === "error") return <section className="comments">
    <p role="alert">{text("Không tải được bình luận.", "Unable to load comments.")}</p>
    <button onClick={() => { setState("loading"); void load(); }}>{text("Thử lại", "Retry")}</button>
  </section>;

  const roots = rows.filter(row => row.parent_id === null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const repliesOf = (id: string) => rows.filter(row => row.parent_id === id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const closeReply = (id: string) => {
    if (replyTrigger.current?.dataset.replyTo === id) replyTrigger.current.focus();
    setReplyTo(current => current === id ? null : current);
  };
  const renderComment = (row: Comment, rootId: string) => <>
    <CommentRow row={row} locale={locale} canModerate={canModerate} onChanged={load}
      onReply={moderation ? undefined : trigger => {
        replyTrigger.current = trigger;
        setReplyTo(row.id);
      }} />
    {replyTo === row.id && <CommentComposer locale={locale} onCancel={() => closeReply(row.id)} submit={async body => {
      await request(`/api/comments/${rootId}/replies`, { method: "POST", body: JSON.stringify({ body }) });
      closeReply(row.id);
      await load();
    }} />}
  </>;

  return <section className="comments" aria-labelledby="comments-heading">
    <h2 id="comments-heading">{text("Bình luận", "Comments")}</h2>
    {!moderation && <CommentComposer locale={locale} submit={async body => {
      await request("/api/comments", { method: "POST", body: JSON.stringify({ kind, targetId, body }) });
      await load();
    }} />}
    {!roots.length ? <p>{moderation ? text("Chưa có bình luận.", "No comments yet.")
      : text("Chưa có bình luận. Hãy là người đầu tiên.", "No comments yet. Be the first.")}</p>
      : <ul className="comment-list">{roots.map(root => <li key={root.id}>
        {renderComment(root, root.id)}
        {repliesOf(root.id).length > 0 && <ul className="comment-replies">
          {repliesOf(root.id).map(reply => <li key={reply.id}>
            {renderComment(reply, root.id)}
          </li>)}
        </ul>}
      </li>)}</ul>}
  </section>;
}

function CommentComposer({ locale, onCancel, submit }: {
  locale: Locale; onCancel?: () => void; submit: (body: string) => Promise<void>;
}) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const replying = Boolean(onCancel);
  const { displayName, color } = accountAvatar(account.userMeta);
  useEffect(() => { if (replying) input.current?.focus(); }, [replying]);

  return <form className={replying ? "comment-form comment-form--reply" : "comment-form"} onSubmit={async event => {
    event.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > MAX_BODY) {
      setMessage(text("Nội dung phải từ 1 đến 2000 ký tự.", "Comment must be 1 to 2000 characters."));
      return;
    }
    setBusy(true); setMessage("");
    try { await submit(trimmed); setBody(""); }
    catch { setMessage(text("Chưa gửi được bình luận. Thử lại.", "Comment was not posted. Retry.")); }
    finally { setBusy(false); }
  }}>
    {replying && <span className="comment-avatar comment-avatar--small" aria-hidden="true" style={{ backgroundColor: color }}>
      {avatarInitial(displayName || text("Bạn", "You"), locale)}
    </span>}
    <div className="comment-form__fields">
      <label htmlFor={id} className={replying ? "sr-only" : undefined}>{replying
        ? text("Trả lời bình luận", "Reply to comment") : text("Viết bình luận", "Write a comment")}</label>
      <textarea ref={input} id={id} maxLength={MAX_BODY} value={body} disabled={busy} rows={replying ? 2 : undefined}
        placeholder={replying ? text("Viết trả lời…", "Write a reply…") : undefined}
        onChange={event => setBody(event.target.value)} />
      <div className="account-actions">
        <button type="submit" disabled={busy}>{text("Gửi", "Post")}</button>
        {onCancel && <button type="button" disabled={busy} onClick={onCancel}>{text("Hủy trả lời", "Cancel reply")}</button>}
      </div>
      {message && <p role="alert">{message}</p>}
    </div>
  </form>;
}

function CommentRow({ row, locale, onReply, onChanged, canModerate }: {
  row: Comment; locale: Locale; onReply?: (trigger: HTMLButtonElement) => void;
  onChanged: () => Promise<void>; canModerate: boolean;
}) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState(row.body);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const more = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const owned = account.userId === row.author_id;
  const canDelete = owned || canModerate;
  const avatar = accountAvatar(account.userMeta);
  const author = owned ? (avatar.displayName || text("Bạn", "You"))
    : row.author_name?.trim() || `${text("Thành viên", "Member")} ${row.author_id.slice(0, 4).toUpperCase()}`;
  const timestamp = commentTime(row.created_at, locale);
  const closeMenu = () => { more.current?.focus(); setMenuOpen(false); };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true); setMessage("");
    try { await work(); await onChanged(); setEditing(false); setConfirming(false); }
    catch { setMessage(text("Không thực hiện được. Thử lại.", "Action failed. Retry.")); }
    finally { setBusy(false); }
  };

  return <article className="comment" aria-label={text("Bình luận", "Comment")}>
    <span className={row.parent_id ? "comment-avatar comment-avatar--small" : "comment-avatar"}
      aria-hidden="true" style={{ backgroundColor: owned ? avatar.color : authorColor(row.author_id) }}>
      {avatarInitial(author, locale)}
    </span>
    <div className="comment__content">
      <div className="comment__line">
        <div className="comment-bubble" onPointerUp={event => {
          if (event.pointerType === "touch") more.current?.focus({ preventScroll: true });
        }}>
          <div className="comment-bubble__byline">
            <strong>{author}</strong>
            {timestamp && <time dateTime={row.created_at}>{timestamp}</time>}
          </div>
          <p className="comment__body">{row.body}</p>
        </div>
        {canDelete && <div className="comment__tools"
          onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}
          onKeyDown={event => {
            if (event.key === "Escape" && menuOpen) { event.stopPropagation(); closeMenu(); }
          }}>
          <button type="button" ref={more} className="comment__more-btn" aria-expanded={menuOpen}
            data-moderation={canModerate || undefined}
            aria-controls={menuOpen ? menuId : undefined} aria-label={text("Tùy chọn bình luận", "Comment options")}
            disabled={busy} onClick={() => setMenuOpen(open => !open)}><SiteIcon name="more" /></button>
          {menuOpen && <div className="comment-menu" id={menuId}>
            {owned && !editing && <button type="button" onClick={() => {
              closeMenu(); setDraft(row.body); setEditing(true); setMessage("");
            }}>{text("Sửa bình luận", "Edit")}</button>}
            <button type="button" onClick={() => {
              closeMenu(); setConfirming(true); setMessage("");
            }}>{text("Xóa bình luận", "Delete")}</button>
            {canModerate && !owned && <a href={catalogHref("/quan-tri", locale)}>
              {text("Quản trị tài khoản", "Account administration")}</a>}
          </div>}
        </div>}
      </div>
      {onReply && <button type="button" className="comment__reply-btn" data-reply-to={row.id}
        disabled={busy} onClick={event => onReply(event.currentTarget)}>{text("Trả lời", "Reply")}</button>}
      {editing && <form onSubmit={event => { event.preventDefault();
        void run(() => account.request(`/api/comments/${row.id}`,
          { method: "PATCH", body: JSON.stringify({ body: draft.trim() }) })); }}>
        <label htmlFor={`edit-${row.id}`}>{text("Sửa bình luận", "Edit comment")}</label>
        <textarea id={`edit-${row.id}`} maxLength={MAX_BODY} value={draft} disabled={busy}
          onChange={event => setDraft(event.target.value)} />
        <div className="account-actions">
          <button type="submit" disabled={busy || !draft.trim()}>{text("Lưu", "Save")}</button>
          <button type="button" disabled={busy} onClick={() => setEditing(false)}>
            {text("Hủy", "Cancel")}</button>
        </div>
      </form>}
      {message && !confirming && <p role="alert">{message}</p>}
    </div>
    {confirming && <InlineConfirmation locale={locale} busy={busy} feedback={message}
      message={row.parent_id ? text("Xóa trả lời này?", "Delete this reply?")
        : text("Xóa bình luận này và các trả lời?", "Delete this comment and its replies?")}
      confirmLabel={text("Xóa", "Delete")} cancelLabel={text("Hủy", "Cancel")}
      onCancel={() => { setConfirming(false); setMessage(""); }}
      onConfirm={() => void run(() => account.request(`/api/comments/${row.id}`, { method: "DELETE" }))} />}
  </article>;
}
