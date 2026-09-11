// COMMAND PANEL V2 — Phase 5d. What runs the interpretation layer.
//
// ─── NOT EVENT-DRIVEN, AND WHY ──────────────────────────────────────────────
//
// Moderation is triggered by the content event, because a review must follow
// the action and a quiet Verse would otherwise never be reviewed. Nothing of
// the kind applies here. The `rollups` class serves CLOSED buckets that settle
// for a day, so the newest thing this service can ever be served is a day old,
// and the unit of every statement is a complete day inside a complete week. At
// most one new complete day arrives per day. Running more often buys nothing
// but throttles; running less often loses the daily coverage attestation that
// the baseline logic relies on to tell a quiet day from an unobserved one.
//
// ─── SO: ONCE A DAY, PLUS ONCE AT BOOT, PLUS AN EXPLICIT SWEEP ──────────────
//
//   * an in-process interval sweeps every active binding once a day;
//   * one sweep runs shortly after boot, so a restart does not skip a day's
//     attestation;
//   * `npm run interpret:analytics` is the durable entry point, in the same
//     spirit as `cleanup:operationalTelemetry` and `review:moderation`.
//
// Per Verse, a sweep drains the tap: it loops `runOnce` until the service is
// caught up, honouring the hydrant's throttle (the class's minimum pull
// interval) rather than fighting it, and bounded so a first attach on a busy
// Verse cannot run away. Sequential across Verses, because each Verse's pulls
// are rate-limited anyway and a parallel sweep would only collect throttles.

import { logger as defaultLogger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import { interpretationServiceRunner as defaultRunner, RUN_STATE } from "./interpretationServiceRunner.js";
import { INTERPRETATION_SERVICE_KEY } from "./interpretationServiceDeclaration.js";
import { PAUSABLE_SCHEDULER, isSchedulerPaused } from "../../roraArch/contracts/schedulerPause.js";

export const SWEEP_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const BOOT_DELAY_MS = 2 * 60 * 1000;
/** Pulls per Verse per sweep. 400 days of a busy Verse is ~100 batches; this is twice that. */
export const MAX_PULLS_PER_VERSE = 200;
const RETRY_FLOOR_MS = 250;

const defaultSleep = (ms) => new Promise((resolveSleep) => {
  const timer = setTimeout(resolveSleep, ms);
  timer.unref?.();
});

export function createInterpretationScheduler({
  runner = defaultRunner,
  db = supabase,
  logger = defaultLogger,
  intervalMs = SWEEP_INTERVAL_MS,
  bootDelayMs = BOOT_DELAY_MS,
  maxPullsPerVerse = MAX_PULLS_PER_VERSE,
  sleep = defaultSleep,
  // Injected so a test drives the timers rather than waiting on them.
  setTimer = (fn, ms) => {
    const timer = setTimeout(fn, ms);
    timer.unref?.();
    return timer;
  },
  clearTimer = (timer) => clearTimeout(timer),
  setRepeating = (fn, ms) => {
    const timer = setInterval(fn, ms);
    timer.unref?.();
    return timer;
  },
  clearRepeating = (timer) => clearInterval(timer),
} = {}) {
  let bootTimer = null;
  let repeating = null;
  let sweeping = false;

  /** Drain one Verse's tap and interpret it. Never throws. */
  async function interpretVerse(verseId) {
    let last = null;
    for (let pulls = 0; pulls < maxPullsPerVerse; pulls += 1) {
      let result;
      try {
        result = await runner.runOnce({ verseId });
      } catch (error) {
        logger.error({ err: error, verseId }, "Interpretation pass threw");
        return { ok: false, state: RUN_STATE.FAILED, reason: "interpretation_threw", pulls };
      }
      last = result;
      if (!result?.ok) {
        // A Verse that is not bound refuses by name; so does a paused one. That
        // is the correct filter, at one refused pull per sweep per Verse.
        logger.debug({ verseId, reason: result?.reason, state: result?.state }, "Interpretation pass did not run");
        return { ...result, pulls: pulls + 1 };
      }
      if (result.state === RUN_STATE.THROTTLED) {
        await sleep(Math.max(RETRY_FLOOR_MS, Number(result.retryAfterMs) || 0));
        continue;
      }
      if (result.state === RUN_STATE.CATCHING_UP) continue;
      if (result.state === RUN_STATE.INTERPRETED) {
        logger.info({
          verseId, status: result.status, statements: result.statements?.length ?? 0,
          historyDays: result.historyDays, computedThrough: result.computedThrough,
        }, "Interpretation pass completed");
      }
      return { ...result, pulls: pulls + 1 };
    }
    logger.warn({ verseId, maxPullsPerVerse }, "Interpretation pass exhausted its pull budget before catching up");
    return { ...(last || { ok: true }), state: last?.state ?? RUN_STATE.CATCHING_UP, pullBudgetExhausted: true, pulls: maxPullsPerVerse };
  }

  /** Interpret every Verse currently bound to the service. The durable half of the design. */
  async function sweepBoundVerses({ limit = 500 } = {}) {
    if (sweeping) return { ok: true, skipped: true, reason: "sweep_in_progress" };
    // PHASE 4 — the durable operator pause. Same contract as the moderation
    // scheduler: one settings read per sweep, fails open, and a sweep already
    // in flight is not interrupted.
    if (await isSchedulerPaused(PAUSABLE_SCHEDULER.INTERPRETATION)) {
      return { ok: false, skipped: true, reason: "scheduler_paused" };
    }
    sweeping = true;
    try {
      const { data, error } = await db
        .from("verse_service_bindings")
        .select("verse_id")
        .eq("service_key", INTERPRETATION_SERVICE_KEY)
        .eq("state", "active")
        .order("verse_id", { ascending: true })
        .limit(limit);
      if (error) {
        logger.error({ err: error }, "Interpretation sweep could not list bound Verses");
        return { ok: false, code: "binding_list_failed", bound: 0, passes: 0 };
      }
      const verses = Array.isArray(data) ? data : [];
      let passes = 0;
      let interpreted = 0;
      let withStatements = 0;
      for (const row of verses) {
        const result = await interpretVerse(Number(row.verse_id));
        passes += 1;
        if (result?.state === RUN_STATE.INTERPRETED) {
          interpreted += 1;
          if ((result.statements?.length ?? 0) > 0) withStatements += 1;
        }
      }
      return { ok: true, bound: verses.length, passes, interpreted, withStatements };
    } finally {
      sweeping = false;
    }
  }

  /** Start the daily cadence. Idempotent: starting twice does not double the sweeps. */
  function start() {
    if (repeating) return stop;
    bootTimer = setTimer(() => {
      bootTimer = null;
      void sweepBoundVerses();
    }, bootDelayMs);
    repeating = setRepeating(() => { void sweepBoundVerses(); }, intervalMs);
    logger.info({ intervalMs, bootDelayMs }, "Interpretation scheduler armed");
    return stop;
  }

  function stop() {
    if (bootTimer) clearTimer(bootTimer);
    if (repeating) clearRepeating(repeating);
    bootTimer = null;
    repeating = null;
  }

  return Object.freeze({
    start, stop, interpretVerse, sweepBoundVerses,
    isArmed: () => repeating != null,
  });
}

export const interpretationScheduler = createInterpretationScheduler();

/** The boot entry point. The caller wraps it so a scheduler failure can never affect request serving. */
export function startInterpretationScheduler() {
  return interpretationScheduler.start();
}
