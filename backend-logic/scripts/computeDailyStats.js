import { assertLegalServingReady } from "../../shared/legal/releaseGuard.mjs";
/**
 * Batch Job: Compute Daily Stats
 *
 * Aggregates verse_hub_events into:
 * 1. verse_global_stats_daily — global momentum per verse per day
 * 2. verse_pair_stats_daily — co-occurrence similarity between verse pairs
 *
 * Run: node scripts/computeDailyStats.js [--days=7]
 * Schedule: daily via cron or Railway scheduled job
 *
 * Note: The real-time event ingestion already updates global_stats_daily
 * incrementally. This batch job serves as a reconciliation/backfill mechanism
 * and is the primary source for co-occurrence pair stats.
 */

import { supabase } from "../shared/db.js";

const DEFAULT_WINDOW_DAYS = 7;

function parseArgs() {
  const args = process.argv.slice(2);
  let days = DEFAULT_WINDOW_DAYS;
  for (const arg of args) {
    if (arg.startsWith("--days=")) {
      days = parseInt(arg.split("=")[1], 10) || DEFAULT_WINDOW_DAYS;
    }
  }
  return { days };
}

async function computeGlobalStatsDaily(cutoffDate) {
  console.log(`[batch] Computing global daily stats from ${cutoffDate}...`);

  const { data: events, error } = await supabase
    .from("verse_hub_events")
    .select("verse_key, event_type, created_at")
    .gte("created_at", cutoffDate)
    .in("event_type", ["impression", "click", "enter", "join", "dismiss", "like"])
    .order("created_at", { ascending: true })
    .limit(50000);

  if (error) {
    console.error("[batch] Failed to fetch events:", error.message);
    return;
  }

  if (events && events.length === 50000) {
    console.warn(`[computeDailyStats] Hit 50K event cap for global stats from ${cutoffDate} — stats may be incomplete`);
  }

  const COL_MAP = {
    impression: "impressions",
    click: "clicks",
    enter: "enters",
    join: "joins",
    dismiss: "dismisses",
    like: "likes",
  };

  // Aggregate by day + verse
  const buckets = new Map();
  for (const event of events || []) {
    const day = event.created_at?.slice(0, 10);
    if (!day) continue;
    const key = `${day}:${event.verse_key}`;
    if (!buckets.has(key)) {
      buckets.set(key, { day, verse_key: event.verse_key, impressions: 0, clicks: 0, enters: 0, joins: 0, dismisses: 0, likes: 0 });
    }
    const col = COL_MAP[event.event_type];
    if (col) buckets.get(key)[col]++;
  }

  let upserted = 0;
  for (const row of buckets.values()) {
    // Upsert: insert with ON CONFLICT update — safe if script crashes mid-run
    const { error: upsertError } = await supabase
      .from("verse_global_stats_daily")
      .upsert(row, { onConflict: "day,verse_key" });

    if (upsertError) {
      console.warn(`[batch] global stats upsert failed for ${row.day}/${row.verse_key}:`, upsertError.message);
    } else {
      upserted++;
    }
  }

  console.log(`[batch] Global stats: ${upserted} day/verse rows written.`);
}

async function computePairStatsDaily(cutoffDate) {
  void cutoffDate;
  // Paused with pair serving until opt-out/erasure reconstruction is verified.
}

async function main() {
  // The documents this job runs under must be attestable. Whether a LATER
  // pair may be activated is a different question, deliberately false during
  // the notice period, and asking it here stopped the nightly run entirely.
  assertLegalServingReady();
  const { days } = parseArgs();
  const cutoffDate = new Date(Date.now() - days * 86400 * 1000).toISOString();

  console.log(`[batch] Starting daily stats computation (window: ${days} days)`);
  console.log(`[batch] Cutoff: ${cutoffDate}`);

  await computeGlobalStatsDaily(cutoffDate);
  await computePairStatsDaily(cutoffDate);

  console.log("[batch] Done.");
  process.exit(0);
}

main().catch(err => {
  console.error("[batch] Fatal error:", err);
  process.exit(1);
});
