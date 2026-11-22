import { useState } from 'react';
import MessageRow from '../threadActions/MessageRow.jsx';
import './discussion.css';

const keepTap = () => {};

// Refinement list 02 (owner, 22 Nov 2026): a Showcase (and Reader) comment's options sit in an ellipsis, as in Main
// DMs. The comment is a DM message row (components/threadActions/MessageRow.jsx), so it behaves as one:
//   · the ellipsis on each comment, or a hold on the comment (the DM's hold feedback, no OS selection or callout),
//     opens the threadActions menu: Edit and Delete on your own comment, Report on someone else's (and Copy text);
//   · Delete asks first, inside the menu (the DM's "Confirm delete");
//   · a swipe left starts a reply, the DM's swipe-reply.
// A tap on the comment does nothing (`onRowClick`), so it never selects; Reply stays where it was.
export default function CommentGestureRow({ as = 'li', className = '', comment, canReply = false, onReply, onBeginEdit,
  onDelete, onReport, editing = false, busy = false, children }) {
  const [confirm, setConfirm] = useState(false);
  const pending = Boolean(comment?.pending);
  const own = comment?.canManage === true && !pending;
  return <MessageRow as={as} className={`rora-discussion-row${className ? ` ${className}` : ''}`} replySwipe="left"
    onRowClick={keepTap} touchEnabled={!pending} showActions={!pending}
    rowAttrs={pending ? undefined : { 'data-comment-id': comment?.id }}
    canReply={Boolean(canReply && onReply) && !editing} onReply={() => onReply?.(comment)}
    canEdit={own && typeof onBeginEdit === 'function' && !editing && !comment?.saving}
    canDelete={own && typeof onDelete === 'function' && !comment?.localMutation && !editing}
    messageText={comment?.text || ''} busy={busy} confirmingDelete={confirm}
    deleteLabel="Delete comment" editLabel="Edit comment" reportLabel="Report comment" triggerLabel="Comment options" triggerIcon="vertical"
    reportSubject={!own && !pending && typeof onReport === 'function' ? comment : null} onReport={target => onReport?.(target)}
    onEdit={() => { setConfirm(false); onBeginEdit?.(comment); }}
    onRequestDelete={() => setConfirm(true)} onCancelDelete={() => setConfirm(false)}
    onConfirmDelete={() => { setConfirm(false); onDelete?.(comment.id); }}>
    {children}
  </MessageRow>;
}

/** The text a comment shows: while its edit saves, the new text (greyed by `is-saving`). */
export function commentShownText(comment) {
  return comment?.saving && typeof comment.localMutation?.text === 'string' ? comment.localMutation.text : comment?.text;
}
