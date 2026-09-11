// COMMAND PANEL V2 — Phase 5b.1. What actually runs the moderation service.
//
// 5b built the runner as a function and left it uninvoked; a bound Verse was
// reviewed only when something called `runOnce` by hand. This is that something.
//
// ─── WHY NOT TRAFFIC-DRIVEN, WHICH IS PHASE 3'S PRECEDENT ──────────────────
//
// Phase 3's retention prune runs at most once per process-day off ordinary
// request traffic, and 5b hung `pruneServiceResults` beside it. That shape is
// right for RETENTION — a prune deletes old rows, and a Verse with no traffic
// has little to delete, so being late costs nothing.
//
// IT IS WRONG FOR MODERATION, and the failure is specific rather than
// theoretical: content is created by an ACTION, and the review has to follow the
// action. An owner who publishes something and then closes the tab generates
// exactly the request that creates the content and then no more. A
// traffic-driven reviewer would have reviewed the PREVIOUS item and would never
// reach the last one — and the quietest Verses are precisely where a single bad
// post sits longest with nobody looking at it.
//
// ─── SO THE TRIGGER IS THE CONTENT EVENT ITSELF ────────────────────────────
//
// The emitter fires at the canonical writer, so "this Verse just produced
// something" is known at the exact moment it becomes true — a far better signal
// than "someone made a request". A Verse is scheduled when it emits, and a Verse
// that emits nothing needs no review, which is the correct answer rather than a
// missed one.
//
// THE DEBOUNCE IS COUPLED TO THE OUTLET, DELIBERATELY. Two floors govern it:
//
//   * the hydrant serves nothing newer than `now − safetyLagMs` (5,000 ms), so
//     a pull fired immediately after a write returns `empty` — the live smoke in
//     5b §I3 demonstrated exactly that;
//   * the `content` class declares `minPullIntervalMs` 10,000, so a tighter loop
//     is throttled by the hydrant anyway.
//
// The delay is therefore above both, and it is derived from them rather than
// guessed at, so a change to either surfaces here instead of silently producing
// a scheduler that only ever pulls empty batches. A burst of writes collapses
// into ONE pass, because the timer is keyed per Verse and re-arming is a no-op.
//
// ─── AND A SWEEP, BECAUSE AN IN-PROCESS TIMER IS NOT DURABLE ───────────────
//
// A restart between an emission and its timer loses that pass. The events are
// not lost — they are rows, and the cursor did not move — but nothing would come
// back for them until the Verse produced something else. `sweepBoundVerses`
// walks every active binding and reviews each one, and it is exposed as an
// explicit entry point (`npm run review:moderation`) in the same spirit as
// `cleanup:operationalTelemetry`. 5a built the `(service_key, state)` index for
// exactly this walk.

import { logger as defaultLogger } from "../../shared/logger.js";
import { supabase } from "../../shared/db.js";
import {
  DATA_CLASS_DESCRIPTORS,
  DATA_CLASS,
  DEFAULT_SAFETY_LAG_MS,
} from "../serviceOutlet/serviceOutletContract.js";
import { onContentEventEmitted } from "../operationalTelemetry/contentEventEmitter.js";
import { moderationServiceRunner as defaultRunner } from "./moderationServiceRunner.js";
import { MODERATION_SERVICE_KEY } from "./moderationServiceDeclaration.js";
import { PAUSABLE_SCHEDULER, isSchedulerPaused } from "../../roraArch/contracts/schedulerPause.js";

// Derived, not chosen: above the safety horizon AND above the class's own
// minimum pull interval, with a margin. A pull inside either is wasted work.
export const REVIEW_DEBOUNCE_MS = Math.max(
  DEFAULT_SAFETY_LAG_MS,
  DATA_CLASS_DESCRIPTORS[DATA_CLASS.CONTENT].defaultMinPullIntervalMs,
) + 5_000;

export function createModerationReviewScheduler({
  runner = defaultRunner,
  db = supabase,
  logger = defaultLogger,
  debounceMs = REVIEW_DEBOUNCE_MS,
  // Injected so a test drives the timer rather than waiting on one.
  setTimer = (fn, ms) => {
    const timer = setTimeout(fn, ms);
    timer.unref?.();
    return timer;
  },
  clearTimer = (timer) => clearTimeout(timer),
} = {}) {
  const pending = new Map();
  let unsubscribe = null;

  async function review(verseId) {
    try {
      // PHASE 4 — the durable operator pause.
      //
      // Checked HERE rather than in `schedule()` so a pass already debounced
      // and about to run is still stopped, and so the check costs one settings
      // read per pass rather than one per content write. `isSchedulerPaused`
      // fails OPEN: an unreachable settings row leaves moderation running,
      // because a config blip must not become a moderation outage.
      if (await isSchedulerPaused(PAUSABLE_SCHEDULER.MODERATION_REVIEW)) {
        logger.debug({ verseId }, "Moderation review pass skipped — scheduler is paused by an operator");
        return { ok: false, reason: "scheduler_paused" };
      }
      const result = await runner.runOnce({ verseId });
      // A Verse that is not bound refuses the pull by name. That is the
      // CORRECT filter and the reason nothing checks the binding before
      // scheduling: checking would be a database read on every content write,
      // while this is one refused pull per debounce window per Verse.
      if (!result?.ok) {
        logger.debug({ verseId, reason: result?.reason }, "Moderation review pass did not run");
        return result;
      }
      if (result.reviewed > 0 || result.tally?.filed > 0) {
        logger.info({
          verseId, reviewed: result.reviewed, filed: result.tally?.filed,
          awaiting: result.awaiting, classifier: result.classifierState,
        }, "Moderation review pass completed");
      }
      // The batch is capped, so a Verse that produced more than one batch is
      // scheduled again rather than being left mid-stream until it next writes.
      if (result.moreAvailable === true) schedule(verseId);
      return result;
    } catch (error) {
      logger.error({ err: error, verseId }, "Moderation review pass threw");
      return { ok: false, reason: "review_threw" };
    }
  }

  /** Arm one debounced pass for a Verse. Re-arming inside the window is a no-op. */
  function schedule(verseId) {
    const id = Number(verseId);
    if (!Number.isFinite(id) || id <= 0) return false;
    if (pending.has(id)) return false;
    const timer = setTimer(() => {
      pending.delete(id);
      void review(id);
    }, debounceMs);
    pending.set(id, timer);
    return true;
  }

  /**
   * Start listening. Returns a stop function, and starting twice is a no-op
   * rather than two listeners — a doubled listener would double every pass.
   */
  function start() {
    if (unsubscribe) return stop;
    unsubscribe = onContentEventEmitted(({ verseId }) => schedule(verseId));
    logger.info({ debounceMs }, "Moderation review scheduler listening for content events");
    return stop;
  }

  function stop() {
    if (unsubscribe) unsubscribe();
    unsubscribe = null;
    for (const timer of pending.values()) clearTimer(timer);
    pending.clear();
  }

  /**
   * Review every Verse currently bound to the moderation service.
   *
   * The durable half of the design: an in-process timer does not survive a
   * restart, and this does. Sequential on purpose — each Verse's pull is rate
   * limited by the hydrant anyway, and a parallel sweep would just collect
   * throttles.
   */
  async function sweepBoundVerses({ limit = 500 } = {}) {
    const { data, error } = await db
      .from("verse_service_bindings")
      .select("verse_id")
      .eq("service_key", MODERATION_SERVICE_KEY)
      .eq("state", "active")
      .order("verse_id", { ascending: true })
      .limit(limit);
    if (error) {
      logger.error({ err: error }, "Moderation sweep could not list bound Verses");
      return { ok: false, code: "binding_list_failed", reviewed: 0 };
    }
    const verses = Array.isArray(data) ? data : [];
    let passes = 0;
    let reviewed = 0;
    let filed = 0;
    for (const row of verses) {
      const result = await review(Number(row.verse_id));
      passes += 1;
      reviewed += Number(result?.reviewed || 0);
      filed += Number(result?.tally?.filed || 0);
    }
    return { ok: true, bound: verses.length, passes, reviewed, filed };
  }

  return Object.freeze({
    start,
    stop,
    schedule,
    review,
    sweepBoundVerses,
    pendingCount: () => pending.size,
    // Phase 3 resident-observer seam. This says only that the event listener is
    // armed; it deliberately does not claim that a moderation pass succeeded.
    isArmed: () => unsubscribe != null,
  });
}

export const moderationReviewScheduler = createModerationReviewScheduler();

/**
 * The boot entry point. Wrapped by the caller so a scheduler failure can never
 * affect request serving, exactly as `startVariantLayerWorkers` is.
 */
export function startModerationReviewScheduler() {
  return moderationReviewScheduler.start();
}
