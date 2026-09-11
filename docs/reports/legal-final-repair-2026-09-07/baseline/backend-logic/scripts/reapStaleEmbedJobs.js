/**
 * Reap Stale Embed Jobs — Railway Cron Service
 *
 * Finds verse_embedding_jobs rows where status is "locked" and updated_at
 * is older than 30 minutes, and resets their status back to "pending".
 * This recovers jobs that were locked by a worker that crashed or timed out.
 *
 * Recommended schedule: every 15 minutes (Railway cron)
 *
 * Usage:
 *   node scripts/reapStaleEmbedJobs.js
 *   node scripts/reapStaleEmbedJobs.js --staleMinutes=30
 *   node scripts/reapStaleEmbedJobs.js --dryRun=1
 *
 * Env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Optional: DRY_RUN=1 (same as --dryRun=1)
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";

// ─── CLI arg parsing ─────────────────────────────────────────────────

function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) args[match[1]] = match[2];
  }
  return args;
}

const cliArgs = parseArgs();

const STALE_MINUTES = parseInt(cliArgs.staleMinutes) || 30;
const DRY_RUN = cliArgs.dryRun === "1" || process.env.DRY_RUN === "1";
const BATCH_SIZE = 100;

// ─── Main ───────────────────────────────────────────────────────────

async function main() {
  console.log("=== Reap Stale Embed Jobs ===");
  console.log(`Mode: ${DRY_RUN ? "DRY RUN" : "LIVE"}`);
  console.log(`Stale threshold: ${STALE_MINUTES} minutes`);
  console.log("");

  const cutoff = new Date(Date.now() - STALE_MINUTES * 60 * 1000).toISOString();
  console.log(`Cutoff (locked before): ${cutoff}`);
  console.log("");

  let totalReset = 0;
  let batchCount = 0;

  while (true) {
    const { data: rows, error: selectErr } = await supabase
      .from("verse_embedding_jobs")
      .select("id")
      .eq("status", "locked")
      .lt("updated_at", cutoff)
      .order("updated_at", { ascending: true })
      .limit(BATCH_SIZE);

    if (selectErr) {
      console.error(`[ERROR] Select stale jobs: ${selectErr.message}`);
      throw selectErr;
    }

    if (!rows || rows.length === 0) break;

    const ids = rows.map((r) => r.id);

    if (DRY_RUN) {
      console.log(`[DRY RUN] Would reset ${ids.length} stale jobs to pending`);
      totalReset += ids.length;
      break;
    }

    const { error: updateErr } = await supabase
      .from("verse_embedding_jobs")
      .update({ status: "pending", locked_at: null, locked_by: null, updated_at: new Date().toISOString() })
      .in("id", ids);

    if (updateErr) {
      console.error(`[ERROR] Reset stale jobs: ${updateErr.message}`);
      throw updateErr;
    }

    totalReset += ids.length;
    batchCount++;
    console.log(`Batch ${batchCount}: reset ${ids.length} jobs (total: ${totalReset})`);

    // If we got fewer than BATCH_SIZE, we're done
    if (ids.length < BATCH_SIZE) break;
  }

  // Summary
  console.log("");
  console.log("=== Summary ===");
  console.log(`  Jobs reset: ${totalReset} ${DRY_RUN ? "(dry run)" : ""}`);

  console.log("\nReap complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[reapStaleEmbedJobs] Fatal error:", err);
  process.exit(1);
});
