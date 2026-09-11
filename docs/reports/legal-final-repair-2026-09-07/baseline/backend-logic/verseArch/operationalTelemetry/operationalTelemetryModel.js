import { supabase } from "../../shared/db.js";

export const OPERATIONAL_EVENTS_TABLE = "verse_operational_events";
export const OPERATIONAL_ROLLUPS_TABLE = "verse_operational_rollups";
export const OPERATIONAL_STORE_ABSENT = "OPERATIONAL_STORE_ABSENT";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);
const EVENT_COLUMNS = [
  // PHASE 5b — `event_seq` is the monotonic position the outlet's cursor rides
  // on. It is GENERATED ALWAYS, so it is only ever read here, never written.
  "id", "event_seq", "verse_id", "recipe_key", "recipe_instance_id", "event_family", "event_name",
  "target_type", "target_key", "outcome_class", "outcome", "actor_user_id",
  "actor_subaccount_id", "correlation_id", "duration_ms", "event_value", "metadata", "created_at",
].join(", ");
const ROLLUP_COLUMNS = [
  "verse_id", "recipe_key", "recipe_instance_id", "metric_family", "metric_key", "metric_kind",
  "bucket_kind", "bucket_start", "value_state", "reason", "aggregate", "sample_count",
  "first_event_at", "last_event_at", "recomputed_at", "retain_until", "created_at", "updated_at",
  // PHASE 5c — the coordinate. Both columns are NOT NULL with defaults, so a
  // row written without them is the whole-Verse row and means exactly what it
  // meant before this phase.
  "coordinate_kind", "coordinate_key",
].join(", ");

// PHASE 5c — THE CONFLICT TARGET MOVED, AND IT HAD TO.
//
// This string must name the primary key exactly. The 5c migration extended that
// key with `coordinate_kind` and `coordinate_key`, and a stale target here would
// not degrade — it would fail every rollup write with 42P10, or, worse on a
// permissive server, collapse a slice and its Verse-wide row onto each other
// through the same conflict. One constant, two call sites, so it cannot drift
// between them.
const ROLLUP_CONFLICT_TARGET =
  "verse_id,recipe_instance_id,metric_key,bucket_kind,bucket_start,coordinate_kind,coordinate_key";

export function isOperationalStoreMissing(error) {
  if (!error) return false;
  if (MISSING_TABLE_CODES.has(String(error.code || ""))) return true;
  const message = String(error.message || "").toLowerCase();
  return message.includes("verse_operational_")
    && (message.includes("does not exist") || message.includes("schema cache"));
}

function failure(error, fallback) {
  if (isOperationalStoreMissing(error)) return { ok: false, code: OPERATIONAL_STORE_ABSENT, error };
  return { ok: false, code: String(error?.code || fallback), error };
}

export async function insertOperationalEvent(row, db = supabase) {
  const { data, error } = await db
    .from(OPERATIONAL_EVENTS_TABLE)
    .insert([row])
    .select(EVENT_COLUMNS)
    .single();
  if (error) {
    // A correlation retry is an accepted no-op. The original event is already
    // durable and a later read recomputes the same bucket.
    if (String(error.code || "") === "23505") return { ok: true, duplicate: true, event: null };
    return failure(error, "OPERATIONAL_EVENT_INSERT_FAILED");
  }
  return { ok: true, duplicate: false, event: data };
}

export async function insertOperationalEvents(rows, db = supabase) {
  const input = Array.isArray(rows) ? rows : [];
  if (input.length === 0) return { ok: true, events: [] };
  const { data, error } = await db
    .from(OPERATIONAL_EVENTS_TABLE)
    .insert(input)
    .select(EVENT_COLUMNS);
  if (error) return failure(error, "OPERATIONAL_EVENT_BATCH_INSERT_FAILED");
  return { ok: true, events: Array.isArray(data) ? data : [] };
}

export async function listOperationalEvents({
  verseId,
  recipeInstanceId,
  eventName,
  targetType = null,
  targetKey = null,
  from,
  to,
  pageSize = 1000,
  maxRows = 50000,
}, db = supabase) {
  const rows = [];
  const size = Math.min(Math.max(Number(pageSize) || 1000, 1), 1000);
  while (rows.length < maxRows) {
    let query = db
      .from(OPERATIONAL_EVENTS_TABLE)
      .select(EVENT_COLUMNS)
      .eq("verse_id", Number(verseId))
      .eq("recipe_instance_id", String(recipeInstanceId))
      .eq("event_name", String(eventName))
      .gte("created_at", new Date(from).toISOString())
      .lt("created_at", new Date(to).toISOString())
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(rows.length, Math.min(rows.length + size - 1, maxRows - 1));
    if (targetType) query = query.eq("target_type", String(targetType));
    if (targetKey) query = query.eq("target_key", String(targetKey));
    const { data, error } = await query;
    if (error) return failure(error, "OPERATIONAL_EVENT_READ_FAILED");
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < size) break;
  }
  return { ok: true, events: rows, truncated: rows.length >= maxRows };
}

export async function upsertOperationalRollup(row, db = supabase) {
  const { data, error } = await db
    .from(OPERATIONAL_ROLLUPS_TABLE)
    .upsert(row, { onConflict: ROLLUP_CONFLICT_TARGET })
    .select(ROLLUP_COLUMNS)
    .single();
  if (error) return failure(error, "OPERATIONAL_ROLLUP_UPSERT_FAILED");
  return { ok: true, rollup: data };
}

export async function upsertOperationalRollups(rows, db = supabase) {
  const input = Array.isArray(rows) ? rows : [];
  if (input.length === 0) return { ok: true, rollups: [] };
  const { data, error } = await db
    .from(OPERATIONAL_ROLLUPS_TABLE)
    .upsert(input, { onConflict: ROLLUP_CONFLICT_TARGET })
    .select(ROLLUP_COLUMNS);
  if (error) return failure(error, "OPERATIONAL_ROLLUP_BATCH_UPSERT_FAILED");
  return { ok: true, rollups: Array.isArray(data) ? data : [] };
}

export async function listOperationalRollups({
  verseId,
  recipeInstanceId,
  metricFamilies = [],
  pageSize = 1000,
  maxRows = 100000,
}, db = supabase) {
  const rows = [];
  const size = Math.min(Math.max(Number(pageSize) || 1000, 1), 1000);
  const families = Array.isArray(metricFamilies) ? metricFamilies.filter(Boolean) : [];
  while (rows.length < maxRows) {
    let query = db
      .from(OPERATIONAL_ROLLUPS_TABLE)
      .select(ROLLUP_COLUMNS)
      .eq("verse_id", Number(verseId))
      .eq("recipe_instance_id", String(recipeInstanceId));
    if (families.length) query = query.in("metric_family", families);
    const { data, error } = await query
      .order("bucket_start", { ascending: true })
      .order("metric_key", { ascending: true })
      .order("bucket_kind", { ascending: true })
      .range(rows.length, Math.min(rows.length + size - 1, maxRows - 1));
    if (error) return failure(error, "OPERATIONAL_ROLLUP_READ_FAILED");
    const page = Array.isArray(data) ? data : [];
    rows.push(...page);
    if (page.length < size) return { ok: true, rollups: rows, truncated: false };
  }
  return {
    ok: true,
    rollups: rows,
    truncated: true,
    code: "OPERATIONAL_ROLLUP_SOURCE_TRUNCATED",
  };
}

/**
 * PHASE 5c — remove `current` slice rows whose coordinate value no longer exists.
 *
 * THE RETENTION HOLE THIS CLOSES. `verse_operational_rollups_retention_shape`
 * forces `retain_until IS NULL` on every `current` row, and
 * `pruneOperationalRetention` deletes only where `retain_until < now`. So no
 * prune can ever remove a current row — and Phase 3 was safe relying on that,
 * because its current-row space is a DECLARED VOCABULARY of fifteen or sixteen
 * fixed metric keys.
 *
 * A coordinate's value space is not declared. It is live data. Archive a channel
 * and its current row would survive forever, sitting in the panel next to the
 * live ones and indistinguishable from them.
 *
 * A prune cannot fix this, because a prune has no way to know which coordinate
 * values still exist. Only the snapshot that just read the canonical source
 * knows, so the snapshot writes a SET: upsert the values that exist, delete the
 * ones that do not. Scoped to one metric and one dimension, so it can never
 * touch a Verse-wide row or another metric's slices.
 */
export async function deleteStaleCoordinateRollups({
  verseId,
  recipeInstanceId,
  metricKey,
  coordinateKind,
  keepKeys = [],
  bucketKind = "current",
}, db = supabase) {
  const keep = [...new Set((Array.isArray(keepKeys) ? keepKeys : []).map(String))];
  let query = db
    .from(OPERATIONAL_ROLLUPS_TABLE)
    .delete({ count: "exact" })
    .eq("verse_id", Number(verseId))
    .eq("recipe_instance_id", String(recipeInstanceId))
    .eq("metric_key", String(metricKey))
    .eq("bucket_kind", String(bucketKind))
    .eq("coordinate_kind", String(coordinateKind));
  // PostgREST renders `not.in.()` for an empty list as invalid SQL, so an empty
  // keep-set means "delete every slice of this metric", expressed by omitting
  // the filter rather than by sending an empty one.
  if (keep.length) query = query.not("coordinate_key", "in", `(${keep.map((k) => `"${k}"`).join(",")})`);
  const { error, count } = await query;
  if (error) return failure(error, "OPERATIONAL_COORDINATE_PRUNE_FAILED");
  return { ok: true, deleted: Number(count || 0) };
}

/**
 * PHASE 5c — the `rollups` DATA CLASS producer read.
 *
 * CLOSED BUCKETS ONLY, WHOLE BUCKETS AT A TIME.
 *
 * `verse_operational_rollups` is upsert-in-place with no monotonic key — the
 * same hazard 5a §G3 raised for `rora_posts`: nothing orders "changed" the way
 * `created_at` orders "appeared". `recomputed_at` moves every time an open
 * bucket is re-folded, so a cursor over it would re-serve rows forever.
 *
 * The answer is that a CLOSED bucket is immutable. Verified rather than assumed:
 * no code path supplies a past `created_at` — the observer does not,
 * `operationalCommandResultSchema` has no such field, and `refreshCurrentMetrics`
 * stamps now — so every event lands in the current hour and a bucket whose
 * window has passed can never be rewritten. `current` rows are never final and
 * are never served at all.
 *
 * THE POSITION IS `bucket_start`, AND A BUCKET IS SERVED WHOLE. Many rows share
 * one `bucket_start` — different metrics, different coordinates, and possibly
 * two recipe generations — so a position that pointed INTO a bucket would need a
 * composite cursor with nowhere to live: 5a's tap has `cursor_at timestamptz`,
 * `cursor_id uuid` and `cursor_seq bigint`, and none of them holds a tuple.
 * Serving whole buckets makes the position one number again, and that number is
 * the bucket's own epoch milliseconds — a monotonic non-negative integer that
 * rides the EXISTING `cursor_seq` column and needs no change to
 * `planAcknowledgement`.
 *
 * `verse_operational_rollups_class_cursor_idx` is the index this seeks on.
 *
 * NOTE THE ABSENT PARAMETER: there is no `recipeInstanceId`. A service does not
 * know what recipe it is drawing from and cannot supply one, which is why this
 * read exists separately from `listOperationalRollups`, which always has one.
 */
export async function listClosedRollups({
  verseId,
  from,
  fromBucketStart = null,
  through,
  limit = 500,
}, db = supabase) {
  const size = Math.min(Math.max(Number(limit) || 1, 1), 5000);
  let query = db
    .from(OPERATIONAL_ROLLUPS_TABLE)
    .select(ROLLUP_COLUMNS)
    .eq("verse_id", Number(verseId))
    .neq("bucket_kind", "current")
    .lt("bucket_start", new Date(through).toISOString());
  // The replay-window floor stays a timestamp for the same reason it does in the
  // event classes: retention is time-based, and a tap that has never pulled has
  // no position to start from — "the oldest thing this class can still serve" is
  // a date, not a number.
  if (from) query = query.gte("bucket_start", new Date(from).toISOString());
  if (fromBucketStart) query = query.gt("bucket_start", new Date(fromBucketStart).toISOString());

  // One extra row beyond the batch is what tells the caller a bucket was cut in
  // half, so it can trim to the last COMPLETE bucket rather than acknowledging
  // through a position it was only partly served.
  const { data, error } = await query
    .order("bucket_start", { ascending: true })
    .order("metric_key", { ascending: true })
    .order("coordinate_kind", { ascending: true })
    .order("coordinate_key", { ascending: true })
    .limit(size + 1);
  if (error) return failure(error, "OPERATIONAL_CLOSED_ROLLUP_READ_FAILED");
  const rows = Array.isArray(data) ? data : [];
  return { ok: true, rollups: rows.slice(0, size), truncated: rows.length > size };
}

export async function pruneOperationalRetention({ now = new Date() } = {}, db = supabase) {
  const nowDate = new Date(now);
  const eventCutoff = new Date(nowDate.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = nowDate.toISOString();
  const [eventsResult, rollupsResult] = await Promise.all([
    db.from(OPERATIONAL_EVENTS_TABLE).delete({ count: "exact" }).lt("created_at", eventCutoff),
    db.from(OPERATIONAL_ROLLUPS_TABLE).delete({ count: "exact" }).not("retain_until", "is", null).lt("retain_until", nowIso),
  ]);
  if (eventsResult.error) return failure(eventsResult.error, "OPERATIONAL_EVENT_PRUNE_FAILED");
  if (rollupsResult.error) return failure(rollupsResult.error, "OPERATIONAL_ROLLUP_PRUNE_FAILED");
  return {
    ok: true,
    eventCutoff,
    eventsDeleted: Number(eventsResult.count || 0),
    rollupsDeleted: Number(rollupsResult.count || 0),
  };
}

export const operationalTelemetryModel = Object.freeze({
  insertOperationalEvent,
  insertOperationalEvents,
  listOperationalEvents,
  upsertOperationalRollup,
  upsertOperationalRollups,
  listOperationalRollups,
  deleteStaleCoordinateRollups,
  listClosedRollups,
  pruneOperationalRetention,
});
