// Command Panel V2 — Phase 5b.1. The durable half of moderation scheduling.
//
// The in-process scheduler reviews a Verse when it emits content, which is the
// right trigger and is NOT durable: a restart between an emission and its timer
// loses that pass. Nothing is lost from the stream — the events are rows and the
// cursor did not move — but nothing would come back for them until the Verse
// produced something else.
//
// This walks every ACTIVE moderation binding and reviews each one, and is the
// explicit entry point in the same spirit as `cleanup:operationalTelemetry`.
// Run it on whatever cadence the operator wants; it is idempotent, because a
// pull with nothing new returns `empty` and a re-served item is re-deduped.

import { logger } from "../shared/logger.js";
import { moderationReviewScheduler } from "../verseArch/moderationService/moderationReviewScheduler.js";

const result = await moderationReviewScheduler.sweepBoundVerses();
if (!result?.ok) {
  logger.error({ code: result?.code }, "Moderation sweep failed");
  process.exitCode = 1;
} else {
  logger.info({
    bound: result.bound, passes: result.passes,
    reviewed: result.reviewed, filed: result.filed,
  }, "Moderation sweep completed");
}
