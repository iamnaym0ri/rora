import { logger } from "../shared/logger.js";
import { operationalTelemetryService } from "../verseArch/operationalTelemetry/operationalTelemetryService.js";
import { pruneServiceResults } from "../verseArch/serviceOutlet/serviceOutletModel.js";
import { platformHeartbeatModel } from "../verseArch/platformHeartbeat/platformHeartbeatModel.js";
import { platformProbeModel } from "../verseArch/platformProbe/platformProbeModel.js";

// PHASE 5c — nothing new is scheduled here, and that is the point. A slice
// carries its own shorter `retain_until` (400 days at `day` grain against 1,095
// for the Verse-wide row), so the SAME `retain_until < now` walk and the SAME
// partial index age it out. A second pass would be a second thing to forget.
//
// The one thing `retain_until` cannot express — a `current` slice for a channel
// that no longer exists — is deliberately NOT here. Its rows are CHECK-bound to
// `retain_until IS NULL`, and a prune has no way to know which coordinate values
// still exist. Only the gauge snapshot that just read the canonical source
// knows, so it writes a SET and removes what disappeared, in
// `refreshCurrentMetrics`.
const result = await operationalTelemetryService.pruneNow();
if (!result?.ok) {
  logger.error({ code: result?.code }, "Operational telemetry retention job failed");
  process.exitCode = 1;
} else {
  logger.info({
    eventCutoff: result.eventCutoff,
    eventsDeleted: result.eventsDeleted,
    rollupsDeleted: result.rollupsDeleted,
  }, "Operational telemetry retention job completed");
}

// PHASE 5b — 5a §I13's one explicit follow-up: `pruneServiceResults` was
// written and left unwired, because with an empty registry there was nothing to
// prune. Moderation is registered now, so service results have a producer and
// their retention needs a runner. It rides on this entry point rather than
// growing a second cron: both prune the same substrate on the same cadence, and
// a separate schedule is one more thing to forget.
//
// It runs REGARDLESS of the outcome above. Two retention passes that share a
// script must not share a failure — a telemetry prune that fails should not
// silently stop service results from ageing out.
const serviceResults = await pruneServiceResults();
if (!serviceResults?.ok) {
  logger.error({ code: serviceResults?.code }, "Service result retention job failed");
  process.exitCode = 1;
} else {
  logger.info({ resultsDeleted: serviceResults.resultsDeleted },
    "Service result retention job completed");
}

// PHASE 7.1 — the heartbeat's retention, on the same entry point for the same
// reason 5b put service results here: all three prune the same substrate on the
// same cadence, and a separate schedule is one more thing to forget. 5c named
// the failure this avoids — a tick table with no retention is the defect the
// Discovery Loop signal tables have.
//
// It runs REGARDLESS of the two outcomes above. Three retention passes that
// share a script must not share a failure.
const heartbeats = await platformHeartbeatModel.pruneExpired();
if (!heartbeats?.ok) {
  logger.error({ code: heartbeats?.code }, "Platform heartbeat retention job failed");
  process.exitCode = 1;
} else {
  logger.info({ ticksDeleted: heartbeats.ticksDeleted },
    "Platform heartbeat retention job completed");
}

// PHASE 7.2 — the probe plane's retention, on the same entry point for the
// fourth time and for the same reason.
//
// Its cutoff is 90 days rather than the heartbeat's 400, and the difference is
// deliberate: 7.1 §H6's rule is that coverage cannot be retained for less time
// than the rows it QUALIFIES, and a probe observation qualifies the freshness
// of the latest check rather than a historical window. Nothing reads probe
// history to qualify a 400-day measurement, so nothing is made unknowable by
// ageing it out sooner. The value lives on `retain_until` per row, so this walk
// does not need to know the number.
//
// It runs REGARDLESS of the three outcomes above. Four retention passes that
// share a script must not share a failure.
const probes = await platformProbeModel.pruneExpired();
if (!probes?.ok) {
  logger.error({ code: probes?.code }, "Platform probe retention job failed");
  process.exitCode = 1;
} else {
  logger.info({ observationsDeleted: probes.observationsDeleted },
    "Platform probe retention job completed");
}
