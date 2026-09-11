// RORA CONTROL PLANE — Phase 5. WHAT RUNS THE AUTOMATION CYCLE.
//
// ─── THE CADENCE, AND WHY IT IS NOT FASTER ──────────────────────────────────
//
// Five minutes, and a two-minute delay after boot.
//
// Faster would not make Rora recover faster, because the thing the cycle reads
// is the observer's output and the observer sweeps on its own interval — a
// cycle running every thirty seconds would spend twenty-nine of them looking at
// evidence it has already refused to act on. It would also fight its own
// idempotency: the decision fingerprint is stable for unchanged evidence, so a
// tighter loop produces a longer list of `already_fired_for_this_evidence`
// records and no additional action.
//
// The delay after boot exists so a restart does not evaluate policies against
// whatever the observer last managed to write before the process died. Two
// minutes is enough for one observer sweep to land.
//
// ─── AND WHY A PASS NEVER OVERLAPS ITSELF ───────────────────────────────────
//
// `running` is a plain boolean guard. A second cycle starting while the first
// is mid-execution would evaluate the same policies against the same evidence
// and, worse, could pass `no_open_run_for_scope` because the first cycle's run
// row had not been written yet. One at a time, always.

import { logger as defaultLogger } from "../shared/logger.js";
import { PAUSABLE_SCHEDULER, isSchedulerPaused } from "../roraArch/contracts/schedulerPause.js";
import { automationCycle as defaultCycle } from "./automationCycle.js";

export const CYCLE_INTERVAL_MS = 5 * 60 * 1000;
export const BOOT_DELAY_MS = 2 * 60 * 1000;

export function createAutomationScheduler({
  cycle = defaultCycle,
  logger = defaultLogger,
  intervalMs = CYCLE_INTERVAL_MS,
  bootDelayMs = BOOT_DELAY_MS,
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
  let running = false;

  async function runCycle(trigger) {
    if (running) {
      logger.debug({ trigger, context: "automation" }, "automation cycle already running; skipping this tick");
      return null;
    }
    // The scheduler pause, consulted before the pass rather than inside it.
    // §65's global stop is `platform.automation.pause`, which lives in the
    // policy store and stops policies ACTING; this stops the pass being
    // started at all. Both are real, both are read, and the descriptor in
    // `schedulerPause.js` says which is which.
    if (await isSchedulerPaused(PAUSABLE_SCHEDULER.AUTOMATION_CYCLE)) {
      logger.debug({ trigger, context: "automation" }, "automation cycle paused by operator");
      return null;
    }
    running = true;
    try {
      const report = await cycle.runOnce({ now: new Date() });
      const acted = report.decisions.filter((entry) => entry.executed);
      if (report.promoted.length || acted.length || report.errors.length) {
        logger.info({
          trigger,
          promoted: report.promoted.length,
          resolved: report.swept?.resolved?.length ?? 0,
          regressed: report.swept?.regressed?.length ?? 0,
          decisions: report.decisions.length,
          executed: acted.length,
          errors: report.errors.length,
          skipped: report.skipped ?? null,
          context: "automation",
        }, "automation cycle completed");
      }
      return report;
    } catch (error) {
      // `runOnce` is written not to throw. If it does, that is a bug, and a bug
      // in the automation cycle must not stop the interval that would run the
      // fixed version after the next deploy.
      logger.error({ err: error, trigger, context: "automation" }, "automation cycle threw");
      return null;
    } finally {
      running = false;
    }
  }

  function start() {
    if (repeating) return { started: false, reason: "already_running" };
    bootTimer = setTimer(() => { runCycle("boot"); }, bootDelayMs);
    repeating = setRepeating(() => { runCycle("interval"); }, intervalMs);
    return { started: true, intervalMs, bootDelayMs };
  }

  function stop() {
    if (bootTimer) clearTimer(bootTimer);
    if (repeating) clearRepeating(repeating);
    bootTimer = null;
    repeating = null;
  }

  return Object.freeze({ start, stop, runCycle });
}

const scheduler = createAutomationScheduler();

export function startAutomationScheduler() {
  return scheduler.start();
}

export function stopAutomationScheduler() {
  return scheduler.stop();
}

export { scheduler as automationScheduler };
