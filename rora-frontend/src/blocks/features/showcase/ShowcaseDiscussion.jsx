import ProtectedAvatar from "../../../components/media/ProtectedAvatar.jsx";
import NativeWorkDiscussion from "../../../components/discussion/NativeWorkDiscussion.jsx";
import CommentGestureRow, { commentShownText } from "../../../components/discussion/CommentGestureRow.jsx";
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

import { useState } from "react";
import { CornerDownRight, Reply, Pencil, Flag, Trash2, X } from "lucide-react";

function initialOf(name) {
  return String(name || "?").trim().charAt(0).toUpperCase() || "?";
}

function Author({ author }) {
  const name = author?.displayName || "A gallery member";
  // A projected avatar is { src }; an author filled in from the viewer's own identity may carry the URL itself.
  const src = typeof author?.avatar === "string" ? author.avatar : typeof author?.avatar?.src === "string" ? author.avatar.src : "";
  return (
    <span className="who">
      <span className="av"><ProtectedAvatar src={src} alt="" fallback={initialOf(name)} /></span>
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

export function ShowcaseDiscussionComment({ comment, canReply, onReply, onBeginEdit, editing, onDelete, onReport, busy, isReply = false, timestamp, editedSuffix, iconButtons = false, gestures = false }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Refinement list 02 (owner, 22 Nov 2026): inside a Showcase Verse the comment is a DM-style row: its options sit
  // in its ellipsis (or a hold), a swipe left replies, and an edit being saved shows its new text greyed.
  if (gestures) return (
    <CommentGestureRow className={`sw-cmt${isReply ? " reply" : ""}`} comment={comment} canReply={!isReply && canReply}
      onReply={onReply} onBeginEdit={onBeginEdit} onDelete={onDelete} onReport={onReport} editing={editing} busy={busy}>
      <div className="hd">
        {isReply ? <CornerDownRight size={12} strokeWidth={1.8} aria-hidden="true" className="rr" /> : null}
        <Author author={comment.author} />
        {timestamp || when(comment.createdAt) ? <span className="ts">{timestamp ?? when(comment.createdAt)}{editedSuffix === undefined && comment.editedAt ? " · edited" : ""}</span> : null}
      </div>
      <p className={`bd${comment.saving ? " is-saving" : ""}`} data-role="comment-text">{commentShownText(comment)}{editedSuffix}</p>
      {/* Reply keeps its place while the comment is edited (hidden, not removed), so saving moves nothing. */}
      {!isReply && canReply ? <div className="ac">
        <button type="button" className="sw-alink" aria-label="Reply" disabled={editing} aria-hidden={editing || undefined}
          style={editing ? { visibility: "hidden" } : undefined} onClick={() => onReply(comment)}>{iconButtons ? <Reply size={20} aria-hidden="true" /> : 'Reply'}</button>
      </div> : null}
    </CommentGestureRow>
  );
  return (
    <li className={`sw-cmt${isReply ? " reply" : ""}`} data-role="showcase-comment">
      <div className="hd">
        {isReply ? <CornerDownRight size={12} strokeWidth={1.8} aria-hidden="true" className="rr" /> : null}
        <Author author={comment.author} />
        {timestamp || when(comment.createdAt) ? <span className="ts">{timestamp ?? when(comment.createdAt)}{editedSuffix === undefined && comment.editedAt ? " · edited" : ""}</span> : null}
      </div>
      <p className="bd">{comment.text}{editedSuffix}</p>
      <div className="ac">
        {!editing && !isReply && canReply ? <button type="button" className="sw-alink" aria-label="Reply" onClick={() => onReply(comment)}>{iconButtons ? <Reply size={20} aria-hidden="true" /> : 'Reply'}</button> : null}
        {!comment.canManage && !comment.pending && onReport ? <button type="button" className="sw-alink" aria-label="Report" onClick={() => onReport(comment)}>{iconButtons ? <Flag size={20} aria-hidden="true" /> : 'Report'}</button> : null}
        {comment.canManage && onBeginEdit && !editing ? <button type="button" className="sw-alink" aria-label="Edit" disabled={busy} onClick={() => { setConfirmDelete(false); onBeginEdit(comment); }}>{iconButtons ? <Pencil size={20} aria-hidden="true" /> : 'Edit'}</button> : null}
        {comment.canManage && onDelete && !editing ? (
          confirmDelete
            ? <><button type="button" className="sw-alink danger" disabled={busy} onClick={() => onDelete?.(comment.id)}>Confirm delete</button><button type="button" className="sw-alink" aria-label="Cancel" onClick={() => setConfirmDelete(false)}>{iconButtons ? <X size={20} aria-hidden="true" /> : 'Cancel'}</button></>
            : <button type="button" className="sw-alink danger" aria-label="Delete" disabled={Boolean(comment.localMutation)} onClick={() => { setConfirmDelete(true); }}>{iconButtons ? <Trash2 size={20} aria-hidden="true" /> : 'Delete'}</button>
        ) : null}
      </div>
    </li>
  );
}

// `sheet` (phones): the discussion board opens over the work as a half
// sheet, like Reader's, from the work's discussion circle.
export default function ShowcaseDiscussion({ coordinate, notice = "", sheet }) {
  return <NativeWorkDiscussion coordinate={coordinate} notice={notice} iconButtons sheet={sheet} renderComment={(comment, props) => (
    <ul className="sw-cmts"><ShowcaseDiscussionComment comment={comment} isReply={Boolean(comment.parentId)} canReply={Boolean(props.onReply)} {...props} iconButtons gestures /></ul>
  )} />;
}
