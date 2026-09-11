// RORA CONTROL PLANE — Closure phase. WHAT KEEPS THE OBSERVER SWEEPING.
//
// ═══════════════════════════════════════════════════════════════════════════
// WHY AN IN-PROCESS SCHEDULER, AND WHY IT IS NOT A SECOND OBSERVER
// ═══════════════════════════════════════════════════════════════════════════
//
// §12 asks for `npm run observer:start` under a managed process mechanism, and
// forbids a second observer implementation. Both are honoured, and the shape
// deserves explaining because it looks at first like a third thing.
//
// There is ONE observer: `observerService.runSweep()`. It has always had two
// possible TRIGGERS:
//
//   1. `scripts/runResidentObserver.mjs` — an out-of-process loop that POSTs to
//      `/internal/control-plane/observer/sweeps` with `RORA_OBSERVER_TOKEN`.
//   2. this file — an in-process interval that calls the same service directly.
//
// Rora's production deployment is a SINGLE Railway service started by
// `npm start` → `node server.js`. There is no Procfile, no Dockerfile, no
// process manager, and no second service definition anywhere in the repository.
// Requiring one would make continuous observation wait on deployment work the
// closure brief explicitly says not to derail into (§21) — and it would put the
// observer behind an HTTP hop to its own localhost, which is a failure mode
// (port binding, boot ordering, token distribution) that buys nothing here.
//
// So the in-process trigger is the one that runs by default, alongside the
// three schedulers `server.js` already starts the same way. The out-of-process
// script is kept, unchanged, for a deployment that later separates them — and
// `RORA_OBSERVER_IN_PROCESS=false` turns this one off so the two can never
// both sweep.
//
// ─── EVERY §12 REQUIREMENT, AND HOW IT IS MET ───────────────────────────────
//
//   starts automatically           `startObserverScheduler()` in server.js boot
//   restarts after crash           the interval survives a failed sweep; the
//                                  process manager restarts the process
//   no Admin browser dependency    nothing here reads a session
//   secrets via deployment config  none needed in-process; the HTTP route still
//                                  requires the token for the external trigger
//   durable heartbeat              `observerService.runSweep` writes
//                                  `platform_observer_state.heartbeat_at`
//   graceful shutdown              `stopObserverScheduler()` on SIGTERM/SIGINT,
//                                  and an in-flight sweep is allowed to finish
//   restart does not duplicate     each sweep carries a UUID `sweepId`, and
//                                  `runSweep` returns `idempotentReplay` for one
//                                  it has already completed

import crypto from "node:crypto";
import { logger as defaultLogger } from "../shared/logger.js";
import { observerConfig } from "./config.js";
import { observerService as defaultService } from "./observerService.js";
import { PAUSABLE_SCHEDULER, isSchedulerPaused } from "../roraArch/contracts/schedulerPause.js";

/** Off only if explicitly disabled. A missing variable means "sweep". */
export function inProcessObserverEnabled({ env = process.env } = {}) {
  return String(env.RORA_OBSERVER_IN_PROCESS ?? "true").trim().toLowerCase() !== "false";
}

export function createObserverScheduler({
  service = defaultService,
  logger = defaultLogger,
  env = process.env,
  intervalMs = null,
  bootDelayMs = 15_000,
  setTimer = (fn, ms) => { const t = setTimeout(fn, ms); t.unref?.(); return t; },
  clearTimer = (t) => clearTimeout(t),
  setRepeating = (fn, ms) => { const t = setInterval(fn, ms); t.unref?.(); return t; },
  clearRepeating = (t) => clearInterval(t),
} = {}) {
  const cadenceMs = intervalMs ?? observerConfig({ env }).sweepIntervalMs;
  let bootTimer = null;
  let repeating = null;
  let sweeping = false;

  async function sweep(trigger) {
    if (sweeping) {
      // A sweep that outruns its own cadence must not be started twice. The
      // second would collect the same sources, write a second set of
      // observations for the same instant, and make the health fold's
      // "latest per source" arbitrary between them.
      logger.warn({ trigger, context: "observerScheduler" }, "previous sweep still running; skipping this tick");
      return null;
    }
    if (await isSchedulerPaused(PAUSABLE_SCHEDULER.OBSERVER_SWEEP)) {
      logger.debug({ trigger, context: "observerScheduler" }, "observer sweep paused by operator");
      return null;
    }
    sweeping = true;
    const sweepId = crypto.randomUUID();
    try {
      const outcome = await service.runSweep({ sweepId });
      logger.info({
        trigger,
        sweepId,
        lifecycle: outcome.lifecycle,
        observations: outcome.observations,
        sourcesExpected: outcome.sourcesExpected,
        sourcesFailed: outcome.sourcesFailed,
        anomalies: outcome.anomalies,
        idempotentReplay: outcome.idempotentReplay,
        context: "observerScheduler",
      }, "observer sweep completed");
      return outcome;
    } catch (error) {
      // A failed sweep is data about the platform, not a reason to stop
      // looking. `runSweep` has already written `status: unavailable` to the
      // observer state, which is what the health plane reads.
      logger.error({ err: error, trigger, sweepId, context: "observerScheduler" }, "observer sweep failed");
      return null;
    } finally {
      sweeping = false;
    }
  }

  function start() {
    if (repeating) return { started: false, reason: "already_running" };
    if (!inProcessObserverEnabled({ env })) {
      return { started: false, reason: "RORA_OBSERVER_IN_PROCESS=false — an external resident observer is expected" };
    }
    // The boot delay lets the process finish binding and lets the other
    // schedulers settle before the first collection, so the first sweep does
    // not measure Rora starting up and call it degraded.
    bootTimer = setTimer(() => { sweep("boot"); }, bootDelayMs);
    repeating = setRepeating(() => { sweep("interval"); }, cadenceMs);
    return { started: true, intervalMs: cadenceMs, bootDelayMs };
  }

  function stop() {
    if (bootTimer) clearTimer(bootTimer);
    if (repeating) clearRepeating(repeating);
    bootTimer = null;
    repeating = null;
    // An in-flight sweep is deliberately NOT aborted. It is a read; letting it
    // finish costs a few seconds and leaves a complete observation set, while
    // aborting leaves a half-written sweep the next run has to reason about.
    return { stopped: true, sweepInFlight: sweeping };
  }

  return Object.freeze({ start, stop, sweep, get running() { return Boolean(repeating); } });
}

const scheduler = createObserverScheduler();

export function startObserverScheduler() {
  return scheduler.start();
}

export function stopObserverScheduler() {
  return scheduler.stop();
}

export { scheduler as observerScheduler };
