/**
 * Activity Retention Cleanup — Railway Cron Service
 *
 * Deletes old rows from activity tables to prevent unbounded growth.
 * Designed to run as a Railway cron job (daily at 03:30 UTC).
 *
 * Usage:
 *   node scripts/cleanupActivityRetention.js
 *   node scripts/cleanupActivityRetention.js --daysFriend=14 --daysVerse=14 --daysConnector=30
 *   node scripts/cleanupActivityRetention.js --dryRun=1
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

const DAYS_FRIEND = parseInt(cliArgs.daysFriend) || 14;
const DAYS_VERSE = parseInt(cliArgs.daysVerse) || 14;
const DAYS_CONNECTOR = parseInt(cliArgs.daysConnector) || 30;
const DRY_RUN = cliArgs.dryRun === "1" || process.env.DRY_RUN === "1";
const BATCH_SIZE = 5000;

// ─── Cleanup logic ──────────────────────────────────────────────────

/**
 * Delete old rows from a table in batches.
 * @param {string} tableName
 * @param {string} cutoff - ISO timestamp
 * @returns {Promise<number>} Total rows deleted
 */
async function cleanupTable(tableName, cutoff) {
  let totalDeleted = 0;
  let batchCount = 0;

  while (true) {
    // Find IDs to delete in this batch
    const { data: rows, error: selectErr } = await supabase
      .from(tableName)
      .select("id")
      .lt("created_at", cutoff)
      .order("created_at", { ascending: true })
      .limit(BATCH_SIZE);

    if (selectErr) {
      console.error(`  [ERROR] Select from ${tableName}: ${selectErr.message}`);
      throw selectErr;
    }

    if (!rows || rows.length === 0) break;

    const ids = rows.map((r) => r.id);

    if (DRY_RUN) {
      console.log(`  [DRY RUN] Would delete ${ids.length} rows from ${tableName}`);
      totalDeleted += ids.length;
      // In dry run, break after first batch to avoid infinite loop
      break;
    }

    const { error: deleteErr } = await supabase
      .from(tableName)
      .delete()
      .in("id", ids);

    if (deleteErr) {
      console.error(`  [ERROR] Delete from ${tableName}: ${deleteErr.message}`);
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
  console.log("=== Activity Retention Cleanup ===");
  console.log(`Mode: ${DRY_RUN ? "DRY RUN" : "LIVE"}`);
  console.log(`Retention windows:`);
  console.log(`  friend_activity_events: ${DAYS_FRIEND} days`);
  console.log(`  user_verse_activity_events: ${DAYS_VERSE} days`);
  console.log(`  connector_activity: ${DAYS_CONNECTOR} days`);
  console.log("");

  const now = new Date();
  const cutoffFriend = new Date(now.getTime() - DAYS_FRIEND * 24 * 60 * 60 * 1000).toISOString();
  const cutoffVerse = new Date(now.getTime() - DAYS_VERSE * 24 * 60 * 60 * 1000).toISOString();
  const cutoffConnector = new Date(now.getTime() - DAYS_CONNECTOR * 24 * 60 * 60 * 1000).toISOString();

  console.log("Cutoff timestamps:");
  console.log(`  friend_activity_events: ${cutoffFriend}`);
  console.log(`  user_verse_activity_events: ${cutoffVerse}`);
  console.log(`  connector_activity: ${cutoffConnector}`);
  console.log("");

  const results = {};

  // Process each table
  const tables = [
    { name: "friend_activity_events", cutoff: cutoffFriend },
    { name: "user_verse_activity_events", cutoff: cutoffVerse },
    { name: "connector_activity", cutoff: cutoffConnector },
  ];

  for (const { name, cutoff } of tables) {
    console.log(`Processing ${name}...`);
    try {
      const deleted = await cleanupTable(name, cutoff);
      results[name] = { deleted, status: "ok" };
      console.log(`  Done: ${deleted} rows ${DRY_RUN ? "would be " : ""}deleted\n`);
    } catch (err) {
      results[name] = { deleted: 0, status: "error", error: err.message };
      console.error(`  FAILED: ${err.message}\n`);
    }
  }

  // Summary
  console.log("=== Summary ===");
  for (const [table, result] of Object.entries(results)) {
    const icon = result.status === "ok" ? "OK" : "FAIL";
    console.log(`  [${icon}] ${table}: ${result.deleted} rows ${DRY_RUN ? "(dry run)" : "deleted"}`);
  }

  const anyFailed = Object.values(results).some((r) => r.status === "error");
  if (anyFailed) {
    console.error("\nOne or more tables failed cleanup.");
    process.exit(1);
  }

  console.log("\nCleanup complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[cleanup] Fatal error:", err);
  process.exit(1);
});
