// THE "SINCE" CURSOR OF A CONVERSATION
// ============================================================================
// A reader that already holds a conversation asks for what is newer than the
// newest message it has. The cursor names that message: `<created_at>|<id>`,
// the server's `nextSince` (Main) or `nextCursor` (Look Into), or the newest
// row of a full load (the shared client builds it from the same two fields).
//
// "Newer" is (created_at, id) order, not created_at alone. Rows written before
// 2026-10-03 carry the API's millisecond stamps, so one instant can hold
// several rows, and a page boundary inside that instant skipped the rest of it.
// The id settles the tie; the timestamp is compared exactly as stored.
//
// Since TRACK_B_2026-10-03_message_commit_order.sql the database gives every
// new message a created_at later than every message of its conversation that
// was visible before it, so this order is also the order in which messages
// become visible: a cursor taken from what a reader saw cannot be overtaken by
// a message that commits later. (An id alone would not do: Main ids are handed
// out before the insert, so they are not commit order either.)
//
// A cursor without a usable id (a bare timestamp, or anything malformed) keeps
// the comparison it always had: `created_at > ts`.

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
// DELIVERY ORDER (media safety, contract §3.2). A message held for media
// screening has no `visible_at` until it is released, and release stamps it
// after everything already visible in its conversation; `created_at` is never
// rewritten. So "newer than what I have" (since-mode) is (visible_at, id), and
// a held row (NULL) is never returned by it. A client-built
// `<created_at>|<id>` cursor still works: for every row that was never held,
// visible_at = created_at. History paging (before-mode) stays on (created_at, id).
const ORDER_COLUMNS = new Set(["created_at", "visible_at"]);

const ID_SHAPES = Object.freeze({
  bigint: /^[1-9]\d{0,18}$/,
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
});

export function parseMessageCursor(cursor) {
  if (!cursor) return null;
  const text = String(cursor);
  const at = text.lastIndexOf("|");
  if (at < 0) return { ts: text, id: null };
  return { ts: text.slice(0, at), id: text.slice(at + 1) };
}

/**
 * Narrow a PostgREST query on a message table to the rows after `cursor` in
 * (created_at, id) order. The caller orders by created_at, then id.
 * `id` names the table's id type: "bigint" (main_messages) or "uuid" (dm_messages).
 */
export function afterMessageCursor(query, cursor, { id = "bigint", column = "created_at" } = {}) {
  const ts = String(cursor?.ts ?? "");
  const rowId = String(cursor?.id ?? "");
  const shape = ID_SHAPES[id];
  if (!shape) throw new Error(`unknown message id type: ${id}`);
  if (!ORDER_COLUMNS.has(column)) throw new Error(`unknown message order column: ${column}`);
  if (!TIMESTAMP.test(ts) || !shape.test(rowId)) return query.gt(column, ts);
  // Both values are validated above, so neither can carry PostgREST syntax.
  return query.or(`${column}.gt."${ts}",and(${column}.eq."${ts}",id.gt.${rowId})`);
}

/**
 * Older history uses the same opaque `<created_at>|<id>` boundary, ordered
 * descending on both columns. A bare timestamp retains its original strict
 * timestamp comparison so clients with a cursor from an older server work.
 * No lookup of the anchor row is needed: deleting it does not break paging.
 */
export function beforeMessageCursor(query, cursor, { id = "bigint" } = {}) {
  const ts = String(cursor?.ts ?? "");
  const rowId = String(cursor?.id ?? "");
  const shape = ID_SHAPES[id];
  if (!shape) throw new Error(`unknown message id type: ${id}`);
  if (!TIMESTAMP.test(ts) || !shape.test(rowId)) return query.lt("created_at", ts);
  return query.or(`created_at.lt."${ts}",and(created_at.eq."${ts}",id.lt.${rowId})`);
}
