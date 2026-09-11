/**
 * Message Unread Signal Cleanup — Railway Cron Service
 *
 * Deletes stale rows from message_unread_signals.
 *
 * The table is a doorbell: one row per unread message per recipient, written
 * by the send paths and deleted by the mark-read paths. That keeps it sized to
 * UNREAD messages rather than history — but only for people who read. An
 * abandoned account, or a busy thread nobody opens, accumulates rows that
 * nothing ever clears.
 *
 * Deleting old signals is safe because a signal is not the source of truth.
 * It only tells a client "re-read /messages/unread-summary"; the count itself
 * always comes from that endpoint. A signal older than the cutoff has either
 * already been acted on or been superseded, and the badge poll floors
 * correctness either way.
 *
 * Do NOT try to bound this table with an upsert-per-thread instead. With
 * insert-on-conflict-ignore the 2nd..Nth message in an already-signalled
 * thread fires no INSERT event, so the doorbell stops ringing until the poll.
 * One row per message is the correct shape; retention is the correct bound.
 *
 * SCHEDULING: this already runs automatically. `server.js` prunes on a daily
 * in-process interval, matching the impression and tripwire cleanups beside it
 * — this repo has no cron config and no separate cron service. This script is
 * the MANUAL handle: a one-off sweep, a different cutoff, or a dry run.
 *
 * Usage:
 *   node scripts/cleanupMessageSignals.js
 *   node scripts/cleanupMessageSignals.js --days=30
 *   node scripts/cleanupMessageSignals.js --dryRun=1
 *
 * Env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Optional: DRY_RUN=1 (same as --dryRun=1)
 */

import dotenv from "dotenv";
dotenv.config();

import { supabase } from "../shared/db.js";

function parseArgs() {
  const args = {};
  for (const arg of process.argv.slice(2)) {
    const match = arg.match(/^--(\w+)=(.+)$/);
    if (match) args[match[1]] = match[2];
  }
  return args;
}

const cliArgs = parseArgs();
const DAYS = parseInt(cliArgs.days) || 30;
const DRY_RUN = cliArgs.dryRun === "1" || process.env.DRY_RUN === "1";

async function main() {
  const cutoff = new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000).toISOString();

  console.log("Message unread signal cleanup");
  console.log(`  cutoff: ${DAYS} days (${cutoff})`);
  if (DRY_RUN) console.log("  DRY RUN — nothing will be deleted");

  const { count: before, error: countError } = await supabase
    .from("message_unread_signals")
    .select("id", { count: "exact", head: true });
  if (countError) throw countError;

  const { count: stale, error: staleError } = await supabase
    .from("message_unread_signals")
    .select("id", { count: "exact", head: true })
    .lt("created_at", cutoff);
  if (staleError) throw staleError;

  console.log(`  total rows: ${before ?? 0}`);
  console.log(`  older than cutoff: ${stale ?? 0}`);

  if (DRY_RUN || !stale) {
    console.log(DRY_RUN ? "  (dry run — done)" : "  nothing to delete");
    return;
  }

  const { data: deleted, error: deleteError } = await supabase
    .from("message_unread_signals")
    .delete()
    .lt("created_at", cutoff)
    .select("id");
  if (deleteError) throw deleteError;

  console.log(`  deleted: ${(deleted || []).length}`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Message signal cleanup failed:", err?.message || err);
    process.exit(1);
  });
