// RORA CONTROL PLANE — Closure phase. THE THREE COLLECTORS PHASE 3 COULD NOT WRITE.
//
// Phase 3 declared 38 observation sources and implemented 35. The three it left
// alone all failed for the same reason: the thing to be observed wrote to a
// LOGGER and nowhere else, so there was nothing durable for a collector to read.
// The closure pass gave each one a durable store; these are the readers.
//
//     frontend.error_stream    ← platform_client_errors   (browser reports in)
//     retention.logs           ← platform_process_runs    (backend jobs record)
//     embed.worker_heartbeat   ← platform_process_runs    (the Python worker records)
//
// ─── THE ONE RULE THAT SHAPES ALL THREE ─────────────────────────────────────
//
// §14: "A healthy heartbeat means the worker process RAN, not that all jobs
// succeeded. Keep job success/error evidence separately."
//
// So `embedWorkerHeartbeatCollector` reports LIVENESS and says nothing about
// job outcomes, while the existing `embedJobsCollector` reports the queue and
// says nothing about liveness. Two observations of two facts, and an operator
// can tell "the worker is dead" from "the worker is alive and everything it
// touches fails" — which the job counts alone never could.

import { supabase } from "../../shared/db.js";
import { COLLECTION_MECHANISM, HEALTH_STATE, OBSERVATION_KIND } from "../../controlPlaneArch/observation.js";
import { observation } from "./helpers.js";
import { createProcessRunModel } from "../processRunModel.js";
import { createClientErrorModel } from "../clientErrorModel.js";

const RETENTION_PROCESS_PREFIX = "worker.retention_jobs";
const EMBED_PROCESS_KEY = "worker.embed";

/**
 * #2729: is there nothing for the embed worker to do? True only when both of its queues read as empty: no embedding
 * job `pending`/`locked` and no media screening job `pending`/`claimed`. A read error throws (the caller treats it as
 * "not idle").
 */
export async function embedQueuesIdle({ db = supabase } = {}) {
  const head = async (table, statuses) => {
    const { count, error } = await db.from(table).select("id", { count: "exact", head: true }).in("status", statuses);
    if (error) throw error;
    return Number(count ?? NaN);
  };
  const [embedding, media] = await Promise.all([
    head("verse_embedding_jobs", ["pending", "locked"]),
    head("moderation_media_jobs", ["pending", "claimed"]),
  ]);
  return embedding === 0 && media === 0;
}

/**
 * The five retention jobs and the cadence each one claims.
 *
 * Declared here rather than read from the rows, because a job that has NEVER
 * run has no row to read a cadence from — and "never ran" is exactly the state
 * this collector exists to make visible. Without the declaration, a job that
 * silently stopped being scheduled would simply disappear from the observation
 * rather than showing as `never_observed`.
 */
const RETENTION_JOBS = Object.freeze({
  seed_promotion: 300,
  impression_cleanup: 86_400,
  message_signal_cleanup: 86_400,
  taste_checkpoint_cleanup: 86_400,
  // REFINEMENT #2956: the activity tables and the diagnostic tripwires (the weekly `tripwire_cleanup` that never ran
  // is folded into this daily job).
  activity_retention: 86_400,
});

/** Three missed cadences before a process is stale. One late pass is not an outage. */
const STALENESS_MULTIPLIER = 3;

function ageSeconds(from, now) {
  if (!from) return null;
  return Math.max(0, Math.round((new Date(now).getTime() - new Date(from).getTime()) / 1000));
}

export const retentionJobsCollector = Object.freeze({
  collectorId: "retention.logs",
  targets: [{
    systemId: "worker.retention_jobs",
    sourceId: "retention.logs",
    mechanism: COLLECTION_MECHANISM.POLL,
  }],
  async collect({ now = new Date(), db = supabase } = {}) {
    const model = createProcessRunModel({ db });
    const keys = Object.keys(RETENTION_JOBS).map((job) => `${RETENTION_PROCESS_PREFIX}:${job}`);
    const { ok, summaries } = await model.summaries({ processKeys: keys });
    if (!ok) {
      throw Object.assign(new Error("process run evidence unreadable"), { code: "retention_evidence_read_failed" });
    }
    const byKey = new Map(summaries.map((entry) => [entry.processKey, entry]));

    const jobs = [];
    let worst = HEALTH_STATE.HEALTHY;
    for (const [job, cadence] of Object.entries(RETENTION_JOBS)) {
      const entry = byKey.get(`${RETENTION_PROCESS_PREFIX}:${job}`) || null;
      const lastRunAge = ageSeconds(entry?.lastRun?.started_at, now);
      const lastSuccessAge = ageSeconds(entry?.lastSuccess?.finished_at, now);
      const window = cadence * STALENESS_MULTIPLIER;

      // §14: "Do not infer success merely from scheduler liveness." The state
      // is derived from the last SUCCESS, not the last run — a job running
      // every five minutes and failing every time is unhealthy, not alive.
      // REFINEMENT #2956: a job whose LAST run failed is degraded at once (an earlier success does not hide it).
      const state = entry === null ? HEALTH_STATE.NEVER_OBSERVED
        : lastSuccessAge === null || entry.lastRun?.outcome === "failed" ? HEALTH_STATE.DEGRADED
          : lastSuccessAge > window ? HEALTH_STATE.STALE
            : HEALTH_STATE.HEALTHY;

      if (state === HEALTH_STATE.NEVER_OBSERVED && worst === HEALTH_STATE.HEALTHY) worst = HEALTH_STATE.NEVER_OBSERVED;
      if (state === HEALTH_STATE.STALE && worst !== HEALTH_STATE.DEGRADED) worst = HEALTH_STATE.STALE;
      if (state === HEALTH_STATE.DEGRADED) worst = HEALTH_STATE.DEGRADED;

      jobs.push({
        job,
        cadenceSeconds: cadence,
        state,
        lastRunAgeSeconds: lastRunAge,
        lastSuccessAgeSeconds: lastSuccessAge,
        lastFailureAt: entry?.lastFailure?.finished_at ?? null,
        lastDurationMs: entry?.lastRun?.duration_ms ?? null,
        // NULL and 0 are different answers, and the difference survives here:
        // null means the job does not report a count, 0 means it deleted nothing.
        lastRowsAffected: entry?.lastRun?.rows_affected ?? null,
        runsObserved: entry?.runs ?? 0,
        failuresObserved: entry?.failures ?? 0,
      });
    }

    return [observation({
      systemId: "worker.retention_jobs",
      sourceId: "retention.logs",
      mechanism: COLLECTION_MECHANISM.POLL,
      kind: OBSERVATION_KIND.LIVENESS,
      observedAt: now,
      value: { jobs, jobCount: jobs.length },
      healthImplication: worst,
      // The slowest job's window. A weekly cleanup must not make the whole
      // source read stale six days out of seven.
      freshnessSeconds: Math.max(...Object.values(RETENTION_JOBS)) * STALENESS_MULTIPLIER,
      detail: { rule: "health follows the last SUCCESS, never the last run" },
    })];
  },
});

export const embedWorkerHeartbeatCollector = Object.freeze({
  collectorId: "embed.worker_heartbeat",
  targets: [{
    systemId: "worker.embed",
    sourceId: "embed.worker_heartbeat",
    mechanism: COLLECTION_MECHANISM.HEARTBEAT,
  }],
  async collect({ now = new Date(), db = supabase, model = createProcessRunModel({ db }), queuesIdle = embedQueuesIdle } = {}) {
    const { ok, summaries } = await model.summaries({ processKeys: [EMBED_PROCESS_KEY] });
    if (!ok) {
      throw Object.assign(new Error("worker heartbeat unreadable"), { code: "embed_heartbeat_read_failed" });
    }
    const entry = summaries[0] || null;
    const lastRunAge = ageSeconds(entry?.lastRun?.started_at, now);

    // A batch is written per poll, and the poller sleeps a second between
    // them — but a batch can take up to 25 seconds and the worker may be
    // deployed with a longer interval. Five minutes is generous enough that a
    // busy worker is never called dead and tight enough that a stopped one is
    // noticed within a sweep or two.
    const window = 300;
    let state = entry === null ? HEALTH_STATE.NEVER_OBSERVED
      : lastRunAge > window ? HEALTH_STATE.STALE
        : HEALTH_STATE.HEALTHY;

    // #2729: the worker sleeps between requests (Railway App Sleeping) and the API wakes it when work arrives, so a
    // quiet night leaves its last batch hours old. With nothing queued for it, that is idle, not dead: it counts as
    // healthy, observed NOW (so the automation's evidence floor stays fresh and no "stale" anomaly is filed). Any
    // waiting job, or a queue that can't be read, keeps the old verdict: stale.
    let idle = false;
    if (state === HEALTH_STATE.STALE && await queuesIdle({ db }).catch(() => false) === true) {
      state = HEALTH_STATE.HEALTHY;
      idle = true;
    }

    return [observation({
      systemId: "worker.embed",
      sourceId: "embed.worker_heartbeat",
      mechanism: COLLECTION_MECHANISM.HEARTBEAT,
      kind: OBSERVATION_KIND.LIVENESS,
      observedAt: idle ? new Date(now) : entry?.lastRun?.started_at ? new Date(entry.lastRun.started_at) : now,
      value: {
        idleWithEmptyQueues: idle,
        lastRunAgeSeconds: lastRunAge,
        workerId: entry?.lastRun?.detail?.workerId ?? null,
        releaseId: entry?.lastRun?.release_id ?? null,
        lastBatchDurationMs: entry?.lastRun?.duration_ms ?? null,
        // Carried as CONTEXT, deliberately not as health. See the file header.
        lastBatchJobsDone: entry?.lastRun?.rows_affected ?? null,
        lastBatchErrors: entry?.lastRun?.detail?.errors ?? null,
      },
      healthImplication: state,
      freshnessSeconds: window,
      detail: {
        claim: "This reports that the worker PROCESS ran. It says nothing about whether the jobs in that batch succeeded — "
          + "that is `embed.job_counts`, read separately.",
        rule: "an idle worker (last batch older than the window) with both queues empty is healthy, observed now",
      },
    })];
  },
});

export const frontendErrorCollector = Object.freeze({
  collectorId: "frontend.error_stream",
  targets: [{
    systemId: "frontend.main",
    sourceId: "frontend.error_stream",
    mechanism: COLLECTION_MECHANISM.EVENT,
  }],
  async collect({ now = new Date(), db = supabase } = {}) {
    const model = createClientErrorModel({ db });
    const summary = await model.summary({ sinceMinutes: 60, limit: 50 });
    if (!summary.ok) {
      throw Object.assign(new Error("client error evidence unreadable"), { code: "client_error_read_failed" });
    }

    // ─── WHY "NO ERRORS" IS `unknown`, NOT `healthy` ─────────────────────
    //
    // An empty hour means either the frontend threw nothing, or nobody used
    // it, or the reporting is broken, or the release predates the intake.
    // Reporting `healthy` would make a silent frontend indistinguishable from
    // a working one — the exact category error Phase 3's six-state health
    // model exists to prevent. So an empty window is `unknown` and says why.
    const state = summary.occurrences === 0 ? HEALTH_STATE.UNKNOWN
      : summary.distinct >= 10 ? HEALTH_STATE.DEGRADED
        : HEALTH_STATE.HEALTHY;

    return [observation({
      systemId: "frontend.main",
      sourceId: "frontend.error_stream",
      mechanism: COLLECTION_MECHANISM.EVENT,
      kind: OBSERVATION_KIND.ERROR,
      observedAt: now,
      value: {
        windowMinutes: 60,
        distinctErrors: summary.distinct,
        occurrences: summary.occurrences,
        newestAt: summary.newestAt,
        top: summary.errors.slice(0, 5).map((row) => ({
          surface: row.surface,
          errorClass: row.error_class,
          occurrences: row.occurrences,
          releaseId: row.release_id,
        })),
      },
      healthImplication: state,
      freshnessSeconds: 3600,
      detail: state === HEALTH_STATE.UNKNOWN
        ? { reason: "no client error was reported in the last hour, which is not the same as none occurring" }
        : { rule: "ten or more DISTINCT errors in an hour is degraded; a single error repeating is one bug, not ten" },
    })];
  },
});
