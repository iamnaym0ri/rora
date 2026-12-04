/**
 * Activity retention (REFINEMENT #2956): the one place that states how long the
 * activity and diagnostic event tables keep a row, and the daily job that
 * enforces it.
 *
 * WHY THIS EXISTS. `scripts/cleanupActivityRetention.js` was written for a
 * Railway cron service that was never created, so the 14-day activity tables
 * were never pruned (rows reached back to March 2026). The weekly tripwire pass
 * in `server.js` had the opposite problem: a 7-day `setInterval` that the
 * service never lived long enough to fire. Both now run here, scheduled inside
 * the API the way the other retention jobs are, with a first pass shortly after
 * every start so a redeploy can never postpone it.
 *
 * The windows are the ones the code already stated; nothing here widens or
 * shortens them. Tables with no stated window are deliberately absent. The two
 * `retain_until` tables below keep their own per-row expiry.
 */

import { supabase } from "../../shared/db.js";
import { logger as defaultLogger } from "../../shared/logger.js";
import { createProcessRunModel } from "../../observerArch/processRunModel.js";
import { createPlatformProbeModel } from "../../verseArch/platformProbe/platformProbeModel.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/** table, timestamp column, window in days. Every table keys on `id`. */
export const ACTIVITY_RETENTION_TABLES = Object.freeze([
  Object.freeze({ table: "friend_activity_events", column: "created_at", days: 14 }),
  Object.freeze({ table: "user_verse_activity_events", column: "created_at", days: 14 }),
  Object.freeze({ table: "connector_activity", column: "created_at", days: 30 }),
  // Diagnostic tripwires: 60 days (was `cleanupTripwireTables`, weekly, never ran).
  Object.freeze({ table: "verse_classification_tripwire", column: "timestamp", days: 60 }),
  Object.freeze({ table: "verse_taste_update_tripwire", column: "timestamp", days: 60 }),
  Object.freeze({ table: "verse_feed_score_tripwire", column: "timestamp", days: 60 }),
  Object.freeze({ table: "verse_tracker_tripwire", column: "timestamp", days: 60 }),
  Object.freeze({ table: "verse_explore_engagement_tripwire", column: "timestamp", days: 60 }),
]);

/**
 * Tables that carry their own `retain_until` and whose existing prune was never called (#2956): it runs from this
 * job, with its own model. Cutoff = now (each row's own retain_until).
 */
export const RETAIN_UNTIL_PASSES = Object.freeze([
  Object.freeze({ table: "platform_process_runs", run: async (db, now) => {
    const result = await createProcessRunModel({ db }).pruneExpired({ now: new Date(now) });
    if (!result?.ok) throw Object.assign(new Error("process run prune failed"), { code: "process_run_prune_failed" });
    return result.runsDeleted;
  } }),
  Object.freeze({ table: "platform_probe_observations", run: async (db, now) => {
    const result = await createPlatformProbeModel({ db }).pruneExpired({ now: new Date(now) });
    if (!result?.ok) throw Object.assign(new Error("probe prune failed"), { code: result?.code || "probe_prune_failed" });
    return result.observationsDeleted;
  } }),
]);

export const ACTIVITY_RETENTION_INTERVAL_MS = DAY_MS;
/** The first pass after a start: late enough to stay out of boot, early enough that a redeploy never skips it. */
export const ACTIVITY_RETENTION_FIRST_RUN_MS = 10 * 60 * 1000;

const bounded = (value, floor, ceiling, fallback) => Math.min(ceiling, Math.max(floor, Number(value) || fallback));

// A failed read or delete keeps its HTTP status, so an error without a database code still names its cause
// (the first production run's UUID id list answered without one: `delete_failed`).
const failure = (result) => Object.assign(result.error, { httpStatus: result.status });

async function pruneTable(db, { table, column }, cutoff, batchSize, maxBatches) {
  let deleted = 0;
  for (let batch = 0; batch < maxBatches; batch += 1) {
    const read = await db.from(table).select(column).lt(column, cutoff).order(column, { ascending: true }).limit(batchSize);
    if (read.error) throw failure(read);
    const rows = read.data || [];
    if (rows.length === 0) break;
    // #2956 (first production run, 4 Dec): the batch is bounded by its last timestamp, never by an id list in the URL.
    // 1,000 UUIDs (~37 KB) overflowed the gateway's URL limit. The cutoff is repeated: a row is only ever removed while
    // it is past its window. Rows sharing the edge timestamp go together, so each batch always makes progress.
    const edge = rows[rows.length - 1][column];
    const gone = await db.from(table).delete().lte(column, edge).lt(column, cutoff).select("id");
    if (gone.error) throw failure(gone);
    deleted += (gone.data || []).length;
    if (rows.length < batchSize) break;
  }
  return deleted;
}

const failureCode = (error) => (/^[A-Za-z0-9_]{1,40}$/.test(String(error?.code || "")) ? String(error.code)
  : Number.isInteger(error?.httpStatus) && error.httpStatus >= 400 ? `http_${error.httpStatus}` : "delete_failed");

/**
 * One pass over every table. A failing table never stops the others. Logs ONE
 * line per run (table, rows deleted, cutoff); a failure is a warn-level line and
 * a thrown `activity_retention_failed`, which the caller's process-run record
 * turns into the observer's `retention.logs` signal.
 */
export async function pruneActivityRetention({
  db = supabase, now = Date.now(), batchSize = 1000, maxBatches = 50,
  tables = ACTIVITY_RETENTION_TABLES, retainUntilPasses = RETAIN_UNTIL_PASSES, log = defaultLogger,
} = {}) {
  const size = bounded(batchSize, 1, 5000, 1000);
  const batches = bounded(maxBatches, 1, 500, 50);
  const results = [];
  for (const spec of tables) {
    const cutoff = new Date(now - spec.days * DAY_MS).toISOString();
    try {
      results.push({ table: spec.table, days: spec.days, cutoff, deleted: await pruneTable(db, spec, cutoff, size, batches) });
    } catch (error) {
      const code = failureCode(error);
      results.push({ table: spec.table, days: spec.days, cutoff, deleted: 0, failed: code });
    }
  }
  for (const pass of retainUntilPasses) {
    const cutoff = new Date(now).toISOString();
    try {
      results.push({ table: pass.table, days: null, cutoff, deleted: Number(await pass.run(db, now)) || 0 });
    } catch (error) {
      const code = failureCode(error);
      results.push({ table: pass.table, days: null, cutoff, deleted: 0, failed: code });
    }
  }
  const deleted = results.reduce((sum, row) => sum + row.deleted, 0);
  const failed = results.filter((row) => row.failed);
  if (failed.length) {
    log.warn({ context: "activityRetention", deleted, tables: results }, "Activity retention run failed");
    throw Object.assign(new Error(`Activity retention failed for ${failed.map((row) => row.table).join(", ")}`),
      { code: "activity_retention_failed", results });
  }
  log.info({ context: "activityRetention", deleted, tables: results }, "Activity retention run completed");
  return { rowsAffected: deleted, tables: results };
}
