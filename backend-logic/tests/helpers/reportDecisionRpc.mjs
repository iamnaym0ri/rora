// VERSE-B6S2 migration #4 (iMac SR-EE2-02): the contract of
// decide_verse_moderation_report_v1 over a test double's OWN tables, for the
// in-memory and handler-based doubles that run patchReport.
//
// It does what the function does, through the double's builder: one
// compare-and-set update on (id, verse_id, expected status), then the history
// insert, as one unit. A failed insert puts the report back exactly as it was
// read (the transaction's rollback; nothing else can interleave in a
// single-threaded double). The SQL itself, its locking and its rollback are
// proven on PostgreSQL by tests/verseB6S2ReportDecisionPgProof.mjs; this file
// is not evidence for them.

export const REPORT_DECISION_RPC = "decide_verse_moderation_report_v1";

const UPDATE_KEYS = new Set(["status", "resolved_at", "resolved_by", "resolution_note"]);

export async function emulateReportDecision(db, args = {}) {
  const updates = args.p_updates || {};
  if (!Object.keys(updates).length || Object.keys(updates).some((key) => !UPDATE_KEYS.has(key))) {
    return { data: null, error: { code: "22023", message: "report_decision_invalid" } };
  }
  const { data: before, error: readError } = await db.from("verse_moderation_reports").select("*")
    .eq("id", Number(args.p_report_id)).maybeSingle();
  if (readError) return { data: null, error: readError };
  if (!before || Number(before.verse_id) !== Number(args.p_verse_id) || before.status !== args.p_expected_status) {
    return { data: { outcome: "conflict" }, error: null };
  }
  const { data: updated, error: updateError } = await db.from("verse_moderation_reports").update(updates)
    .eq("id", Number(args.p_report_id)).eq("status", args.p_expected_status).select("*").maybeSingle();
  if (updateError) return { data: null, error: updateError };
  if (!updated) return { data: { outcome: "conflict" }, error: null };
  const action = args.p_action || {};
  const { data: inserted, error: insertError } = await db.from("verse_moderation_actions").insert({
    report_id: Number(args.p_report_id),
    verse_id: Number(args.p_verse_id),
    actor_user_id: action.actor_user_id ?? null,
    actor_type: action.actor_type || "user",
    actor_ref: action.actor_ref ?? null,
    action: action.action,
    from_status: action.from_status ?? null,
    to_status: action.to_status ?? null,
    note: action.note ?? null,
    metadata: action.metadata || {},
  }).select("id").maybeSingle();
  if (insertError) {
    const restore = Object.fromEntries(Object.keys(updates).map((key) => [key, before[key] ?? null]));
    await db.from("verse_moderation_reports").update(restore).eq("id", Number(args.p_report_id));
    return { data: null, error: insertError };
  }
  return { data: { outcome: "committed", report: updated, actionId: inserted?.id ?? null }, error: null };
}

/** Adds the decision function to a double's `rpc`, keeping its other functions. */
export function withReportDecisionRpc(db) {
  const original = typeof db.rpc === "function" ? db.rpc.bind(db) : null;
  db.rpc = (name, args) => (name === REPORT_DECISION_RPC
    ? emulateReportDecision(db, args)
    : original ? original(name, args) : Promise.resolve({ data: null, error: { code: "PGRST202", message: `no rpc ${name}` } }));
  return db;
}

/** A memoryTables `rpc` handler: `{ [REPORT_DECISION_RPC]: reportDecisionHandler(() => client) }`. */
export function reportDecisionHandler(getClient) {
  return async (args) => {
    const result = await emulateReportDecision(getClient(), args);
    if (result.error) throw result.error;
    return result.data;
  };
}
