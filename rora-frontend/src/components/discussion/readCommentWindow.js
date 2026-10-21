import { flattenComments, mergeComments } from '../../main/feed/commentModel.js';
import { nativeReplyCursor, nativeReplyPage, mergeNativeReplyPage } from '../../main/feed/nativeReplyPage.js';

// Re-read the window the user has already opened, including reply continuation
// pages. Replacing just page one would drop loaded rows and move the reader.
export async function readCommentWindow({ resource, get, rootPages = 1, replyPages = new Map(), current = () => true }) {
  let rows = [], cursor = null, response, pages = 0;
  const visited = new Set();
  do {
    visited.add(cursor);
    response = await get(resource.readEndpoint, { params: cursor ? { cursor } : undefined });
    if (!current()) return null;
    const incoming = resource.readRows ? resource.readRows(response.data) : flattenComments(response.data, resource.native);
    rows = mergeComments(rows, incoming);
    cursor = response.data?.nextCursor || null;
    pages += 1;
  } while (resource.native && cursor && !visited.has(cursor) && pages < rootPages);
  for (const [parent, budget] of replyPages) {
    const visitedReplies = new Set();
    for (let pageIndex = 0; pageIndex < budget; pageIndex += 1) {
      const next = nativeReplyCursor(rows.find(row => row.id === parent && !row.parentId));
      if (!next || visitedReplies.has(next)) break;
      visitedReplies.add(next);
      const result = await get(`${resource.readEndpoint}/${encodeURIComponent(parent)}/replies`, { params: { limit: 20, cursor: next } });
      if (!current()) return null;
      rows = mergeNativeReplyPage(rows, parent, nativeReplyPage(result.data, parent, next));
    }
  }
  return { rows, cursor, capabilities: response.data?.capabilities, commentAccess: response.data?.commentAccess,
    canComment: response.data?.canComment, mutedUntil: response.data?.mutedUntil };
}
