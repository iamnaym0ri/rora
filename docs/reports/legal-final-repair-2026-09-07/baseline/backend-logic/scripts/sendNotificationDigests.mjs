/**
 * Notification digest runner.
 *
 * Sends each opted-in user a periodic summary of what they have not read.
 * Safe to run more often than the digest window — `isDigestDue` is a floor and
 * `lastSentAt` only advances on an actual send, so an extra run is a no-op.
 *
 *   node scripts/sendNotificationDigests.mjs            # send
 *   node scripts/sendNotificationDigests.mjs --dry-run  # report only
 *
 * Suggested schedule: hourly. Users on "daily" receive one per 24h and users
 * on "weekly" one per 7d, each measured from their own last send rather than
 * from a shared clock, so sends spread out instead of arriving in one burst.
 */
import { runDigestSweep } from "../roraArch/services/notificationDigestService.js";

const dryRun = process.argv.includes("--dry-run");

try {
  const summary = await runDigestSweep({ dryRun });
  console.log(`Digest sweep ${dryRun ? "(DRY RUN)" : ""}`);
  console.log(`  subscribers .. ${summary.subscribers}`);
  console.log(`  sent ......... ${summary.sent}`);
  console.log(`  skipped ...... ${summary.skipped}`);
  console.log(`  failed ....... ${summary.failed}`);
  for (const [reason, count] of Object.entries(summary.reasons)) {
    console.log(`     ${reason}: ${count}`);
  }
  process.exit(summary.failed > 0 ? 1 : 0);
} catch (error) {
  console.error("Digest sweep failed:", error);
  process.exit(1);
}
