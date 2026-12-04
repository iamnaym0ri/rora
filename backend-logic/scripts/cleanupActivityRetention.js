/**
 * Activity Retention Cleanup — manual entry point.
 *
 * The schedule lives in the API (server.js, `activity_retention`: ten minutes
 * after start, then daily; REFINEMENT #2956). This was written for a Railway
 * cron service that was never created, which is why the activity tables were
 * never pruned. The tables and windows are stated once, in
 * roraArch/services/activityRetention.js; this script runs the same pass.
 *
 * Usage:
 *   node scripts/cleanupActivityRetention.js
 *
 * Env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 */

import dotenv from "dotenv";
dotenv.config();

import { logger } from "../shared/logger.js";
import { pruneActivityRetention } from "../roraArch/services/activityRetention.js";

try {
  await pruneActivityRetention();
  process.exit(0);
} catch (err) {
  logger.error({ context: "activityRetention", code: err?.code || "activity_retention_failed" }, "Activity retention cleanup failed");
  process.exit(1);
}
