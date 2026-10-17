import ProtectedAvatar from "../../../components/media/ProtectedAvatar.jsx";
import NativeWorkDiscussion from "../../../components/discussion/NativeWorkDiscussion.jsx";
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
import { CornerDownRight } from "lucide-react";

function initialOf(name) {
  return String(name || "?").trim().charAt(0).toUpperCase() || "?";
}

function Author({ author }) {
  const name = author?.displayName || "A gallery member";
  const src = typeof author?.avatar?.src === "string" ? author.avatar.src : "";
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

export function ShowcaseDiscussionComment({ comment, canReply, onReply, onBeginEdit, editing, onDelete, onReport, busy, isReply = false, timestamp, editedSuffix }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <li className={`sw-cmt${isReply ? " reply" : ""}`} data-role="showcase-comment">
      <div className="hd">
        {isReply ? <CornerDownRight size={12} strokeWidth={1.8} aria-hidden="true" className="rr" /> : null}
        <Author author={comment.author} />
        {timestamp || when(comment.createdAt) ? <span className="ts">{timestamp ?? when(comment.createdAt)}{editedSuffix === undefined && comment.editedAt ? " · edited" : ""}</span> : null}
      </div>
      <p className="bd">{comment.text}{editedSuffix}</p>
      <div className="ac">
        {!editing && !isReply && canReply ? <button type="button" className="sw-alink" onClick={() => onReply(comment)}>Reply</button> : null}
        {!comment.canManage && !comment.pending && onReport ? <button type="button" className="sw-alink" onClick={() => onReport(comment)}>Report</button> : null}
        {comment.canManage && onBeginEdit && !editing ? <button type="button" className="sw-alink" disabled={busy} onClick={() => { setConfirmDelete(false); onBeginEdit(comment); }}>Edit</button> : null}
        {comment.canManage && onBeginEdit && !editing ? (
          confirmDelete
            ? <><button type="button" className="sw-alink danger" disabled={busy} onClick={() => onDelete?.(comment.id)}>Confirm delete</button><button type="button" className="sw-alink" onClick={() => setConfirmDelete(false)}>Cancel</button></>
            : <button type="button" className="sw-alink danger" disabled={Boolean(comment.localMutation)} onClick={() => { setConfirmDelete(true); }}>Delete</button>
        ) : null}
      </div>
    </li>
  );
}

export default function ShowcaseDiscussion({ coordinate, notice = "" }) {
  return <NativeWorkDiscussion coordinate={coordinate} notice={notice} renderComment={(comment, props) => (
    <ul className="sw-cmts"><ShowcaseDiscussionComment comment={comment} isReply={Boolean(comment.parentId)} canReply={Boolean(props.onReply)} {...props} /></ul>
  )} />;
}
