// Migration 46's two partial unique indexes on verse_owner_audit_events, modelled for memoryTables (`triggers` option):
// an insert that duplicates one answers 23505 and is not kept, as Postgres does. The real indexes and the removal
// trigger are proven on PostgreSQL 17 by tests/versePostOutcomeOnce.pgproof.mjs.
const OPERATION_ACTIONS = new Set(["verse.post.refused", "verse.post.failed"]);

export function ownerLogOnce(row, tables) {
  const others = (tables.verse_owner_audit_events || []).filter((r) => r !== row);
  const clash = row.action_type === "verse.post.removed"
    ? others.some((r) => r.action_type === row.action_type && String(r.verse_id) === String(row.verse_id)
      && row.target_id != null && String(r.target_id) === String(row.target_id))
    : OPERATION_ACTIONS.has(row.action_type) && row.metadata && Object.hasOwn(row.metadata, "operation")
      && others.some((r) => r.action_type === row.action_type && String(r.verse_id) === String(row.verse_id)
        && r.metadata && Object.hasOwn(r.metadata, "operation") && String(r.metadata.operation) === String(row.metadata.operation));
  return clash ? { code: "23505", message: "duplicate key value violates unique constraint (migration 46 model)" } : null;
}

/** The row migration 46's trigger writes when post `post` becomes removed (the pgproof checks the real one equals it). */
export function removedEntryRow(post, contract = "verse-post-outcome-log-2026-11-08.3") {
  const surface = post.metadata?.showcase ? "showcase_work" : post.metadata?.reader ? "reader_work" : "post";
  return { verse_id: Number(post.verse_id), actor_user_id: post.user_id > 0 ? post.user_id : null,
    actor_subaccount_id: post.verse_subaccount_id > 0 ? post.verse_subaccount_id : null, action_type: "verse.post.removed",
    target_type: surface, target_id: String(post.id), summary: "A post was taken down after it was posted. It didn't meet the rules for posting here.",
    before_state: null, after_state: null, impact: null, metadata: { contract, outcome: "removed", surface }, trace_id: null };
}
