import { commentHeldEditTarget, commentHeldItems, heldTextReceipt } from './heldText.js';
import { isLocalPostId } from '../verses/postIdentity.js';

const id = value => value == null || value === '' ? null : String(value);
export function legacyCommentScope({ postId, verseType, verseId }) {
  const post = id(postId), verse = String(verseType || '').trim().toLowerCase();
  if (!post || isLocalPostId(post) || !verse) return null;
  return { surface: 'verse_comment', target: { type: 'verse_post', id: post },
    context: { verseType: verse, ...(id(verseId) ? { verseId: id(verseId) } : {}), postId: post } };
}

export function legacyCommentReceipt(response, scope, { text, commentId = null, parentId = null }) {
  const editing = commentId != null;
  const target = editing ? commentHeldEditTarget(scope, commentId) : scope && {
    ...scope, context: { ...scope.context, ...(parentId != null ? { parentCommentId: String(parentId) } : {}) },
  };
  const held = heldTextReceipt(response, target, { text, kind: editing ? 'edit' : 'create' });
  if (held) {
    // An ACK for another reply/instance cannot clear this draft, including when
    // the expected context omits a predefined Verse id or a top-level parent.
    for (const field of ['verseId', 'parentCommentId', 'commentId']) {
      if ((held.context?.[field] ?? null) !== (target.context[field] ?? null)) throw Error('Comment review target changed.');
    }
    return held;
  }
  // These unkeyed routes return { comment }, not a durable operation receipt.
  const comment = response?.data?.comment;
  if (![200, 201].includes(response?.status) || response?.data?.held === true || !comment?.id
    || (editing && String(comment.id) !== String(commentId))) throw Error('Comment delivery could not be confirmed.');
  return null;
}

export function legacyCommentItems(data, scope) {
  const items = commentHeldItems(data, scope);
  return items.filter(item => (item.context?.verseId ?? null) === (scope.context.verseId ?? null));
}

// 2.2.17 item 10: one composer writes new comments and edits. While an edit is
// open, sending saves that edit (PATCH) and never creates a second comment.
export function legacyComposerAction({ editing, text }) {
  if (editing?.id != null) return { kind: 'edit', commentId: String(editing.id), text: String(editing.text || '').trim() };
  return { kind: 'create', text: String(text || '').trim() };
}
