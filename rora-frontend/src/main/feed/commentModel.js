import { getPacketFeedPresentation, getPacketVerseIdentity } from './joinedVerseBundles.js';

export function commentResource(packet) {
  const { verseId, verseKey, verseName } = getPacketVerseIdentity(packet);
  const { recipeKey } = getPacketFeedPresentation(packet);
  const workId = String(packet?.content?.contentId || '');
  const native = ['reader', 'showcase_wall'].includes(recipeKey);
  if (!workId || (native && !verseId)) return null;
  const endpoint = native
    ? `/verses/${verseId}/${recipeKey === 'reader' ? 'reader' : 'showcase'}/works/${encodeURIComponent(workId)}/discussion`
    : `/rora/main/feed/posts/${encodeURIComponent(workId)}/interaction`;
  return {
    key: `${verseId || verseKey}:${recipeKey || 'main'}:${workId}`, verseId, verseName, recipeKey, workId, native,
    endpoint, readEndpoint: native ? endpoint : `${endpoint}s`, limit: native ? 2000 : 5000,
    // Main's read has no count/completeness or continuation contract. A short
    // response after visibility filtering cannot prove the collection ended.
    readLimitNotice: native ? null : 'This view may not include every comment or reply. More comments are not available from this view yet.',
    // Native creates use the server/feed-batch1 paired body/header contract.
    reliable: true,
  };
}

export function normalizeSheetComment(row) {
  if (row?.id == null && row?.commentId == null) return null;
  return {
    ...row, id: String(row.id ?? row.commentId), text: String(row.text || ''),
    parentId: row.parentId ?? row.parentCommentId ?? row.parent_comment_id ?? null,
    createdAt: row.createdAt || row.created_at,
    editedAt: row.editedAt || row.edited_at,
  };
}

export function canReplyToComment(row) {
  const moderation = row?._moderation;
  return Boolean(row) && (!moderation?.moderationState || moderation.moderationState === 'visible')
    && !['removed_notice', 'under_review_notice', 'stripped'].includes(moderation?.viewerVisibility);
}

export function acknowledgedComment(data, resource, fields, recovered = false) {
  const row = normalizeSheetComment(data?.comment || data?.interaction);
  const parent = fields.parentId ?? fields.parentCommentId ?? null;
  if (!row || row.text !== fields.text || String(row.parentId || '') !== String(parent || '')
    || (recovered && String(row.postId) !== resource.workId)) {
    throw new Error('The comment outcome could not be matched. Your saved text has been kept.');
  }
  // Recovery uses Main's canonical projection; only a typed native read may
  // restore its Verse persona and current management permission.
  return resource.native && recovered ? {
    id: row.id, text: row.text, parentId: row.parentId, createdAt: row.createdAt,
    editedAt: row.editedAt, author: null, canManage: false,
  } : row;
}

export function flattenComments(data, native) {
  const source = native ? data?.threads : data?.interactions;
  return (Array.isArray(source) ? source : []).flatMap((root) => [root, ...(root.replies || [])])
    .map(normalizeSheetComment).filter(Boolean);
}

export function mergeComments(...groups) {
  const rows = new Map();
  for (const group of groups) for (const row of group) if (row?.id != null) rows.set(String(row.id), { ...rows.get(String(row.id)), ...row });
  return [...rows.values()];
}

export function commentAncestors(rows, parentId) {
  const byId = new Map(rows.map(row => [String(row.id), row]));
  const result = new Set();
  let id = parentId;
  while (id != null && id !== '' && !result.has(String(id))) {
    result.add(String(id));
    id = byId.get(String(id))?.parentId;
  }
  return result;
}

export function commentSubtree(rows, id) {
  const result = new Set([String(id)]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const row of rows) if (result.has(String(row.parentId)) && !result.has(String(row.id))) { result.add(String(row.id)); changed = true; }
  }
  return result;
}

export function commentThreads(rows, native = false) {
  const compare = (a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')) || String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
  const roots = rows.filter((row) => !row.parentId).sort((a, b) => native ? -compare(a, b) : compare(a, b));
  const children = new Map();
  for (const row of rows) if (row.parentId) {
    const parent = String(row.parentId);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(row);
  }
  const branch = (row, ancestors = new Set()) => {
    const seen = new Set([...ancestors, row.id]);
    const replies = (children.get(row.id) || []).filter(child => !seen.has(child.id)).sort(compare);
    return { ...row, replies: native ? replies : replies.map(child => branch(child, seen)) };
  };
  return roots.map(root => branch(root));
}

export function shouldSendComment(event, composing, endedAt = -Infinity) {
  return event.key === 'Enter' && !event.shiftKey && !composing && !event.isComposing
    && !event.nativeEvent?.isComposing && event.keyCode !== 229 && event.nativeEvent?.keyCode !== 229
    && event.timeStamp - endedAt > 40;
}
