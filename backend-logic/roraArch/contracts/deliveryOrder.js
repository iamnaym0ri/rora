// DELIVERY ORDER PREDICATES (media safety contract §3.2, DB migrations 02–05)
// ============================================================================
// The database's one rule, used here the same way:
//   held(m)        := m.visible_at IS NULL AND m carries an admission envelope
//   delivered(m)   := NOT held(m)
//   deliveredAt(m) := coalesce(m.visible_at, m.created_at)
// A row with visible_at NULL and NO envelope was written before the delivery
// column existed (or the backfill, migration 03, was not applied): it has been
// visible since created_at. The envelope is the one the database writes into
// every held row: main_messages.meta.mediaAdmission.admissionId, or the
// media_admission column of dm_messages / verse_chat_messages.
//
// So the API needs no backfill: since-paging, previews and unread are correct
// whether 03 ran or not. Ordering puts NULL rows first: every pre-column row is
// older than every row stamped after the column was added (commit order).

const TIMESTAMP = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}(?::?\d{2})?)$/;
const ID_SHAPES = Object.freeze({
  bigint: /^[1-9]\d{0,18}$/,
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
});

/** The PostgREST field that is non-null exactly when a row carries an envelope. */
export const ENVELOPE_FIELD = Object.freeze({
  main_messages: "meta->mediaAdmission->>admissionId",
  dm_messages: "media_admission",
});

function envelopeField(table) {
  const field = ENVELOPE_FIELD[table];
  if (!field) throw new Error(`no delivery envelope for ${table}`);
  return field;
}

/** True when the row carries the database's admission envelope. */
export function hasAdmissionEnvelope(row, table = "main_messages") {
  if (!row || typeof row !== "object") return false;
  if (table === "dm_messages") return row.media_admission != null && typeof row.media_admission === "object";
  const meta = row.meta && typeof row.meta === "object" ? row.meta : null;
  return Boolean(meta?.mediaAdmission?.admissionId);
}

/** Held from recipients: no delivery time yet, and an admission says why. */
export function isHeldRow(row, table = "main_messages") {
  if (!row || typeof row !== "object" || !Object.prototype.hasOwnProperty.call(row, "visible_at")) return false;
  return row.visible_at == null && hasAdmissionEnvelope(row, table);
}

/** When recipients could first see the row; null while it is held. */
export function deliveredAtOf(row, table = "main_messages") {
  if (!row || typeof row !== "object") return null;
  if (Object.prototype.hasOwnProperty.call(row, "visible_at")) {
    if (row.visible_at != null) return row.visible_at;
    return hasAdmissionEnvelope(row, table) ? null : (row.created_at ?? null);
  }
  if (Object.prototype.hasOwnProperty.call(row, "visibleAt")) return row.visibleAt ?? null;
  return row.created_at ?? row.createdAt ?? null;
}

/** `.or()` expression: delivered rows only (the owner's held rows are dropped). */
export function deliveredFilter(table) {
  return `visible_at.not.is.null,${envelopeField(table)}.is.null`;
}

/** Order a query by delivery, ascending or descending (NULL = pre-column rows). */
export function orderByDelivery(query, { ascending = true } = {}) {
  return query
    .order("visible_at", { ascending, nullsFirst: ascending })
    .order("created_at", { ascending })
    .order("id", { ascending });
}

/**
 * Narrow to DELIVERED rows after `cursor` in delivery order. One `.or()`, so
 * held rows (NULL + envelope) never match. A cursor that fails validation keeps
 * a parameterized comparison on visible_at only (nothing is interpolated).
 */
export function afterDeliveryCursor(query, cursor, { table, id = "bigint" } = {}) {
  const env = envelopeField(table);
  const ts = String(cursor?.ts ?? "");
  const rowId = String(cursor?.id ?? "");
  const shape = ID_SHAPES[id];
  if (!shape) throw new Error(`unknown message id type: ${id}`);
  if (!TIMESTAMP.test(ts)) return query.gt("visible_at", ts);
  const legacy = `visible_at.is.null,${env}.is.null`;
  if (!shape.test(rowId)) {
    return query.or(`visible_at.gt."${ts}",and(${legacy},created_at.gt."${ts}")`);
  }
  return query.or([
    `visible_at.gt."${ts}"`,
    `and(visible_at.eq."${ts}",id.gt.${rowId})`,
    `and(${legacy},created_at.gt."${ts}")`,
    `and(${legacy},created_at.eq."${ts}",id.gt.${rowId})`,
  ].join(","));
}

/**
 * Delivered rows with `after < deliveredAt ≤ upTo` (either bound optional).
 * Used for unread counts and alert runs. Bounds come from the database
 * (read marks, event times) and are validated before interpolation.
 */
export function deliveredBetween(query, { table, after = null, upTo = null } = {}) {
  const env = envelopeField(table);
  for (const bound of [after, upTo]) {
    if (bound != null && !TIMESTAMP.test(String(bound))) throw new Error("invalid delivery bound");
  }
  const visible = ["visible_at.not.is.null", after ? `visible_at.gt."${after}"` : null, upTo ? `visible_at.lte."${upTo}"` : null].filter(Boolean);
  const legacy = [`visible_at.is.null,${env}.is.null`, after ? `created_at.gt."${after}"` : null, upTo ? `created_at.lte."${upTo}"` : null].filter(Boolean);
  return query.or(`and(${visible.join(",")}),and(${legacy.join(",")})`);
}
