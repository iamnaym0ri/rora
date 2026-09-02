#!/usr/bin/env node
/**
 * Self-Verse feature queue drain — the production consumer.
 *
 * Phase 6 of the Aesthetic + Self-Verse data pipeline reconstruction.
 *
 * WHY THIS EXISTS
 *
 * The Self-Verse feature pipeline is enqueue-only in production. Post
 * create/update enqueues correctly, and then nothing drains the queue: the only
 * consumers were a manual CLI and a manager route with ZERO callers anywhere in
 * the repository. Live state at the time of writing:
 *
 *     self_verse_target_feature_jobs   2 pending, oldest 2026-07-09 (~54 days)
 *     self_verse_target_features       0
 *     self_verse_media_clusters        0
 *
 * `scripts/processSelfVerseFeatureJobs.js` remains as the ad-hoc operator tool.
 * This is its scheduled sibling, and it differs in the three ways a scheduled
 * drain has to:
 *
 *   1. It RECLAIMS expired leases before claiming new work. Without that, a
 *      worker that dies mid-job wedges its row at 'processing' forever —
 *      `claimFeatureJobs` only ever queries 'pending'.
 *   2. It reports queue HEALTH, including the oldest pending age. That is the
 *      number that would have surfaced this whole problem: a 54-day-old pending
 *      job is invisible to any count-based check.
 *   3. It exits non-zero on a degraded queue, so a scheduler can alert rather
 *      than log a success it did not earn.
 *
 * RUNTIME OWNERSHIP
 *
 * This runs as an isolated process, NOT inside the API server. The plan's
 * original preference was to extend the `adorable-analysis` worker, but that
 * turned out not to fit: the orchestration is Node — it reads Supabase and
 * calls the worker's stateless /embed endpoints — so hosting it in the Python
 * worker would mean reimplementing the orchestration there.
 *
 * Isolation still matters, because this does real network, embedding and write
 * work, and this program has already observed multi-second in-process
 * scheduler work inside the process serving HTTP traffic. The deployment is
 * therefore a Railway cron running this file.
 *
 * No in-process fallback is provided. Adding one would put embedding and write
 * work back on the event loop that serves requests, which is the failure mode
 * this phase is avoiding — and an unused fallback is a thing that gets switched
 * on later by someone who does not know why it was optional.
 *
 * Usage:
 *     node scripts/drainSelfVerseFeatureJobs.mjs
 *     node scripts/drainSelfVerseFeatureJobs.mjs --limit 25 --verse 42
 *     node scripts/drainSelfVerseFeatureJobs.mjs --health-only
 *
 * Exit: 0 drained (or nothing to do), 1 setup failure, 2 queue degraded.
 */

import "dotenv/config";
import { processSelfVerseFeatureJobs } from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js";
import * as featureModel from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureModel.js";
import * as embeddingAdapter from "../verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js";
import { logger } from "../shared/logger.js";

function arg(name, fallback = null) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] != null ? process.argv[i + 1] : fallback;
}
const hasFlag = (name) => process.argv.includes(`--${name}`);

const verseId = arg("verse") != null ? Number(arg("verse")) : null;
const limit = Math.min(Math.max(1, Number(arg("limit", "25")) || 25), 100);
const leaseSeconds = Math.max(60, Number(arg("lease", "900")) || 900);

/** A pending job older than this is a stalled queue, not a busy one. */
const DEGRADED_PENDING_AGE_SECONDS = Number(process.env.SELF_VERSE_DRAIN_DEGRADED_AGE_S || 3600);

const deps = {
  model: featureModel,
  adapter: embeddingAdapter,
  getModerationState: async (subjectType, subjectId) => {
    const repoMod = await import("../moderationArch/moderation/repository.js");
    return repoMod.getSubjectState(subjectType, subjectId);
  },
};

async function main() {
  // REFUSE to drain without an embedding worker.
  //
  // The processor marks jobs `skipped (worker_unconfigured)` when
  // EMBED_WORKER_URL is absent. That is honest inside the processor — it does
  // not fake an embedding — but it is a TERMINAL state, so running this drain
  // from a host without the worker would permanently retire jobs that should
  // still be pending. The 54-day-old jobs would then look resolved while no
  // feature had ever been computed, which is worse than leaving them queued.
  //
  // Health inspection stays available, because reading is always safe.
  if (!process.env.EMBED_WORKER_URL && !hasFlag("health-only")) {
    logger.error(
      { context: "drainSelfVerseFeatureJobs.refused" },
      "EMBED_WORKER_URL is not configured; refusing to drain because jobs would be marked skipped without ever being embedded. Run --health-only, or run this where the worker is configured.",
    );
    console.error(
      "REFUSED: EMBED_WORKER_URL is not set. Draining here would mark jobs 'skipped' " +
      "without embedding them. Use --health-only to inspect, or run this on a host " +
      "where the embedding worker is configured.",
    );
    return 1;
  }

  const before = await featureModel.getFeatureJobHealth({ verseId });
  if (!before.ok) {
    logger.error({ context: "drainSelfVerseFeatureJobs", code: before.code }, "Queue health unavailable");
    return 1;
  }

  if (hasFlag("health-only")) {
    console.log(JSON.stringify(before, null, 2));
    return before.oldestPendingAgeSeconds > DEGRADED_PENDING_AGE_SECONDS ? 2 : 0;
  }

  // Reclaim BEFORE claiming. A wedged row is invisible to the claim query, so
  // without this step a queue can look busy while making no progress at all.
  const reclaim = await featureModel.reclaimExpiredFeatureJobs({ leaseSeconds, limit });
  if (reclaim.ok && reclaim.reclaimed.length) {
    logger.warn(
      { context: "drainSelfVerseFeatureJobs.reclaim", count: reclaim.reclaimed.length, leaseSeconds },
      "Reclaimed expired job leases — a worker died mid-job",
    );
  }

  const result = await processSelfVerseFeatureJobs(
    { verseId, recipeKey: null, limit, lockedBy: `drain-${process.pid}` },
    deps,
  );

  const after = await featureModel.getFeatureJobHealth({ verseId });

  const summary = {
    reclaimed: reclaim.ok ? reclaim.reclaimed.length : 0,
    processed: result?.processed ?? result?.claimed ?? 0,
    before: { pending: before.pending, processing: before.processing, deadLetter: before.deadLetter },
    after: after.ok
      ? { pending: after.pending, processing: after.processing, deadLetter: after.deadLetter }
      : null,
    oldestPendingAgeSeconds: after.ok ? Math.round(after.oldestPendingAgeSeconds) : null,
    result,
  };

  logger.info({ context: "drainSelfVerseFeatureJobs", ...summary }, "Self-Verse feature drain complete");
  console.log(JSON.stringify(summary, null, 2));

  // A queue that still holds work older than the threshold has not recovered,
  // even though this run "succeeded". Saying so is the difference between a
  // drain that works and a drain that reports that it works.
  if (after.ok && after.oldestPendingAgeSeconds > DEGRADED_PENDING_AGE_SECONDS) {
    logger.warn(
      {
        context: "drainSelfVerseFeatureJobs.degraded",
        oldestPendingAgeSeconds: Math.round(after.oldestPendingAgeSeconds),
        threshold: DEGRADED_PENDING_AGE_SECONDS,
      },
      "Queue still holds work older than the degraded threshold",
    );
    return 2;
  }
  return 0;
}

try {
  process.exit(await main());
} catch (err) {
  logger.error({ err, context: "drainSelfVerseFeatureJobs" }, "Self-Verse feature drain failed");
  process.exit(1);
}
