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

// (created_at, id) order, the server's own (messageCursor.js); ids are bigint.
function before(a, b) {
  const ta = Date.parse(a?.createdAt || "");
  const tb = Date.parse(b?.createdAt || "");
  if (ta !== tb) return ta < tb;
  return Number(a?.id) < Number(b?.id);
}

/**
 * A reread that cannot cover everything on screen (more than the server's
 * cap is loaded, or new messages pushed its window up): the rows shown older
 * than its oldest row, oldest first. They are kept, so a reader's older pages
 * do not vanish and the list does not jump; the reread stays authoritative for
 * the rows it covers (edits and deletes there), and the kept rows are only as
 * fresh as their own page. Empty when the reread reached back to them.
 */
export function olderBeyondReread(shownRows, snapshotRows) {
  const oldest = snapshotRows?.[0];
  if (!oldest) return [];
  const covered = new Set(snapshotRows.map((row) => String(row.id)));
  return (shownRows || []).filter((row) => !covered.has(String(row.id)) && before(row, oldest));
}

/**
 * A gap read (release 2.2.19q, list 01): one page of the newest messages after
 * a realtime resync, the app resuming, the floor poll, or the list naming a
 * newer message than a remembered conversation holds. The page is the truth
 * for every row it covers (new messages, edits, deletes, moderation removals);
 * what is shown older than it is kept, with "Load older" where it was.
 *
 * Returns the shown rows to keep, oldest first. An empty array when the page
 * is the whole conversation (`hasMore` false). Null when the page does not
 * reach the rows shown (more than a page arrived): then those rows sit above a
 * hole, so the page replaces them and its own paging stands.
 */
export function keptBeforeGapPage(shownRows, pageRows, hasMore) {
  if (!hasMore) return [];
  const shown = shownRows || [];
  if (!shown.length) return [];
  const covered = new Set((pageRows || []).map((row) => String(row.id)));
  if (!shown.some((row) => covered.has(String(row.id)))) return null;
  return olderBeyondReread(shown, pageRows);
}
