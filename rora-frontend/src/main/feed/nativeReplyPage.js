import { normalizeSheetComment, mergeComments } from './commentModel.js';

// Older production has no completeness metadata. Never synthesize a cursor
// or interpret an absent field as a complete group.
export const nativeReplyCursor = row => row?.repliesComplete === false
  && typeof row.repliesNextCursor === 'string' && row.repliesNextCursor.length
  ? row.repliesNextCursor : null;

export function nativeReplyPage(data, parentId, previousCursor) {
  const parent = String(parentId);
  const next = nativeReplyCursor(data);
  if (data?.ok !== true || String(data.parentId) !== parent || !Array.isArray(data.replies)
    || !(data.repliesComplete === true && data.repliesNextCursor === null || next && next !== previousCursor)) {
    throw new Error('Replies could not be refreshed. Try again.');
  }
  const replies = data.replies.map(normalizeSheetComment);
  if (replies.some(row => !row || !/^[1-9]\d*$/.test(row.id) || row.id === parent || String(row.parentId) !== parent)) {
    throw new Error('Replies could not be matched to this comment. Try again.');
  }
  return { replies, repliesComplete: data.repliesComplete, repliesNextCursor: next };
}

export function mergeNativeReplyPage(rows, parentId, page, newer = []) {
  const parent = String(parentId);
  const deleted = new Set(newer.filter(change => change.deleted).map(change => String(change.id)));
  if (!rows.some(row => row.id === parent && !row.parentId) || deleted.has(parent)) return rows;
  const foreign = new Set(rows.filter(row => String(row.parentId) !== parent).map(row => row.id));
  // A conflicting ID must never move an existing root or another root's reply.
  if (page.replies.some(row => foreign.has(row.id))) return rows;
  return mergeComments(rows, page.replies, newer.filter(change => !change.deleted).map(change => change.row))
    .filter(row => !deleted.has(row.id) && !deleted.has(String(row.parentId || '')))
    .map(row => row.id === parent ? { ...row, repliesComplete: page.repliesComplete, repliesNextCursor: page.repliesNextCursor } : row);
}
