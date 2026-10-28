// COMMAND PANEL V2 — Phase 7.1 §4.3. Who writes the heartbeat.
//
// ─── WHAT THIS IS NOT ───────────────────────────────────────────────────────
//
// NOT the request observer. §4.3 is explicit and it is right: "a heartbeat that
// only writes when traffic exists solves nothing." The entire question the
// heartbeat answers is whether a quiet interval was quiet or unobserved, and a
// traffic-driven writer answers it by assuming the conclusion.
//
// ─── AN IN-PROCESS INTERVAL, AND ITS HONEST LIMIT ───────────────────────────
//
// §4.3 also says, correctly, that an EXTERNAL scheduler is stronger: it can
// detect and report an outage while the application is unreachable, and an
// in-process timer cannot report anything while its own process is dead.
//
// What an in-process timer leaves behind instead is a GAP — and a gap is real
// evidence, because the reader knows exactly how many slots should have been
// written. That is the whole reason `tick_at` is a floored slot rather than a
// wall clock: the missing rows are enumerable.
//
// So the limit is precise and worth stating rather than hiding: this heartbeat
// proves coverage was CONTINUOUS, and it proves a gap EXISTED, but it cannot
// attribute the gap. A backend outage, a database outage, a failed write and a
// stopped timer all produce the same missing row. Distinguishing them needs an
// external prober, which is a different artifact with a different deployment
// story, and `scripts/writePlatformHeartbeat.mjs` exists precisely so one can
// be pointed at this table from outside without any code change here.
//
// Shape follows Phase 5b/5d exactly: setInterval, unref, idempotent start/stop,
// wired in server.js beside the other schedulers, wrapped so a failure cannot
// affect request serving, plus a durable explicit entry point.

import { logger as defaultLogger } from "../../shared/logger.js";
import { platformHeartbeatModel as defaultModel } from "./platformHeartbeatModel.js";
import {
  HEARTBEAT_CADENCE_SECONDS,
  HEARTBEAT_RETENTION_DAYS,
  buildHeartbeatRow,
  resolveReleaseId,
  resolveWriterIdentity,
} from "./platformHeartbeatContract.js";

export function createPlatformHeartbeatWriter({
  model = defaultModel,
  logger = defaultLogger,
  cadenceSeconds = HEARTBEAT_CADENCE_SECONDS,
  retentionDays = HEARTBEAT_RETENTION_DAYS,
  now = () => new Date(),
  writerId = resolveWriterIdentity(),
  releaseId = resolveReleaseId(),
  // Injected so a test drives the timer rather than waiting five minutes on it.
  setRepeating = (fn, ms) => {
    const timer = setInterval(fn, ms);
    timer.unref?.();
    return timer;
  },
  clearRepeating = (timer) => clearInterval(timer),
  // CHILD-SAFETY-L1: optional public-safe component summaries carried on each
  // tick (today: the known-content check). A provider that throws or returns a
  // non-object adds nothing; it can never cost the tick.
  components = null,
} = {}) {
  let repeating = null;
  let componentsProvider = typeof components === "function" ? components : null;
  let ticking = false;
  let lastResult = null;

  /**
   * Write one tick. Never throws — a scheduler that throws is a scheduler that
   * stops, and a stopped heartbeat is indistinguishable from a dead platform,
   * which is the exact confusion this exists to remove.
   */
  async function tickOnce({ at = now() } = {}) {
    // A tick already in flight is not queued behind another. A slow database
    // must not build a backlog of writes that all land on the same slot and are
    // all deduplicated anyway.
    if (ticking) return { ok: true, skipped: true, reason: "tick_in_progress" };
    ticking = true;
    try {
      const row = buildHeartbeatRow({ now: at, cadenceSeconds, retentionDays, writerId, releaseId });
      if (!row) {
        lastResult = { ok: false, code: "HEARTBEAT_ROW_INVALID" };
        return lastResult;
      }
      if (componentsProvider) {
        try {
          const summary = componentsProvider();
          if (summary && typeof summary === "object" && !Array.isArray(summary)) row.components = summary;
        } catch { /* a component summary never costs the tick */ }
      }
      lastResult = await model.recordTick(row);
      return lastResult;
    } catch (error) {
      logger.error({ err: error, context: "platformHeartbeat.tick" }, "Platform heartbeat tick threw");
      lastResult = { ok: false, code: "HEARTBEAT_TICK_THREW" };
      return lastResult;
    } finally {
      ticking = false;
    }
  }

  /**
   * Arm the cadence. Idempotent: starting twice does not double the ticks.
   *
   * One tick fires immediately rather than waiting a full cadence, so a
   * restarted process does not leave a slot-shaped hole it could have filled.
   */
  function start() {
    if (repeating) return stop;
    void tickOnce();
    repeating = setRepeating(() => { void tickOnce(); }, cadenceSeconds * 1000);
    logger.info({ cadenceSeconds, writerId, releaseId }, "Platform heartbeat armed");
    return stop;
  }

  function stop() {
    if (repeating) clearRepeating(repeating);
    repeating = null;
  }

  return Object.freeze({
    start,
    stop,
    tickOnce,
    setComponents: (fn) => { componentsProvider = typeof fn === "function" ? fn : null; },
    isArmed: () => repeating != null,
    identity: () => ({ writerId, releaseId, cadenceSeconds, retentionDays }),
    lastResult: () => lastResult,
  });
}

export const platformHeartbeatWriter = createPlatformHeartbeatWriter();

/** The boot entry point. The caller wraps it so a writer failure can never affect request serving. */
export function startPlatformHeartbeat({ components = null } = {}) {
  if (components) platformHeartbeatWriter.setComponents(components);
  return platformHeartbeatWriter.start();
}
