// A model of migration 11's write fence for memoryTables suites (the real
// triggers are proven in tests/heldTexts.pgproof.mjs on PostgreSQL):
//   heldTextDecisionFence — BEFORE UPDATE on held_texts: a held/releasing row
//     decided as not written becomes released / operation_committed when the
//     operation's receipt exists, withdrawn when the sender's tombstone does;
//   heldTextReceiptFence(namespace) — BEFORE INSERT on a receipt table: refuses
//     (RMS11 operation_decided) once the operation's held row was decided as
//     not written. memoryTables runs insert triggers after the row is added and
//     removes it on an error, which is the same observable outcome.
const UNWRITTEN = ["refused", "release_failed", "expired", "withdrawn", "unresolved"];
const BLOCKING = ["refused", "release_failed", "expired", "withdrawn"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function receiptExists(row, tables) {
  const key = String(row.operation_key || ""), scope = String(row.operation_scope || ""), uid = Number(row.user_id);
  if (!UUID.test(key)) return null;
  if (scope.startsWith("client_operation:")) {
    const kind = scope.slice(17);
    const committed = (tables.client_operation_receipts || []).some((r) => Number(r.user_id) === uid && r.kind === kind && String(r.operation_id).toLowerCase() === key);
    const cancelled = !committed && (tables.client_operation_tombstones || []).some((t) => Number(t.user_id) === uid && t.kind === kind
      && String(t.operation_id).toLowerCase() === key && (t.reason ?? "client_cancelled") === "client_cancelled");
    return { committed, cancelled };
  }
  if (/^channel_hub:[1-9]\d{0,17}$/.test(scope)) {
    const verse = Number(scope.slice(12));
    return { committed: (tables.channel_hub_send_receipts || []).some((r) => Number(r.actor_user_id) === uid && Number(r.verse_id) === verse && String(r.action_id).toLowerCase() === key), cancelled: false };
  }
  if (scope === "verse_dm_operation") {
    return { committed: (tables.verse_dm_operation_receipts || []).some((r) => Number(r.user_id) === uid && String(r.operation_id).toLowerCase() === key), cancelled: false };
  }
  return null;
}

export function heldTextDecisionFence(row, next, tables) {
  if (!["held", "releasing"].includes(row.state) || !UNWRITTEN.includes(next.state)) return null;
  const found = receiptExists(row, tables);
  if (!found) return null;
  if (found.committed) Object.assign(next, { state: "released", decision_detail: "operation_committed", notified_at: next.notified_at ?? new Date().toISOString() });
  else if (found.cancelled) Object.assign(next, { state: "withdrawn", decision_detail: "sender_withdrawn", notified_at: next.notified_at ?? new Date().toISOString() });
  return null;
}

export function heldTextReceiptFence(namespace) {
  return (receipt, tables) => {
    const uid = Number(namespace === "channel_hub" ? receipt.actor_user_id : receipt.user_id);
    const scope = namespace === "client_operation" ? `client_operation:${receipt.kind}` : namespace === "channel_hub" ? `channel_hub:${Number(receipt.verse_id)}` : "verse_dm_operation";
    const key = String(namespace === "channel_hub" ? receipt.action_id : receipt.operation_id).toLowerCase();
    const decided = (tables.held_texts || []).some((h) => Number(h.user_id) === uid && h.operation_scope === scope && h.operation_key === key && BLOCKING.includes(h.state));
    return decided ? { code: "RMS11", message: "operation_decided" } : null;
  };
}
