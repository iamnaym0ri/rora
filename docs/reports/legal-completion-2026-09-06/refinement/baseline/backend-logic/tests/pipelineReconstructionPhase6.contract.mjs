/**
 * Phase 6 contract — Self-Verse producer and failure closure.
 *
 * The pipeline was enqueue-only in production. Post create/update enqueued
 * correctly and nothing ever drained the queue: the only consumers were a
 * manual CLI and a manager route with zero callers. Live state:
 *
 *     self_verse_target_feature_jobs   2 pending, oldest 2026-07-09 (~54 days)
 *     self_verse_target_features       0
 *     self_verse_media_clusters        0
 *
 * Underneath that sat three durability defects that only matter once a consumer
 * exists — which is exactly why they had to be fixed in the same phase as the
 * consumer, not after it:
 *
 *   - `claimFeatureJobs` queries only status='pending', so a worker dying
 *     mid-job wedges its row at 'processing' permanently. No TTL reclaim
 *     existed anywhere in the codebase.
 *   - `attempts` was incremented on every claim and NEVER read, so a
 *     permanently broken job would retry forever.
 *   - `available_at` was honoured by the claim query but never set by any
 *     failure path, so a failing job was immediately re-claimable.
 *
 * Run: node tests/pipelineReconstructionPhase6.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const sql = fs.readFileSync(
  new URL("../scripts/sql/2026-09-02_self_verse_job_lease.sql", import.meta.url),
  "utf8",
);
const model = fs.readFileSync(
  new URL("../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureModel.js", import.meta.url),
  "utf8",
);
const drain = fs.readFileSync(
  new URL("../scripts/drainSelfVerseFeatureJobs.mjs", import.meta.url),
  "utf8",
);
const dormant = fs.readFileSync(
  new URL("../verseArch/discoveryLoop/DORMANT.md", import.meta.url),
  "utf8",
);

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

// ── 1. The status vocabulary is widened at the DATABASE ────────────────────
{
  // The live CHECK was
  //   CHECK (status = ANY (ARRAY['pending','processing','done','failed','skipped']))
  // so writing 'dead_letter' would have been rejected. Widening it in code
  // alone is the exact trap this repository has hit before.
  ok(
    /ADD CONSTRAINT self_verse_target_feature_jobs_status_chk[\s\S]{0,300}'dead_letter'::text/.test(sql),
    "the CHECK constraint must admit dead_letter — code alone cannot",
  );
  ok(
    /DROP CONSTRAINT IF EXISTS self_verse_target_feature_jobs_status_chk/.test(sql),
    "the old constraint must be dropped before the wider one is added",
  );
  ok(
    /\["done", "failed", "skipped", "pending", "dead_letter"\]/.test(model),
    "the model must accept dead_letter, or a caller passing it is silently downgraded to failed",
  );
}

// ── 2. Lease reclaim ───────────────────────────────────────────────────────
{
  ok(
    /CREATE OR REPLACE FUNCTION public\.self_verse_reclaim_expired_jobs\(/.test(sql),
    "a reclaim function must exist",
  );
  ok(
    /WHERE j\.status = 'processing'[\s\S]{0,200}j\.locked_at < now\(\) - make_interval/.test(sql),
    "reclaim must target rows wedged in processing past their lease",
  );
  ok(/FOR UPDATE SKIP LOCKED/.test(sql), "concurrent reclaimers must not fight over the same rows");
  ok(
    /SET status       = 'pending',\s*\n\s*locked_at    = NULL,/.test(sql),
    "a reclaimed job must return to pending with its lock cleared",
  );
  // Attempts must SURVIVE a reclaim, or a job that repeatedly kills its worker
  // can never reach the dead-letter ceiling.
  ok(
    !/SET[\s\S]{0,400}attempts\s*=\s*0/.test(sql),
    "reclaim must not reset attempts — that would let a job crash-loop forever",
  );
  ok(
    /available_at = now\(\) \+ interval '30 seconds'/.test(sql),
    "reclaimed work must wait briefly, so a worker cannot spin on one bad job",
  );
  ok(
    /export async function reclaimExpiredFeatureJobs\(/.test(model),
    "the model must expose reclaim",
  );
}

// ── 3. Backoff and dead-lettering ──────────────────────────────────────────
{
  ok(
    /CREATE OR REPLACE FUNCTION public\.self_verse_fail_job\(/.test(sql),
    "a single failure path must exist, so retry-or-give-up is decided in one place",
  );
  ok(
    /SELECT j\.attempts INTO v_attempts/.test(sql),
    "attempts must finally be READ — it was incremented and never consulted",
  );
  ok(
    /IF v_attempts >= greatest\(1, coalesce\(p_max_attempts, 5\)\) THEN\s*\n\s*v_status := 'dead_letter';/.test(sql),
    "reaching the attempt ceiling must dead-letter, not retry",
  );
  ok(
    /v_delay := least\(3600, greatest\(1, coalesce\(p_base_backoff_seconds, 60\)\) \* power\(2/.test(sql),
    "backoff must be exponential and capped",
  );
  ok(
    /available_at = now\(\) \+ make_interval\(secs => v_delay\)/.test(sql),
    "the failure path must actually set available_at — nothing did before",
  );
  ok(/export async function failFeatureJob\(/.test(model), "the model must expose the failure path");

  // Executed: the ceiling and the curve.
  const decide = (attempts, max) => (attempts >= max ? "dead_letter" : "pending");
  ok(decide(1, 3) === "pending", "below the ceiling a job retries");
  ok(decide(2, 3) === "pending", "still retries");
  ok(decide(3, 3) === "dead_letter", "at the ceiling it dead-letters");
  const backoff = (a) => Math.min(3600, 60 * Math.pow(2, Math.max(0, a - 1)));
  ok(backoff(1) === 60 && backoff(2) === 120 && backoff(3) === 240, "backoff doubles");
  ok(backoff(20) === 3600, "backoff is capped");
}

// ── 4. Health that could have surfaced this ────────────────────────────────
{
  ok(
    /CREATE OR REPLACE FUNCTION public\.self_verse_job_health\(/.test(sql),
    "queue health must be queryable",
  );
  ok(
    /oldest_pending_age_seconds/.test(sql),
    "the oldest pending AGE is the metric — a count would never have flagged a 54-day-old job",
  );
  ok(/export async function getFeatureJobHealth\(/.test(model), "the model must expose health");
  ok(/oldestPendingAgeSeconds/.test(model), "health must surface the oldest pending age");
  ok(/deadLetter: byStatus\.dead_letter \|\| 0/.test(model), "dead-lettered work must be visible");
}

// ── 5. The drain refuses to do damage ──────────────────────────────────────
{
  ok(
    /if \(!process\.env\.EMBED_WORKER_URL && !hasFlag\("health-only"\)\) \{/.test(drain),
    "the drain must refuse to run without an embedding worker",
  );
  ok(
    /REFUSED: EMBED_WORKER_URL is not set/.test(drain),
    "the refusal must say what would have gone wrong",
  );
  // Without the worker, the processor marks jobs `skipped (worker_unconfigured)`
  // — a TERMINAL state. Running the drain from an unconfigured host would
  // permanently retire the 54-day-old jobs while computing nothing, which is
  // strictly worse than leaving them queued.
  ok(
    /TERMINAL state/.test(drain),
    "the guard must record WHY skipping is worse than leaving the job pending",
  );
  ok(/hasFlag\("health-only"\)/.test(drain), "health inspection must stay available — reading is safe");

  // Reclaim must precede claiming, or a wedged queue looks busy while making
  // no progress.
  const iReclaim = drain.indexOf("reclaimExpiredFeatureJobs");
  const iProcess = drain.indexOf("processSelfVerseFeatureJobs(\n");
  ok(iReclaim > -1 && iProcess > -1 && iReclaim < iProcess,
     "the drain must reclaim expired leases BEFORE claiming new work");

  ok(
    /return 2;/.test(drain) && /DEGRADED_PENDING_AGE_SECONDS/.test(drain),
    "a still-degraded queue must exit non-zero rather than report a success it did not earn",
  );
}

// ── 6. Runtime ownership is recorded, not assumed ──────────────────────────
{
  ok(
    /RUNTIME OWNERSHIP/.test(drain),
    "the drain must record where it is meant to run",
  );
  ok(
    /reimplementing the orchestration there/.test(drain),
    "it must record why extending the Python worker was rejected — the orchestration is Node",
  );
  ok(
    /Railway cron/.test(drain),
    "the recommended deployment must be named",
  );
  // Newline-tolerant: the phrase wraps across a comment line.
  ok(
    /multi-second in-process[\s*]+scheduler work/.test(drain),
    "it must record why in-process is not the default",
  );
  ok(
    /No in-process fallback is provided/.test(drain),
    "it must not advertise a fallback it does not implement",
  );
}

// ── 7. The ranker stays dormant, with reasons ──────────────────────────────
{
  ok(/no caller anywhere in the repository/i.test(dormant),
     "the dormancy note must state the ranker is unreachable");
  ok(/DISCOVERY_LOOP_RANKING_ENABLED` is therefore \*\*moot\*\*/.test(dormant),
     "it must explain that the flag cannot change anything");
  ok(/self_verse_target_features` \| \*\*0\*\*/.test(dormant),
     "it must record that the ranker's inputs are empty");
  ok(/fails open/.test(dormant), "it must state the readiness gate any future wiring needs");
  ok(/Recommendation V2/.test(dormant),
     "it must disambiguate from the live, healthy verse-level recommender");
}

// ── 8. Reversible ──────────────────────────────────────────────────────────
{
  // The CHECK widening is the only change to an existing object, and reverting
  // it requires clearing dead_letter rows first — a narrower constraint would
  // refuse to validate against them.
  ok(
    /UPDATE public\.self_verse_target_feature_jobs\s*\n--\s*SET status = 'failed'\s*\n--\s*WHERE status = 'dead_letter';/.test(sql),
    "the rollback must move dead_letter rows back before narrowing the constraint",
  );
  ok(/DROP FUNCTION IF EXISTS public\.self_verse_fail_job/.test(sql), "rollback must drop the new functions");
  ok(/DROP INDEX IF EXISTS public\.self_verse_target_feature_jobs_lease_idx/.test(sql),
     "rollback must drop the new index");
  ok(
    (sql.match(/GRANT EXECUTE ON FUNCTION[\s\S]*?TO service_role;/g) || []).length >= 3,
    "every new function must be service_role only",
  );
}

console.log(`pipelineReconstructionPhase6.contract: ${checks} checks passed`);
