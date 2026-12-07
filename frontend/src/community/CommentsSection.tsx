import { useCallback, useEffect, useState } from "react";
import { useAccount } from "../account/AccountProvider";
import { catalogHref, type Locale } from "../catalog/catalogPage";
import type { Kind } from "../account/AccountPages";

interface Comment {
  id: string;
  author_id: string;
  target_kind: Kind;
  target_id: string;
  parent_id: string | null;
  body: string;
  created_at: string;
}

const MAX_BODY = 2000;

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
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [rows, setRows] = useState<Comment[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await account.request<Comment[]>(
        `/api/comments?kind=${kind}&targetId=${encodeURIComponent(targetId)}${moderation ? "&moderation=true" : ""}`) ?? []);
      setState("ready");
    } catch { setState("error"); }
  }, [account, kind, targetId, moderation]);

  useEffect(() => { void load(); }, [load]);

  const submit = async () => {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > MAX_BODY) {
      setMessage(text("Nội dung phải từ 1 đến 2000 ký tự.", "Comment must be 1 to 2000 characters."));
      return;
    }
    setBusy(true); setMessage("");
    try {
      if (replyTo) {
        await account.request(`/api/comments/${replyTo}/replies`,
          { method: "POST", body: JSON.stringify({ body: trimmed }) });
      } else {
        await account.request("/api/comments",
          { method: "POST", body: JSON.stringify({ kind, targetId, body: trimmed }) });
      }
      setBody(""); setReplyTo(null);
      await load();
    } catch {
      setMessage(text("Chưa gửi được bình luận. Thử lại.", "Comment was not posted. Retry."));
    } finally { setBusy(false); }
  };

  if (state === "loading") return <p role="status">{text("Đang tải bình luận…", "Loading comments…")}</p>;
  if (state === "error") return <section className="comments">
    <p role="alert">{text("Không tải được bình luận.", "Unable to load comments.")}</p>
    <button onClick={() => { setState("loading"); void load(); }}>{text("Thử lại", "Retry")}</button>
  </section>;

  const roots = rows.filter(row => row.parent_id === null)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const repliesOf = (id: string) => rows.filter(row => row.parent_id === id)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  return <section className="comments" aria-labelledby="comments-heading">
    <h2 id="comments-heading">{text("Bình luận", "Comments")}</h2>
    {!moderation && <form className="comment-form" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <label htmlFor="comment-body">{replyTo
        ? text("Trả lời bình luận", "Reply to comment")
        : text("Viết bình luận", "Write a comment")}</label>
      <textarea id="comment-body" maxLength={MAX_BODY} value={body} disabled={busy}
        onChange={event => setBody(event.target.value)} />
      <div className="account-actions">
        <button type="submit" disabled={busy}>{text("Gửi", "Post")}</button>
        {replyTo && <button type="button" disabled={busy}
          onClick={() => { setReplyTo(null); setBody(""); }}>
          {text("Hủy trả lời", "Cancel reply")}</button>}
      </div>
      {message && <p role="alert">{message}</p>}
    </form>}
    {!roots.length ? <p>{moderation ? text("Chưa có bình luận.", "No comments yet.")
      : text("Chưa có bình luận. Hãy là người đầu tiên.", "No comments yet. Be the first.")}</p>
      : <ul className="comment-list">{roots.map(root => <li key={root.id}>
        <CommentRow row={root} locale={locale} moderation={moderation} onReply={moderation ? undefined : () => {
          setReplyTo(root.id); setBody(""); setMessage("");
        }} onChanged={load} />
        {repliesOf(root.id).length > 0 && <ul className="comment-replies">
          {repliesOf(root.id).map(reply => <li key={reply.id}>
            <CommentRow row={reply} locale={locale} moderation={moderation} onChanged={load} />
          </li>)}
        </ul>}
      </li>)}</ul>}
  </section>;
}

function CommentRow({ row, locale, onReply, onChanged, moderation = false }: {
  row: Comment; locale: Locale; onReply?: () => void; onChanged: () => Promise<void>; moderation?: boolean;
}) {
  const account = useAccount();
  const text = (vi: string, en: string) => locale === "en" ? en : vi;
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [draft, setDraft] = useState(row.body);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const owned = account.userId === row.author_id;

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true); setMessage("");
    try { await work(); await onChanged(); setEditing(false); setConfirming(false); }
    catch { setMessage(text("Không thực hiện được. Thử lại.", "Action failed. Retry.")); }
    finally { setBusy(false); }
  };

  return <article className="comment" aria-label={text("Bình luận", "Comment")}>
    <p className="comment__body">{row.body}</p>
    <div className="account-actions">
      {onReply && <button type="button" disabled={busy} onClick={onReply}>
        {text("Trả lời", "Reply")}</button>}
      {owned && !editing && <button type="button" disabled={busy}
        onClick={() => { setDraft(row.body); setEditing(true); }}>
        {text("Sửa", "Edit")}</button>}
      {(owned || moderation) && !confirming && <button type="button" disabled={busy}
        onClick={() => setConfirming(true)}>{text("Xóa", "Delete")}</button>}
    </div>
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
    {confirming && <div role="group" aria-label={text("Xác nhận xóa", "Confirm delete")}>
      <p>{text("Xóa bình luận này và các trả lời?", "Delete this comment and its replies?")}</p>
      <div className="account-actions">
        <button type="button" disabled={busy}
          onClick={() => void run(() => account.request(`/api/comments/${row.id}`, { method: "DELETE" }))}>
          {text("Xóa", "Delete")}</button>
        <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
          {text("Hủy", "Cancel")}</button>
      </div>
    </div>}
    {message && <p role="alert">{message}</p>}
  </article>;
}
