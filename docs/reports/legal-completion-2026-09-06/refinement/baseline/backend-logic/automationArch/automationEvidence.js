// RORA CONTROL PLANE — Phase 5. THE EVIDENCE BUNDLE.
//
// One read of the world, shared by every policy evaluated in a sweep.
//
// ─── WHY IT IS GATHERED ONCE ────────────────────────────────────────────────
//
// If each policy fetched its own evidence, two policies evaluated seconds apart
// could see different facts and reach contradictory conclusions about the same
// incident — one pausing a scheduler because a system is unavailable while
// another leaves it running because by then it recovered. Gathering once makes
// a sweep a single consistent observation of the platform, and it makes the
// decision fingerprints comparable: same bundle, same conditions, same
// fingerprint, no second execution.
//
// ─── AND WHY `newestEvidenceAtMs` IS THE OLDEST OF THE NEWEST ───────────────
//
// §67 demands automation refuse to act on stale evidence. The freshness of a
// bundle is not the freshness of its most recent row — a single fresh
// observation from one collector does not make a half-hour-old health picture
// current. So the bundle reports the OLDEST of the per-source newest
// timestamps among the sources it actually relies on: the age of the least
// fresh thing the decision rests on. Being pessimistic here costs a delayed
// automatic action; being optimistic costs an action taken on a picture of the
// past.

import { logger } from "../shared/logger.js";
import { inspectEmbedJobQueue } from "../roraArch/services/portalOpsService.js";
import { observerModel } from "../observerArch/model.js";
import { buildHealthSnapshot, latestObservationPerSource } from "../observerArch/healthService.js";
import { supabase } from "../shared/db.js";
import { OPEN_STATES } from "../controlPlaneArch/runState.js";

const OBSERVATION_WINDOW = 400;

export async function gatherEvidence({
  model = observerModel,
  db = supabase,
  now = new Date(),
} = {}) {
  const nowMs = new Date(now).getTime();
  const notes = [];

  const [observations, anomalies] = await Promise.all([
    model.listObservations({ limit: OBSERVATION_WINDOW }).catch((error) => {
      notes.push("observations_unavailable");
      logger.warn({ err: error, context: "automation" }, "observation read failed while gathering automation evidence");
      return [];
    }),
    model.listAnomalies({ limit: 200 }).catch((error) => {
      notes.push("anomalies_unavailable");
      logger.warn({ err: error, context: "automation" }, "anomaly read failed while gathering automation evidence");
      return [];
    }),
  ]);

  const snapshot = buildHealthSnapshot({ observations, now });
  const healthBySystem = {};
  for (const entry of snapshot.systems) healthBySystem[entry.system.systemId] = entry.health;

  // The freshness floor: the oldest of the per-source newest observations,
  // ignoring sources that have never reported at all (they are absent from the
  // list entirely, and their systems already read `never_observed`, which no
  // condition treats as healthy).
  const latest = latestObservationPerSource(observations);
  const newestEvidenceAtMs = latest.length
    ? Math.min(...latest.map((entry) => new Date(entry.observedAt).getTime()))
    : null;
  if (newestEvidenceAtMs === null) notes.push("no_observation_has_ever_been_recorded");

  const [jobQueue, runs] = await Promise.all([
    inspectEmbedJobQueue({ sampleErrors: 3 }).catch(() => { notes.push("job_queue_unavailable"); return null; }),
    readRuns(db, nowMs).catch(() => { notes.push("run_ledger_unavailable"); return { recentRuns: null, openRuns: null }; }),
  ]);

  return {
    nowMs,
    generatedAt: new Date(nowMs).toISOString(),
    healthBySystem,
    healthSnapshot: snapshot,
    anomalies,
    jobQueue,
    recentRuns: runs.recentRuns,
    openRuns: runs.openRuns,
    newestEvidenceAtMs,
    evidenceRefs: [
      `observations:${observations.length}`,
      `anomalies:${anomalies.length}`,
      `health:${snapshot.generatedAt}`,
    ],
    // Named, so a decision record says which part of the world could not be
    // read rather than silently evaluating against a hole.
    unavailable: notes,
  };
}

async function readRuns(db, nowMs) {
  const since = new Date(nowMs - 24 * 3_600_000).toISOString();
  const { data, error } = await db.from("privileged_ops_runs")
    .select("id, operation_id, scope_ref, lifecycle_state, effect_state, started_at, actor_kind")
    .gte("started_at", since).order("started_at", { ascending: false }).limit(500);
  if (error) throw error;
  const recentRuns = data || [];
  return { recentRuns, openRuns: recentRuns.filter((run) => OPEN_STATES.has(run.lifecycle_state)) };
}
