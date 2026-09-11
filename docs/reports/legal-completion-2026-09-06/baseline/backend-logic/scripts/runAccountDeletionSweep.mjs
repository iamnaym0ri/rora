/**
 * Account deletion sweep.
 *
 * Erases accounts whose 30-day hold has elapsed. Safe to run often — only
 * requests past their `purge_after` are touched, and each is marked `purged`
 * so a second run is a no-op.
 *
 *   node scripts/runAccountDeletionSweep.mjs --dry-run   # report only
 *   node scripts/runAccountDeletionSweep.mjs             # erase
 *
 * Suggested schedule: daily. The hold is measured per request, so nothing is
 * lost by running it once a day rather than continuously.
 *
 * A purge is REFUSED — not failed — when a Verse gained members during the
 * hold. Erasing a community that now has people in it is the worst outcome
 * available, so the sweep leaves that account pending and says so.
 */
import { runDeletionSweep } from "../roraArch/services/accountDeletionService.js";

const dryRun = process.argv.includes("--dry-run");

try {
  const summary = await runDeletionSweep({ dryRun });
  console.log(`Account deletion sweep ${dryRun ? "(DRY RUN)" : ""}`);
  console.log(`  due ......... ${summary.due}`);
  console.log(`  purged ...... ${summary.purged}`);
  console.log(`  skipped ..... ${summary.skipped}`);
  console.log(`  failed ...... ${summary.failed}`);
  for (const detail of summary.details) {
    if (detail.skipped) console.log(`     user ${detail.userId}: SKIPPED (${detail.reason})`);
    else if (!detail.ok) console.log(`     user ${detail.userId}: FAILED (${detail.reason || "see failures"})`);
  }
  process.exit(summary.failed > 0 ? 1 : 0);
} catch (error) {
  console.error("Deletion sweep failed:", error);
  process.exit(1);
}
