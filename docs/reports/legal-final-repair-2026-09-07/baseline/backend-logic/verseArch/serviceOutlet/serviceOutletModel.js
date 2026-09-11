// COMMAND PANEL V2 — Phase 5a. Persistence for the outlet.
//
// Three new tables plus one READ-ONLY read of Phase 3's event store, which is
// the producer behind both shipped data classes. Nothing here alters Phase 3's
// schema, its grants or its rows.
//
// Every function returns `{ ok }` rather than throwing, and a missing table is
// distinguished from a failed read by name — a Verse whose outlet storage has
// not been applied must degrade to "unavailable", never to a plausible zero.

import { supabase } from "../../shared/db.js";

export const SERVICE_BINDINGS_TABLE = "verse_service_bindings";
export const SERVICE_TAPS_TABLE = "verse_service_taps";
export const SERVICE_RESULTS_TABLE = "verse_service_results";
export const OUTLET_STORE_ABSENT = "OUTLET_STORE_ABSENT";

const MISSING_TABLE_CODES = new Set(["42P01", "42883", "PGRST202", "PGRST205", "PGRST204"]);

const BINDING_COLUMNS = [
  "verse_id", "service_key", "service_version", "outlet_schema_version",
  "attachment_mode", "state", "granted_classes",
  "attached_at", "attached_by", "state_changed_at", "state_changed_by",
  "last_outcome", "last_served_at", "last_result_at", "last_result_outcome",
  "consecutive_failures", "created_at", "updated_at",
].join(", ");

const TAP_COLUMNS = [
  "verse_id", "service_key", "class_key",
  // PHASE 5b — `cursor_seq` is the AUTHORITATIVE position; `cursor_at` is kept
  // beside it as the timestamp of that same row, because retention and the
  // replay window are time-based and the panel shows a real timestamp.
  "cursor_seq", "served_through_seq",
  "cursor_at", "cursor_id", "served_through_at", "served_through_id",
  "last_served_at", "last_outcome",
  "gap_acknowledged_at", "gap_missed_from", "gap_missed_through",
  "max_batch", "min_pull_interval_ms", "created_at", "updated_at",
].join(", ");

const RESULT_COLUMNS = [
  "verse_id", "service_key", "result_key", "result_kind", "bucket_kind", "bucket_start",
  "value_state", "reason", "value_numeric", "value_state_token",
  "computed_at", "covers_from", "covers_to", "retain_until", "created_at", "updated_at",
].join(", ");

const EVENT_COLUMNS = [
  "id", "event_seq", "verse_id", "event_family", "event_name", "target_type", "target_key",
  "outcome_class", "outcome", "actor_user_id", "actor_subaccount_id",
  "duration_ms", "event_value", "metadata", "created_at",
].join(", ");

export function isOutletStoreMissing(error) {
  if (!error) return false;
  if (MISSING_TABLE_CODES.has(String(error.code || ""))) return true;
  const message = String(error.message || "").toLowerCase();
  return (message.includes("verse_service_") || message.includes("apply_verse_service_binding_lifecycle"))
    && (message.includes("does not exist") || message.includes("schema cache"));
}

function failure(error, fallback) {
  if (isOutletStoreMissing(error)) return { ok: false, code: OUTLET_STORE_ABSENT, error };
  return { ok: false, code: String(error?.code || fallback), error };
}

// ─── Bindings ───────────────────────────────────────────────────────────────

export async function readBinding({ verseId, serviceKey }, db = supabase) {
  const { data, error } = await db
    .from(SERVICE_BINDINGS_TABLE)
    .select(BINDING_COLUMNS)
    .eq("verse_id", Number(verseId))
    .eq("service_key", String(serviceKey))
    .maybeSingle();
  if (error) return failure(error, "SERVICE_BINDING_READ_FAILED");
  return { ok: true, binding: data || null };
}

export async function listBindings({ verseId }, db = supabase) {
  const { data, error } = await db
    .from(SERVICE_BINDINGS_TABLE)
    .select(BINDING_COLUMNS)
    .eq("verse_id", Number(verseId))
    .order("service_key", { ascending: true });
  if (error) return failure(error, "SERVICE_BINDING_LIST_FAILED");
  return { ok: true, bindings: Array.isArray(data) ? data : [] };
}

/**
 * The atomic lifecycle authority. Compare-and-set plus audit in one
 * transaction, in the database, exactly as Design Studio's binding does.
 */
export async function applyBindingLifecycle(params, db = supabase) {
  const { data, error } = await db.rpc("apply_verse_service_binding_lifecycle", {
    p_verse_id: Number(params.verseId),
    p_service_key: String(params.serviceKey),
    p_action: String(params.action),
    p_expected_state: params.expectedState ?? null,
    p_next_state: String(params.nextState),
    p_service_version: params.serviceVersion ?? null,
    p_outlet_schema_version: params.outletSchemaVersion ?? null,
    p_attachment_mode: params.attachmentMode ?? null,
    p_granted_classes: params.grantedClasses ?? null,
    p_actor: String(params.actor),
    p_actor_user_id: params.actorUserId ?? null,
    p_reason: params.reason ?? null,
  });
  if (error) return failure(error, "SERVICE_BINDING_LIFECYCLE_FAILED");
  const row = Array.isArray(data) ? data[0] || null : data || null;
  // The function's OUT columns are prefixed so they cannot collide with the
  // column names inside its own body; the caller sees the plain shape.
  return {
    ok: true,
    result: row ? { state: row.binding_state ?? row.state ?? null, replayed: row.replayed === true } : null,
  };
}

/** Boundary health. Written by the hydrant, never by the service. */
export async function recordBindingOutcome({
  verseId, serviceKey, lastOutcome = null, lastServedAt = null,
  lastResultAt = null, lastResultOutcome = null, consecutiveFailures = null,
}, db = supabase) {
  const patch = { updated_at: new Date().toISOString() };
  if (lastOutcome != null) patch.last_outcome = lastOutcome;
  if (lastServedAt != null) patch.last_served_at = lastServedAt;
  if (lastResultAt != null) patch.last_result_at = lastResultAt;
  if (lastResultOutcome != null) patch.last_result_outcome = lastResultOutcome;
  if (consecutiveFailures != null) patch.consecutive_failures = Number(consecutiveFailures);
  const { error } = await db
    .from(SERVICE_BINDINGS_TABLE)
    .update(patch)
    .eq("verse_id", Number(verseId))
    .eq("service_key", String(serviceKey));
  if (error) return failure(error, "SERVICE_BINDING_OUTCOME_FAILED");
  return { ok: true };
}

// ─── Taps ───────────────────────────────────────────────────────────────────

export async function readTap({ verseId, serviceKey, classKey }, db = supabase) {
  const { data, error } = await db
    .from(SERVICE_TAPS_TABLE)
    .select(TAP_COLUMNS)
    .eq("verse_id", Number(verseId))
    .eq("service_key", String(serviceKey))
    .eq("class_key", String(classKey))
    .maybeSingle();
  if (error) return failure(error, "SERVICE_TAP_READ_FAILED");
  return { ok: true, tap: data || null };
}

export async function listTaps({ verseId, serviceKey = null }, db = supabase) {
  let query = db
    .from(SERVICE_TAPS_TABLE)
    .select(TAP_COLUMNS)
    .eq("verse_id", Number(verseId));
  if (serviceKey) query = query.eq("service_key", String(serviceKey));
  const { data, error } = await query
    .order("service_key", { ascending: true })
    .order("class_key", { ascending: true });
  if (error) return failure(error, "SERVICE_TAP_LIST_FAILED");
  return { ok: true, taps: Array.isArray(data) ? data : [] };
}

export async function upsertTap(row, db = supabase) {
  const { data, error } = await db
    .from(SERVICE_TAPS_TABLE)
    .upsert({ ...row, updated_at: new Date().toISOString() }, {
      onConflict: "verse_id,service_key,class_key",
    })
    .select(TAP_COLUMNS)
    .single();
  if (error) return failure(error, "SERVICE_TAP_UPSERT_FAILED");
  return { ok: true, tap: data };
}

// ─── Results ────────────────────────────────────────────────────────────────

export async function upsertResults(rows, db = supabase) {
  const input = Array.isArray(rows) ? rows : [];
  if (input.length === 0) return { ok: true, results: [] };
  const stamped = input.map((row) => ({ ...row, updated_at: new Date().toISOString() }));
  const { data, error } = await db
    .from(SERVICE_RESULTS_TABLE)
    .upsert(stamped, {
      onConflict: "verse_id,service_key,result_key,bucket_kind,bucket_start",
    })
    .select(RESULT_COLUMNS);
  if (error) return failure(error, "SERVICE_RESULT_UPSERT_FAILED");
  return { ok: true, results: Array.isArray(data) ? data : [] };
}

/**
 * List stored results.
 *
 * PHASE 5d — PAGINATED, AND FILTERABLE BY KEY, GRAIN AND WINDOW. 5a's read
 * issued one `.limit(2000)`, which has two problems once a service publishes
 * BUCKETED results (the interpretation layer keeps its series as hour/day rows):
 * PostgREST's `max-rows` can silently cap a single page below the limit — the
 * reason Phase 3's rollup read paginates with `.range()` — and a panel read that
 * listed every series row would drown the handful of `current` rows it renders.
 * So this walks pages in a stable order, and callers say what they want: the
 * panel read asks for `current` rows only; a service reading its own history
 * asks for its keys over a window. Defaults keep 5a's behaviour.
 */
export async function listResults({
  verseId,
  serviceKey = null,
  resultKeys = null,
  bucketKinds = null,
  from = null,
  to = null,
  pageSize = 1000,
  maxRows = 10000,
}, db = supabase) {
  const rows = [];
  const size = Math.min(Math.max(Number(pageSize) || 1000, 1), 1000);
  const cap = Math.max(Number(maxRows) || 1, 1);
  while (rows.length < cap) {
    let query = db
      .from(SERVICE_RESULTS_TABLE)
      .select(RESULT_COLUMNS)
      .eq("verse_id", Number(verseId));
    if (serviceKey) query = query.eq("service_key", String(serviceKey));
    if (Array.isArray(resultKeys) && resultKeys.length) query = query.in("result_key", resultKeys.map(String));
    if (Array.isArray(bucketKinds) && bucketKinds.length) query = query.in("bucket_kind", bucketKinds);
    if (from) query = query.gte("bucket_start", new Date(from).toISOString());
    if (to) query = query.lt("bucket_start", new Date(to).toISOString());
    const { data, error } = await query
      .order("service_key", { ascending: true })
      .order("result_key", { ascending: true })
      .order("bucket_start", { ascending: false })
      .range(rows.length, Math.min(rows.length + size - 1, cap - 1));
    if (error) return failure(error, "SERVICE_RESULT_LIST_FAILED");
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < size) return { ok: true, results: rows, truncated: false };
  }
  return { ok: true, results: rows, truncated: true };
}

export async function pruneServiceResults({ now = new Date() } = {}, db = supabase) {
  const { error, count } = await db
    .from(SERVICE_RESULTS_TABLE)
    .delete({ count: "exact" })
    .not("retain_until", "is", null)
    .lt("retain_until", new Date(now).toISOString());
  if (error) return failure(error, "SERVICE_RESULT_PRUNE_FAILED");
  return { ok: true, resultsDeleted: Number(count || 0) };
}

// ─── The producer read ──────────────────────────────────────────────────────
//
// Verse-scoped and recipe-agnostic ON PURPOSE. Phase 3's own reader is keyed by
// (verse_id, recipe_instance_id, event_name) because the panel always knows
// which recipe instance it is looking at. A service does not — and must not, so
// the hydrant reads by Verse and event family and never passes a recipe
// coordinate down to a consumer.
//
// PHASE 5b — ORDERING IS `event_seq`, A SINGLE MONOTONIC INTEGER.
//
// 5a ordered by the `(created_at, id)` pair and said, correctly, that a proper
// fix needed a sequence column on the producer. The reviewed migration
// 2026-08-19_command_panel_content_events.sql bought it, so:
//
//   * the position is one integer, `> cursorSeq`, with no timestamp comparison
//     and no tie-break — two rows can share a microsecond, and when they do the
//     uuid half of the old pair ordered by something that was not insertion
//     order at all;
//   * the boundary is a strict `>`, so the overlap trick the old `gte` needed
//     (re-read the cursor row, then filter it out in JS) is gone.
//
// WHAT DID NOT CHANGE, AND WHY. `through` is still a TIMESTAMP reduced by the
// safety horizon. A sequence is allocated at INSERT and becomes visible at
// COMMIT, so seq 100 can still appear after seq 101 — the sequence fixes
// ORDER, not VISIBILITY. Dropping the horizon because the cursor became an
// integer would have re-opened the exact hole 5a §I8 bounded.

export async function listOutletEvents({
  verseId,
  families,
  // The replay-window floor. It stays a TIMESTAMP because retention is
  // time-based: a tap that has never pulled has no sequence to start from, and
  // "the oldest thing this class can still serve" is a date, not a number.
  from,
  fromSeq = null,
  through,
  limit = 500,
}, db = supabase) {
  const size = Math.min(Math.max(Number(limit) || 1, 1), 10000);
  let query = db
    .from("verse_operational_events")
    .select(EVENT_COLUMNS)
    .eq("verse_id", Number(verseId))
    .in("event_family", families)
    .gte("created_at", new Date(from).toISOString())
    .lt("created_at", new Date(through).toISOString());
  // Strictly after the acknowledged position. No overlap to filter out in JS,
  // because a single integer needs no tie-break.
  if (fromSeq != null) query = query.gt("event_seq", Number(fromSeq));
  const { data, error } = await query
    .order("event_seq", { ascending: true })
    .limit(size + 1);
  if (error) return failure(error, "OUTLET_EVENT_READ_FAILED");

  const rows = Array.isArray(data) ? data : [];
  const truncated = rows.length > size;
  return { ok: true, events: truncated ? rows.slice(0, size) : rows, truncated };
}

export const serviceOutletModel = Object.freeze({
  readBinding,
  listBindings,
  applyBindingLifecycle,
  recordBindingOutcome,
  readTap,
  listTaps,
  upsertTap,
  upsertResults,
  listResults,
  pruneServiceResults,
  listOutletEvents,
});
