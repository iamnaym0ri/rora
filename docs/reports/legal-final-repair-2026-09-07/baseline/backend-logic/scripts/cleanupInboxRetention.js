/**
 * Inbox Retention Cleanup — Railway Cron Service
 *
 * Deletes old rows from inbox_events to prevent unbounded growth.
 * - Dismissed/archived rows older than 30 days
 * - All rows older than 90 days regardless of status
 *
 * Recommended schedule: daily at 03:00 UTC (Railway cron)
 *
 * Usage:
 *   node scripts/cleanupInboxRetention.js
 *   node scripts/cleanupInboxRetention.js --daysDismissed=30 --daysAll=90
 *   node scripts/cleanupInboxRetention.js --dryRun=1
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

const DAYS_DISMISSED = parseInt(cliArgs.daysDismissed) || 30;
const DAYS_ALL = parseInt(cliArgs.daysAll) || 90;
const DRY_RUN = cliArgs.dryRun === "1" || process.env.DRY_RUN === "1";
const BATCH_SIZE = 5000;

// ─── Cleanup logic ──────────────────────────────────────────────────

/**
 * Delete old rows from inbox_events in batches with optional status filter.
 * @param {string} cutoff - ISO timestamp
 * @param {string[]} [statuses] - if provided, only delete rows with these statuses
 * @param {string} label - description for logging
 * @returns {Promise<number>} Total rows deleted
 */
async function cleanupInbox(cutoff, statuses, label) {
  let totalDeleted = 0;
  let batchCount = 0;

  while (true) {
    let query = supabase
      .from("inbox_events")
      .select("id")
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(BATCH_SIZE);

    if (statuses && statuses.length > 0) {
      query = query.in("status", statuses);
    }

    const { data: rows, error: selectErr } = await query;

    if (selectErr) {
      console.error(`  [ERROR] Select from inbox_events (${label}): ${selectErr.message}`);
      throw selectErr;
    }

    if (!rows || rows.length === 0) break;

    const ids = rows.map((r) => r.id);

    if (DRY_RUN) {
      console.log(`  [DRY RUN] Would delete ${ids.length} rows from inbox_events (${label})`);
      totalDeleted += ids.length;
      // In dry run, break after first batch to avoid infinite loop
      break;
    }

    const { error: deleteErr } = await supabase
      .from("inbox_events")
      .delete()
      .in("id", ids);

    if (deleteErr) {
      console.error(`  [ERROR] Delete from inbox_events (${label}): ${deleteErr.message}`);
      throw deleteErr;
    }

    totalDeleted += ids.length;
    batchCount++;
    console.log(`  Batch ${batchCount}: deleted ${ids.length} rows (total: ${totalDeleted})`);

    // If we got fewer than BATCH_SIZE, we're done
    if (ids.length < BATCH_SIZE) break;
  }

  return totalDeleted;
}

// ─── Main ───────────────────────────────────────────────────────────

async function main() {
  console.log("=== Inbox Retention Cleanup ===");
  console.log(`Mode: ${DRY_RUN ? "DRY RUN" : "LIVE"}`);
  console.log(`Retention windows:`);
  console.log(`  dismissed/archived inbox_events: ${DAYS_DISMISSED} days`);
  console.log(`  all inbox_events: ${DAYS_ALL} days`);
  console.log("");

  const now = new Date();
  const cutoffDismissed = new Date(now.getTime() - DAYS_DISMISSED * 24 * 60 * 60 * 1000).toISOString();
  const cutoffAll = new Date(now.getTime() - DAYS_ALL * 24 * 60 * 60 * 1000).toISOString();

  console.log("Cutoff timestamps:");
  console.log(`  dismissed/archived: ${cutoffDismissed}`);
  console.log(`  all statuses: ${cutoffAll}`);
  console.log("");

  const results = {};

  // Pass 1: dismissed/archived rows older than DAYS_DISMISSED
  const pass1Label = "dismissed/archived >30d";
  console.log(`Processing ${pass1Label}...`);
  try {
    const deleted = await cleanupInbox(cutoffDismissed, ["dismissed", "archived"], pass1Label);
    results[pass1Label] = { deleted, status: "ok" };
    console.log(`  Done: ${deleted} rows ${DRY_RUN ? "would be " : ""}deleted\n`);
  } catch (err) {
    results[pass1Label] = { deleted: 0, status: "error", error: err.message };
    console.error(`  FAILED: ${err.message}\n`);
  }

  // Pass 2: all rows older than DAYS_ALL regardless of status
  const pass2Label = "all statuses >90d";
  console.log(`Processing ${pass2Label}...`);
  try {
    const deleted = await cleanupInbox(cutoffAll, null, pass2Label);
    results[pass2Label] = { deleted, status: "ok" };
    console.log(`  Done: ${deleted} rows ${DRY_RUN ? "would be " : ""}deleted\n`);
  } catch (err) {
    results[pass2Label] = { deleted: 0, status: "error", error: err.message };
    console.error(`  FAILED: ${err.message}\n`);
  }

  // Summary
  console.log("=== Summary ===");
  for (const [label, result] of Object.entries(results)) {
    const icon = result.status === "ok" ? "OK" : "FAIL";
    console.log(`  [${icon}] ${label}: ${result.deleted} rows ${DRY_RUN ? "(dry run)" : "deleted"}`);
  }

  const anyFailed = Object.values(results).some((r) => r.status === "error");
  if (anyFailed) {
    console.error("\nOne or more passes failed cleanup.");
    process.exit(1);
  }

  console.log("\nCleanup complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[cleanup] Fatal error:", err);
  process.exit(1);
});
