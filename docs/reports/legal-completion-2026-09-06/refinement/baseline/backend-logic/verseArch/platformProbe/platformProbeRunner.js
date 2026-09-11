// COMMAND PANEL V2 — Phase 7.2 §3.3. WHO RUNS THE PROBES.
//
// The shape is the heartbeat's, deliberately: `setInterval`, `unref`,
// idempotent start/stop, wired in `server.js` beside the other schedulers,
// wrapped so a failure cannot affect request serving, plus a durable external
// entry point (`npm run probe:tick`). §3.3 names that precedent and there is no
// reason to invent a second scheduling story for the same kind of work.
//
// ─── SCOPE: PLATFORM-WIDE, NOT PER VERSE ────────────────────────────────────
//
// One cycle checks the four declared substrates ONCE, whatever the fleet is
// doing. The alternative was measured before it was rejected (§2.4): 51 active
// recipe instances at this cadence is 14,688 probe runs a day to answer four
// questions, and every one of those runs would be a row. This design pays
// 1,152 rows a day per writer and answers the same four questions.
//
// What that costs in honesty is stated where it is claimed rather than here: a
// green probe means the SHARED SUBSTRATE answered, not that this Verse's own
// path did, and `PROBE_CLAIM_TEXT` is the only sentence a surface may render
// for it.
//
// ─── THE HONEST LIMIT IT SHARES WITH THE HEARTBEAT ──────────────────────────
//
// An in-process timer cannot report anything while its own process is dead. It
// leaves a GAP instead, and a gap is real evidence here because `tick_at` is a
// floored slot — but the gap cannot be ATTRIBUTED. `scripts/runPlatformProbe.mjs`
// exists so an external prober can drive the same cycle from outside with no
// code change.

import { logger as defaultLogger } from "../../shared/logger.js";
import { platformProbeModel as defaultModel } from "./platformProbeModel.js";
import { runProbeCycle } from "./platformProbeTargets.js";
import {
  PROBE_CADENCE_SECONDS,
  PROBE_RETENTION_DAYS,
  buildProbeRow,
  resolveReleaseId,
  resolveWriterIdentity,
} from "./platformProbeContract.js";

export function createPlatformProbeRunner({
  model = defaultModel,
  logger = defaultLogger,
  cadenceSeconds = PROBE_CADENCE_SECONDS,
  retentionDays = PROBE_RETENTION_DAYS,
  now = () => new Date(),
  writerId = resolveWriterIdentity(),
  releaseId = resolveReleaseId(),
  runCycle = runProbeCycle,
  cycleOptions = {},
  // Injected so a test drives the timer rather than waiting five minutes on it.
  setRepeating = (fn, ms) => {
    const timer = setInterval(fn, ms);
    timer.unref?.();
    return timer;
  },
  clearRepeating = (timer) => clearInterval(timer),
} = {}) {
  let repeating = null;
  let running = false;
  let lastCycle = null;

  /**
   * Run every declared probe once and record what each one said.
   *
   * Never throws — a scheduler that throws is a scheduler that stops, and a
   * stopped prober is indistinguishable from a substrate that is fine, which is
   * the exact confusion this exists to remove.
   */
  async function cycleOnce({ at = now() } = {}) {
    // A cycle already in flight is not queued behind another. A slow substrate
    // must not build a backlog of runs that all land on the same slot and are
    // all deduplicated anyway.
    if (running) return { ok: true, skipped: true, reason: "cycle_in_progress" };
    running = true;
    try {
      const observations = await runCycle(cycleOptions);
      const written = [];
      for (const observation of observations) {
        const row = buildProbeRow({
          probeKey: observation.probeKey,
          outcome: observation.outcome,
          reason: observation.reason,
          latencyMs: observation.latencyMs,
          now: at,
          cadenceSeconds,
          retentionDays,
          writerId,
          releaseId,
        });
        if (!row) {
          logger.warn({ probeKey: observation.probeKey, outcome: observation.outcome },
            "Platform probe produced an unstorable observation");
          continue;
        }
        // Recorded one at a time on purpose: one substrate's write failing must
        // not discard the three observations that succeeded. A batch insert
        // makes four facts share one failure.
        const result = await model.recordObservation(row);
        written.push({ probeKey: row.probe_key, outcome: row.outcome, stored: result?.ok === true });
      }
      lastCycle = { ok: true, at: new Date(at).toISOString(), observations: written };
      return lastCycle;
    } catch (error) {
      logger.error({ err: error, context: "platformProbe.cycle" }, "Platform probe cycle threw");
      lastCycle = { ok: false, code: "PROBE_CYCLE_THREW" };
      return lastCycle;
    } finally {
      running = false;
    }
  }

  /**
   * Arm the cadence. Idempotent: starting twice does not double the cycles.
   *
   * One cycle fires immediately rather than waiting a full cadence, so a
   * restarted process does not leave a slot-shaped hole it could have filled —
   * and so the freshness contract holds across a deploy instead of going stale
   * for five minutes every release.
   */
  function start() {
    if (repeating) return stop;
    void cycleOnce();
    repeating = setRepeating(() => { void cycleOnce(); }, cadenceSeconds * 1000);
    logger.info({ cadenceSeconds, writerId, releaseId }, "Platform probe armed");
    return stop;
  }

  function stop() {
    if (repeating) clearRepeating(repeating);
    repeating = null;
  }

  return Object.freeze({
    start,
    stop,
    cycleOnce,
    isArmed: () => repeating != null,
    identity: () => ({ writerId, releaseId, cadenceSeconds, retentionDays }),
    lastCycle: () => lastCycle,
  });
}

export const platformProbeRunner = createPlatformProbeRunner();

/** The boot entry point. The caller wraps it so a runner failure can never affect request serving. */
export function startPlatformProbe() {
  return platformProbeRunner.start();
}
