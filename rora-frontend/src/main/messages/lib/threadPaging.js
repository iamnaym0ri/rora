/**
 * "Load older" and the open conversation's loads (MessagesSection.loadThread).
 *
 * A full load answers with the newest page and `{ hasMore, nextBefore }`: is
 * there older history, and where does it start. An older page answers the
 * same about what lies before it. A since load answers `{ hasMore, nextSince }`
 * about what is NEWER than its cursor, so its `hasMore` must never stand for
 * older history: merging it whole hid "Load older" after any since load, and
 * every opened conversation makes one (our own read's echo; 8B follow-up,
 * server §5.1).
 *
 * A reread of the conversation on screen (a doorbell, an unsend) asks for as
 * many messages as the view shows, up to the server's cap, so it neither takes
 * away the pages "Load older" brought nor drops the top of a long chat, and
 * its answer stays authoritative for every row it covers (edits and deletes
 * included). An opening load is one page.
 */
export const PAGE_SIZE = 40;
// GET /rora/main/messages/threads/:id clamps `limit` to 200 (messagingModel.js).
export const MAX_PAGE_SIZE = 200;

/** How many messages a full load asks for. */
export function fullLoadLimit({ reread = false, shown = 0 } = {}) {
  if (!reread) return PAGE_SIZE;
  return Math.min(MAX_PAGE_SIZE, Math.max(PAGE_SIZE, Number(shown) || 0));
}

/** The paging state after a load's answer (`kind`: "full", "older" or "since"). */
export function pagingAfter(prev, answer, kind) {
  if (kind === "since") return answer?.nextSince ? { ...prev, nextSince: answer.nextSince } : prev;
  return { ...prev, ...(answer || { hasMore: false, nextBefore: null, limit: PAGE_SIZE }) };
}

/** Where "Load older" asks from after a full or older load; null when nothing older is left. */
export function olderCursorAfter(answer) {
  return answer?.hasMore ? answer.nextBefore || null : null;
}
