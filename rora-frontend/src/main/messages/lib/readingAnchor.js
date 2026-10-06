/**
 * Where someone is reading in a conversation: the first message in view and
 * how far its top sits from the top of the list, rather than a raw scroll
 * offset. A distance from the bottom (or the top) only means the same place in
 * a list of the same length; after a profile round trip the list can come back
 * longer or shorter (pages kept or dropped, messages arrived since), and the
 * distance then landed somewhere else, clamped to the top of a shorter list
 * (iPhone, 8B Main closure). A message's own position does not depend on that.
 *
 * Each message row of the list carries `data-message-id` (server rows only).
 */
export const MESSAGE_ID_ATTRIBUTE = "data-message-id";

/**
 * The first message at least partly in view, and where its top sits relative
 * to the top of the view (negative when it starts above it). `rows` are
 * `{ id, top, bottom }` in list order, in the same coordinates as `viewTop`.
 */
export function pickReadingAnchor(rows, viewTop) {
  for (const row of rows || []) {
    if (row?.id == null || String(row.id) === "") continue;
    if (row.bottom > viewTop) return { messageId: String(row.id), offset: Math.round(row.top - viewTop) };
  }
  return null;
}

/** The scroll offset that puts the anchor's message back where it was. */
export function anchoredScrollTop({ scrollTop, rowTop, viewTop, offset }) {
  return Math.max(0, Math.round(scrollTop + (rowTop - viewTop) - offset));
}

function* messageRows(scroller) {
  for (const node of scroller.querySelectorAll(`[${MESSAGE_ID_ATTRIBUTE}]`)) {
    const rect = node.getBoundingClientRect();
    yield { id: node.getAttribute(MESSAGE_ID_ATTRIBUTE), top: rect.top, bottom: rect.bottom, node };
  }
}

function findRow(scroller, messageId) {
  for (const row of messageRows(scroller)) if (row.id === String(messageId)) return row;
  return null;
}

/** The reading anchor of a conversation's list as it is on screen, or null. */
export function readReadingAnchor(scroller) {
  if (!scroller?.querySelectorAll || !scroller.getBoundingClientRect) return null;
  return pickReadingAnchor(messageRows(scroller), scroller.getBoundingClientRect().top);
}

/** Where the anchor's message sits now relative to the top of the view, or null if it is not in the list. */
export function readingAnchorOffset(scroller, anchor) {
  if (!anchor?.messageId || !scroller?.querySelectorAll || !scroller.getBoundingClientRect) return null;
  const row = findRow(scroller, anchor.messageId);
  return row ? row.top - scroller.getBoundingClientRect().top : null;
}

/** Scrolls the list so the anchor's message is back where it was; false if it is not in the list. */
export function restoreReadingAnchor(scroller, anchor) {
  if (!anchor?.messageId || !Number.isFinite(Number(anchor.offset))) return false;
  if (!scroller?.querySelectorAll || !scroller.getBoundingClientRect) return false;
  const row = findRow(scroller, anchor.messageId);
  if (!row) return false;
  scroller.scrollTop = anchoredScrollTop({
    scrollTop: scroller.scrollTop,
    rowTop: row.top,
    viewTop: scroller.getBoundingClientRect().top,
    offset: Number(anchor.offset),
  });
  return true;
}
