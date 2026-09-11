// COMMAND PANEL V2 — Phase 7.1 §4.3. The durable explicit entry point.
//
// The in-process writer in `server.js` is the default, and §4.3 records why an
// EXTERNAL scheduler would be stronger: it can report an outage while the
// application is unreachable. This script is what an external scheduler would
// invoke — a cron, a platform healthcheck runner, a separate monitor box —
// without any code change to the backend.
//
//   node scripts/writePlatformHeartbeat.mjs          # one tick
//   node scripts/writePlatformHeartbeat.mjs --prune  # one tick + a retention pass
//
// Set HEARTBEAT_PID to give an external runner a stable identity of its own, so
// its ticks are distinguishable from the in-process writer's rather than
// colliding with them.

import { logger } from "../shared/logger.js";
import { platformHeartbeatWriter } from "../verseArch/platformHeartbeat/platformHeartbeatWriter.js";
import { platformHeartbeatModel } from "../verseArch/platformHeartbeat/platformHeartbeatModel.js";

const result = await platformHeartbeatWriter.tickOnce();
if (!result?.ok) {
  logger.error({ code: result?.code, reason: result?.reason }, "Platform heartbeat tick failed");
  process.exitCode = 1;
} else {
  logger.info({ ...platformHeartbeatWriter.identity(), tickAt: result.tickAt }, "Platform heartbeat tick recorded");
}

// Runs REGARDLESS of the outcome above, for the reason `pruneOperationalTelemetry`
// gives: two passes that share a script must not share a failure.
if (process.argv.includes("--prune")) {
  const pruned = await platformHeartbeatModel.pruneExpired();
  if (!pruned?.ok) {
    logger.error({ code: pruned?.code }, "Platform heartbeat retention pass failed");
    process.exitCode = 1;
  } else {
    logger.info({ ticksDeleted: pruned.ticksDeleted }, "Platform heartbeat retention pass completed");
  }
}
