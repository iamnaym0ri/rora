import { runMediaCleanupSweep } from '../mediaArch/mediaInvalidation.js';
// Use --dry-run to inspect. Execution needs a separate operational release.
import { runDeletionSweep } from "../roraArch/services/accountDeletionService.js";
import { logger } from "../shared/logger.js";
import { assertLegalReleaseReady } from '../../shared/legal/releaseGuard.mjs';
const dryRun = process.argv.includes("--dry-run");
try {
  if (!dryRun) { assertLegalReleaseReady(); await runMediaCleanupSweep(); }
  const summary = await runDeletionSweep({ dryRun });
  logger.info({ dryRun, ...summary, context: "accountDeletionSweep" }, "Deletion sweep finished");
  process.exitCode = summary.failed > 0 ? 1 : 0;
} catch (error) {
  logger.error({ err: error, context: "accountDeletionSweep" }, "Deletion sweep failed");
  process.exitCode = 1;
}
