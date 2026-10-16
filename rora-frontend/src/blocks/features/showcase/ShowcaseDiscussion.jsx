import ProtectedImage from "../../../components/media/ProtectedImage.jsx";
import CommentEditor from "../../../components/discussion/CommentEditor.jsx";
// SHOWCASE — Work discussion (gallery presentation over the shared authority).
//
// This is presentation ONLY. Every rule that matters is server-owned:
//
//   · the thread is bound to (verseId, workId) by the route itself — this
//     component cannot address another Verse or another Work;
//   · whether the viewer may read or write comes from the runtime's
//     `capabilities`/policy descriptor, never from a role label rendered here;
//   · author identity is the safe Verse-scoped subaccount projection the server
//     already batched — this module never looks a profile up;
//   · comment text is rendered as TEXT. No markup is interpreted, ever.
//
// It deliberately does NOT import any Reader styling: the functional model is
// shared, the visual language is Showcase's own.

import { useEffect, useRef, useState } from "react";
import { Loader2, MessageSquare, Send, CornerDownRight } from "lucide-react";

function initialOf(name) {
  return String(name || "?").trim().charAt(0).toUpperCase() || "?";
}

function Author({ author }) {
  const name = author?.displayName || "A gallery member";
  const src = typeof author?.avatar?.src === "string" ? author.avatar.src : "";
  return (
    <span className="who">
      <span className="av">{src ? <ProtectedImage src={src} alt="" /> : initialOf(name)}</span>
      <span className="nm">{name}</span>
    </span>
  );
}

function when(value) {
  if (!value) return "";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function ShowcaseDiscussionComment({ comment, canReply, onReply, onEdit, onBeginEdit, editing: composerEditing, onDelete, onRefresh, busy, isReply = false }) {
  const [inlineEditing, setEditing] = useState(comment.localMutation?.kind === 'edit');
  const editing = onBeginEdit ? composerEditing : inlineEditing;
  const [draft, setDraft] = useState(String(comment.localMutation?.text ?? comment?.text ?? ""));
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <li className={`sw-cmt${isReply ? " reply" : ""}`} data-role="showcase-comment">
      <div className="hd">
        {isReply ? <CornerDownRight size={12} strokeWidth={1.8} aria-hidden="true" className="rr" /> : null}
        <Author author={comment.author} />
        {when(comment.createdAt) ? <span className="ts">{when(comment.createdAt)}{comment.editedAt ? " · edited" : ""}</span> : null}
      </div>
      {editing && !onBeginEdit ? (
        <CommentEditor value={draft} onChange={setDraft} busy={busy} blocked={Boolean(comment.localMutation)} onRefresh={onRefresh} canonicalText={comment.text} canonicalEditedAt={comment.editedAt}
          onSave={value => onEdit?.(comment.id, value)} onCancel={() => { setEditing(false); setDraft(comment.text); }} />
      ) : <p className="bd">{comment.text}</p>}
      <div className="ac">
        {!editing && !isReply && canReply ? <button type="button" className="sw-alink" onClick={() => onReply(comment)}>Reply</button> : null}
        {comment.canManage && !editing ? <button type="button" className="sw-alink" disabled={busy} onClick={() => { setConfirmDelete(false); if (onBeginEdit) onBeginEdit(comment); else { setDraft(comment.localMutation?.text ?? comment.text); setEditing(true); } }}>Edit</button> : null}
        {comment.canManage && !editing ? (
          confirmDelete
            ? <><button type="button" className="sw-alink danger" disabled={busy} onClick={() => onDelete?.(comment.id)}>Confirm delete</button><button type="button" className="sw-alink" onClick={() => setConfirmDelete(false)}>Cancel</button></>
            : <button type="button" className="sw-alink danger" disabled={Boolean(comment.localMutation)} onClick={() => { setEditing(false); setConfirmDelete(true); }}>Delete</button>
        ) : null}
      </div>
    </li>
  );
}

/**
 * @param {object}   props
 * @param {object}   props.state    { threads, cursor, loading, error, text, replyTo, busy, total }
 * @param {boolean}  props.canComment server-issued top-level write capability
 * @param {boolean}  props.canReply server-issued reply capability
 * @param {string}   props.notice   server-issued reason the composer is absent
 */
export default function ShowcaseDiscussion({
  state,
  canComment = false,
  canReply = false,
  notice = "",
  onChange,
  onSubmit,
  onReply,
  onEdit,
  onDelete,
  onLoadMore,
}) {
  const threads = state?.threads || [];
  const composerRef = useRef(null);
  const replyToId = state?.replyTo?.id || null;

  // Choosing "Reply" is a promise that the composer is where you now are.
  useEffect(() => {
    if (replyToId && composerRef.current) composerRef.current.focus();
  }, [replyToId]);

  const empty = !state?.loading && !state?.error && threads.length === 0;
  const limit = 2000;
  const length = String(state?.text || "").length;

  return (
    <section className="sw-disc" data-role="showcase-discussion" aria-labelledby="sw-disc-h">
      <div className="sw-sec collection tight">
        <h2 className="sw-collh" id="sw-disc-h">Discussion</h2>
        <span className="ct">
          {state?.total ? `${state.total} comment${state.total === 1 ? "" : "s"}` : "About this work"}
        </span>
      </div>

      {canComment || (state?.replyTo && canReply) ? (
        <div className="sw-disc-compose">
          {state?.replyTo ? (
            <div className="rt" data-role="discussion-reply-target">
              Replying to <strong>{state.replyTo.author?.displayName || "a gallery member"}</strong>
              <button type="button" className="sw-alink" onClick={() => onReply && onReply(null)}>Cancel reply</button>
            </div>
          ) : null}
          <label className="sw-sr" htmlFor="sw-disc-text">
            {state?.replyTo ? "Write a reply" : "Add to the discussion"}
          </label>
          <textarea
            id="sw-disc-text"
            ref={composerRef}
            className="sw-cinput disc"
            maxLength={limit}
            value={state?.text || ""}
            placeholder={state?.replyTo ? "Write a reply…" : "Say something about this work…"}
            aria-describedby={state?.error ? "sw-disc-error" : undefined}
            onChange={(event) => onChange && onChange(event.target.value)}
          />
          <div className="cr">
            <span className="ct" aria-hidden="true">{length}/{limit}</span>
            <span className="sp" />
            <button
              type="button"
              className="sw-btn primary sm"
              disabled={state?.busy || !String(state?.text || "").trim()}
              onClick={onSubmit}
            >
              {state?.busy
                ? <Loader2 size={14} className="sw-spin" strokeWidth={2} aria-hidden="true" />
                : <Send size={14} strokeWidth={1.9} aria-hidden="true" />}
              {state?.busy ? "Posting…" : (state?.replyTo ? "Post reply" : "Post comment")}
            </button>
          </div>
        </div>
      ) : notice ? (
        <p className="sw-disc-notice">{notice}</p>
      ) : null}

      {/* A failed post keeps the draft above; the error is announced, not swallowed. */}
      {state?.error ? <p className="sw-cmsg" id="sw-disc-error" role="alert">{state.error}</p> : null}

      <div aria-live="polite" className="sw-sr">
        {state?.loading ? "Loading discussion" : `${threads.length} conversation${threads.length === 1 ? "" : "s"} shown`}
      </div>

      {state?.loading && !threads.length ? (
        <div className="sw-state">Loading discussion…</div>
      ) : empty ? (
        <div className="sw-disc-empty" data-role="discussion-empty">
          <span className="ei"><MessageSquare size={20} strokeWidth={1.6} aria-hidden="true" /></span>
          <p>{canComment ? "No one has written about this work yet. Start the conversation." : "No one has written about this work yet."}</p>
        </div>
      ) : (
        <ul className="sw-threads">
          {threads.map((thread) => (
            <li key={thread.id} className="sw-thread">
              <ul className="sw-cmts">
                <ShowcaseDiscussionComment comment={thread} canReply={canReply} onReply={onReply} onEdit={onEdit} onDelete={onDelete} busy={state?.busy} />
                {(thread.replies || []).map((reply) => (
                  <ShowcaseDiscussionComment key={reply.id} comment={reply} canReply={false} onReply={onReply} onEdit={onEdit} onDelete={onDelete} busy={state?.busy} isReply />
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {state?.cursor ? (
        <div className="sw-disc-more">
          <button type="button" className="sw-btn sm" disabled={state.loading} onClick={onLoadMore}>
            {state.loading ? "Loading…" : "Load earlier comments"}
          </button>
        </div>
      ) : null}
    </section>
  );
}
