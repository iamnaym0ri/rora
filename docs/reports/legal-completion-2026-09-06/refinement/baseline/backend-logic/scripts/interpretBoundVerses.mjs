// Command Panel V2 — Phase 5d. The durable half of interpretation scheduling.
//
// The in-process scheduler sweeps every bound Verse once a day and once at
// boot. A process that is down across a day boundary misses that day's sweep —
// and with it the day's coverage attestation, which the baseline logic reads as
// "unobserved" rather than "quiet". Nothing is lost from the stream (closed
// buckets are rows and the cursor did not move), but the sooner the next sweep
// runs, the sooner a clean window exists again.
//
// This is that sweep as an explicit entry point, in the same spirit as
// `cleanup:operationalTelemetry` and `review:moderation`. It is idempotent: a
// pull with nothing new returns `empty`, a re-served bucket writes the same
// series row, and a second interpretation of the same day publishes the same
// statements.

import { logger } from "../shared/logger.js";
import { interpretationScheduler } from "../verseArch/interpretationService/interpretationScheduler.js";

const result = await interpretationScheduler.sweepBoundVerses();
if (!result?.ok) {
  logger.error({ code: result?.code }, "Interpretation sweep failed");
  process.exitCode = 1;
} else {
  logger.info({
    bound: result.bound, passes: result.passes,
    interpreted: result.interpreted, withStatements: result.withStatements,
  }, "Interpretation sweep completed");
}
