// RORA CONTROL PLANE — Closure phase. DURABLE PROCESS-RUN EVIDENCE.
//
// The only reader and writer of `platform_process_runs`, which closes two of
// Phase 3's three declared-unimplemented observation sources.
//
// ─── WHY EVERY FUNCTION RETURNS A TYPED OUTCOME INSTEAD OF THROWING ─────────
//
// Both writers are background timers, and a background timer that throws is a
// background timer that stops. `platformHeartbeatModel` established this shape
// for exactly the same reason; this file follows it so that a failed evidence
// write degrades the OBSERVATION and never the work being observed.
//
// The cost is stated plainly: a retention pass whose evidence write fails is a
// pass that ran and cannot prove it, which the collector reports as stale
// rather than as failed. That is the honest reading — "we do not know" is not
// "it broke".

import { supabase } from "../shared/db.js";
import { logger as defaultLogger } from "../shared/logger.js";
import { getDeployedVersion } from "../shared/deploymentVersion.js";

export const PROCESS_RUN_TABLE = "platform_process_runs";

export const PROCESS_OUTCOME = Object.freeze({
  RUNNING: "running",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
});

const MAX_DETAIL_KEYS = 12;
const RETENTION_DAYS = 30;

/**
 * Bounded, non-user detail.
 *
 * An allowlist of primitive shapes rather than a denylist of secrets — the same
 * discipline `redactParams` uses in the operation engine, and for the same
 * reason: a denylist has to know every field name a future writer might carry.
 */
function boundDetail(detail) {
  const out = {};
  let keys = 0;
  for (const [key, value] of Object.entries(detail || {})) {
    if (keys >= MAX_DETAIL_KEYS) break;
    if (value === null || typeof value === "boolean" || typeof value === "number") out[key] = value;
    else if (typeof value === "string") out[key] = value.slice(0, 200);
    else continue;
    keys += 1;
  }
  return out;
}

export function createProcessRunModel({ db = supabase, logger = defaultLogger } = {}) {
  /** Open a run. Idempotent on (processKey, runId). */
  async function begin({ processKey, runId, cadenceSeconds = null, detail = {} }) {
    if (!processKey || !runId) return { ok: false, code: "PROCESS_RUN_KEY_INVALID" };
    const { error } = await db.from(PROCESS_RUN_TABLE).upsert({
      process_key: processKey,
      run_id: String(runId),
      started_at: new Date().toISOString(),
      outcome: PROCESS_OUTCOME.RUNNING,
      cadence_seconds: cadenceSeconds,
      detail: boundDetail(detail),
      release_id: getDeployedVersion().short,
      retain_until: new Date(Date.now() + RETENTION_DAYS * 86_400_000).toISOString(),
    }, { onConflict: "process_key,run_id", ignoreDuplicates: true });
    if (error) {
      logger.error({ err: error, processKey, runId, context: "processRun" }, "process run open failed");
      return { ok: false, code: "PROCESS_RUN_WRITE_FAILED", reason: error.message };
    }
    return { ok: true, processKey, runId: String(runId) };
  }

  /** Close a run with its outcome. The `duration_ms` is computed, never trusted. */
  async function finish({ processKey, runId, outcome, rowsAffected = null, detail = {} }) {
    if (!Object.values(PROCESS_OUTCOME).includes(outcome) || outcome === PROCESS_OUTCOME.RUNNING) {
      return { ok: false, code: "PROCESS_RUN_OUTCOME_INVALID" };
    }
    const { data: existing } = await db.from(PROCESS_RUN_TABLE)
      .select("started_at, detail").eq("process_key", processKey).eq("run_id", String(runId)).maybeSingle();
    const finishedAt = new Date();
    const durationMs = existing?.started_at
      ? Math.max(0, finishedAt.getTime() - new Date(existing.started_at).getTime())
      : null;
    const { error } = await db.from(PROCESS_RUN_TABLE).update({
      finished_at: finishedAt.toISOString(),
      outcome,
      duration_ms: durationMs,
      rows_affected: rowsAffected === null || rowsAffected === undefined ? null : Math.max(0, Number(rowsAffected) || 0),
      detail: { ...(existing?.detail || {}), ...boundDetail(detail) },
    }).eq("process_key", processKey).eq("run_id", String(runId));
    if (error) {
      logger.error({ err: error, processKey, runId, context: "processRun" }, "process run close failed");
      return { ok: false, code: "PROCESS_RUN_WRITE_FAILED", reason: error.message };
    }
    return { ok: true, processKey, runId: String(runId), outcome, durationMs };
  }

  /**
   * Wrap a piece of work in a run record. The shape every writer should use.
   *
   * The evidence write NEVER changes the work's outcome: a failure inside is
   * re-thrown after being recorded, and a failure of the recording itself is
   * logged and swallowed.
   */
  async function record({ processKey, runId, cadenceSeconds = null, detail = {} }, work) {
    await begin({ processKey, runId, cadenceSeconds, detail });
    try {
      const result = await work();
      await finish({
        processKey, runId,
        outcome: PROCESS_OUTCOME.SUCCEEDED,
        rowsAffected: result?.rowsAffected ?? null,
        detail: result?.detail ?? {},
      });
      return result;
    } catch (error) {
      await finish({
        processKey, runId,
        outcome: PROCESS_OUTCOME.FAILED,
        // The error CLASS and a bounded message. Never a stack, never a payload.
        detail: { errorClass: error?.name || "Error", errorMessage: String(error?.message || error).slice(0, 200) },
      });
      throw error;
    }
  }

  /**
   * The collector's view: for each process, when it last ran, last SUCCEEDED,
   * and what it reported.
   *
   * §14: "Do not infer success merely from scheduler liveness." Last-run and
   * last-success are read as two separate rows precisely so a process that runs
   * every five minutes and fails every time reads as failing rather than alive.
   */
  async function summaries({ processKeys = null, since = null } = {}) {
    let query = db.from(PROCESS_RUN_TABLE)
      .select("process_key, run_id, started_at, finished_at, outcome, duration_ms, rows_affected, cadence_seconds, detail, release_id")
      .order("started_at", { ascending: false })
      .limit(500);
    if (processKeys?.length) query = query.in("process_key", processKeys);
    if (since) query = query.gte("started_at", since);
    const { data, error } = await query;
    if (error) {
      logger.error({ err: error, context: "processRun" }, "process run read failed");
      return { ok: false, code: "PROCESS_RUN_READ_FAILED", summaries: [] };
    }
    const byKey = new Map();
    for (const row of data || []) {
      const entry = byKey.get(row.process_key) || {
        processKey: row.process_key,
        lastRun: null, lastSuccess: null, lastFailure: null,
        cadenceSeconds: row.cadence_seconds ?? null,
        runs: 0, failures: 0,
      };
      entry.runs += 1;
      if (!entry.lastRun) entry.lastRun = row;
      if (row.outcome === PROCESS_OUTCOME.SUCCEEDED && !entry.lastSuccess) entry.lastSuccess = row;
      if (row.outcome === PROCESS_OUTCOME.FAILED) {
        entry.failures += 1;
        if (!entry.lastFailure) entry.lastFailure = row;
      }
      entry.cadenceSeconds = entry.cadenceSeconds ?? row.cadence_seconds ?? null;
      byKey.set(row.process_key, entry);
    }
    return { ok: true, summaries: [...byKey.values()] };
  }

  // #2956: called by the daily activity_retention job (it had no caller); answers how many runs it removed.
  async function pruneExpired({ now = new Date() } = {}) {
    const { data, error } = await db.from(PROCESS_RUN_TABLE).delete().lt("retain_until", new Date(now).toISOString()).select("run_id");
    if (error) logger.warn({ err: error, context: "processRun" }, "process run prune failed");
    return { ok: !error, runsDeleted: error ? 0 : (data || []).length };
  }

  return Object.freeze({ begin, finish, record, summaries, pruneExpired });
}

export const processRunModel = createProcessRunModel();
