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
  console.log(`[batch] Computing co-occurrence pair stats from ${cutoffDate}...`);

  // Get all events grouped by user and day
  const { data: events, error } = await supabase
    .from("verse_hub_events")
    .select("user_id, verse_key, event_type, created_at")
    .gte("created_at", cutoffDate)
    .in("event_type", ["enter", "join", "like"])
    .order("created_at", { ascending: true })
    .limit(50000);

  if (error) {
    console.error("[batch] Failed to fetch events for pairs:", error.message);
    return;
  }

  if (events && events.length === 50000) {
    console.warn(`[computeDailyStats] Hit 50K event cap for pair stats from ${cutoffDate} — stats may be incomplete`);
  }

  // Group by user+day to find which verses each user touched
  const userDayVerses = new Map(); // "userId:day" -> { enters: Set, joins: Set, likes: Set }

  for (const event of events || []) {
    const day = event.created_at?.slice(0, 10);
    if (!day) continue;
    const key = `${event.user_id}:${day}`;
    if (!userDayVerses.has(key)) {
      userDayVerses.set(key, { day, enters: new Set(), joins: new Set(), likes: new Set() });
    }
    const bucket = userDayVerses.get(key);
    if (event.event_type === "enter") bucket.enters.add(event.verse_key);
    else if (event.event_type === "join") bucket.joins.add(event.verse_key);
    else if (event.event_type === "like") bucket.likes.add(event.verse_key);
  }

  // Compute pairs (canonical order: a < b)
  const pairBuckets = new Map(); // "day:a:b" -> { co_enter, co_join, co_like }

  for (const { day, enters, joins, likes } of userDayVerses.values()) {
    const addPairs = (verseSet, field) => {
      const arr = [...verseSet].sort();
      for (let i = 0; i < arr.length; i++) {
        for (let j = i + 1; j < arr.length; j++) {
          const pk = `${day}:${arr[i]}:${arr[j]}`;
          if (!pairBuckets.has(pk)) {
            pairBuckets.set(pk, { day, verse_key_a: arr[i], verse_key_b: arr[j], co_enter: 0, co_join: 0, co_like: 0 });
          }
          pairBuckets.get(pk)[field]++;
        }
      }
    };
    addPairs(enters, "co_enter");
    addPairs(joins, "co_join");
    addPairs(likes, "co_like");
  }

  let upserted = 0;
  for (const row of pairBuckets.values()) {
    // Upsert: insert with ON CONFLICT update — safe if script crashes mid-run
    const { error: upsertError } = await supabase
      .from("verse_pair_stats_daily")
      .upsert(row, { onConflict: "day,verse_key_a,verse_key_b" });

    if (upsertError) {
      console.warn(`[batch] pair stats upsert failed:`, upsertError.message);
    } else {
      upserted++;
    }
  }

  console.log(`[batch] Pair stats: ${upserted} day/pair rows written.`);
}

async function main() {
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
