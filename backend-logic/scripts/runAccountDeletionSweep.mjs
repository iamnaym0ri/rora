import { runMediaCleanupSweep } from '../mediaArch/mediaInvalidation.js';
// Use --dry-run to inspect. Execution requires installed media/claim capabilities.
import { runDeletionSweep } from "../roraArch/services/accountDeletionService.js";
import { logger } from "../shared/logger.js";
import { assertMediaRuntimeReady } from '../mediaArch/mediaRuntime.js';
const dryRun = process.argv.includes("--dry-run");
try {
  if (!dryRun) { await assertMediaRuntimeReady(); await runMediaCleanupSweep(); }
  const summary = await runDeletionSweep({ dryRun });
  logger.info({ dryRun, ...summary, context: "accountDeletionSweep" }, "Deletion sweep finished");
  process.exitCode = summary.failed > 0 ? 1 : 0;
} catch (error) {
  logger.error({ err: error, context: "accountDeletionSweep" }, "Deletion sweep failed");
  process.exitCode = 1;
}
