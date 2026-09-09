// SELF-VERSE SIGNALS — Phase 4A Model (backend, DB layer)
// Owner: the single reader/writer for the three generic self-verse signal
// tables (self_verse_signal_events / self_verse_interest_profiles /
// self_verse_target_signal_stats) plus the narrow verse-scoped target reads
// the access resolver needs (the rora_posts row for a post target).
//
// Mirrors resourcePackModel.js: every function takes an injectable
// `db = supabase` (so contract tests run against a fake chainable client),
// every read/write is scoped by verse_id + recipe_key, and missing tables
// degrade gracefully (PGRST205 / 42P01 → honest "signal store absent" rather
// than a 500). The SQL for the tables lives at
// backend-logic/scripts/sql/2026-07-08_self_verse_signals.sql.
//
// FORBIDDEN (Phase 4A brief): this module never touches the legacy Aesthetic
// Verse tables — verse_feed_events, verse_feed_user_profiles,
// verse_feed_post_features, verse_feed_impressions, verse_embedding_jobs,
// verse_aesthetics_seed, verse_seed_asset_features — and never keys anything
// by verse_type.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export const SIGNAL_STORE_ABSENT = "SIGNAL_STORE_ABSENT";

const EVENTS_TABLE = "self_verse_signal_events";
const PROFILES_TABLE = "self_verse_interest_profiles";
const TARGET_STATS_TABLE = "self_verse_target_signal_stats";

const PROFILE_COLS =
  "verse_id, recipe_key, viewer_user_id, viewer_subaccount_id, profile, " +
  "interest_tags, media_type_weights, creator_affinities, prompt_affinities, " +
  "negative_signals, suppression_summary, last_event_at, created_at, updated_at";

const TARGET_STATS_COLS =
  "verse_id, recipe_key, target_type, target_id, aggregate_signals, " +
  "positive_score, negative_score, trend_score, freshness_score, safety_state, " +
  "last_event_at, recomputed_at, created_at, updated_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function isMissingTableError(err, tableHint = "self_verse_") {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes(tableHint) && (msg.includes("does not exist") || msg.includes("schema cache"));
}

// ─── Signal events ───────────────────────────────────────────────────────────

export async function insertSignalEvent(row, db = supabase) {
  const { data, error } = await db.from(EVENTS_TABLE).insert([row]).select("id, created_at").single();
  if (error) {
    if (isMissingTableError(error)) {
      logger.warn(
        { verseId: row?.verse_id, recipeKey: row?.recipe_key },
        "self_verse_signal_events table missing — signal not persisted"
      );
      return { ok: false, code: SIGNAL_STORE_ABSENT };
    }
    return { ok: false, code: error.code || "SIGNAL_EVENT_INSERT_FAILED", error };
  }
  return { ok: true, event: data };
}

// ─── Interest profiles ───────────────────────────────────────────────────────

export async function getInterestProfile({ verseId, recipeKey, viewerSubaccountId }, db = supabase) {
  const { data, error } = await db
    .from(PROFILES_TABLE)
    .select(PROFILE_COLS)
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("viewer_subaccount_id", num(viewerSubaccountId))
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_PROFILE_READ_FAILED", error };
  }
  if (data) {
    const { data: allowed, error: gateError } = await db.rpc('account_learning_allowed', { p_user_id: data.viewer_user_id });
    if (gateError) return { ok: false, code: 'LEARNING_STATE_UNAVAILABLE' };
    if (!allowed) return { ok: true, profile: null };
  }
  return { ok: true, profile: data || null };
}

export async function upsertInterestProfile(row, db = supabase) {
  const { data, error } = await db
    .from(PROFILES_TABLE)
    .upsert(row, { onConflict: "verse_id,recipe_key,viewer_subaccount_id" })
    .select(PROFILE_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_PROFILE_UPSERT_FAILED", error };
  }
  return { ok: true, profile: data };
}

// ─── Target signal stats ─────────────────────────────────────────────────────

export async function getTargetSignalStats({ verseId, recipeKey, targetType, targetId }, db = supabase) {
  const { data, error } = await db
    .from(TARGET_STATS_TABLE)
    .select(TARGET_STATS_COLS)
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("target_type", String(targetType))
    .eq("target_id", String(targetId))
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_TARGET_STATS_READ_FAILED", error };
  }
  return { ok: true, stats: data || null };
}

export async function upsertTargetSignalStats(row, db = supabase) {
  const { data, error } = await db
    .from(TARGET_STATS_TABLE)
    .upsert(row, { onConflict: "verse_id,recipe_key,target_type,target_id" })
    .select(TARGET_STATS_COLS)
    .single();
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_TARGET_STATS_UPSERT_FAILED", error };
  }
  return { ok: true, stats: data };
}

/**
 * BACKEND-PRIVATE batch target-stat read for the ranker. Reads the aggregate
 * stat rows for a set of post targets in ONE scoped query (verse + recipe +
 * target_type + target_id IN …). Returns a { targetId → statsRow } map. Never
 * exposed by any route — the ranking service consumes it internally.
 */
export async function listTargetSignalStatsForTargets(
  { verseId, recipeKey, targetType = "post", targetIds = [] },
  db = supabase
) {
  const ids = (Array.isArray(targetIds) ? targetIds : []).map((v) => String(v)).filter(Boolean);
  if (ids.length === 0) return { ok: true, statsByTarget: {} };
  const { data, error } = await db
    .from(TARGET_STATS_TABLE)
    .select(TARGET_STATS_COLS)
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("target_type", String(targetType))
    .in("target_id", ids);
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_TARGET_STATS_BATCH_FAILED", error };
  }
  const statsByTarget = {};
  for (const row of data || []) statsByTarget[String(row.target_id)] = row;
  return { ok: true, statsByTarget };
}

/**
 * BACKEND-PRIVATE recent-positive-target read for the ranker's vector affinity.
 * Returns the viewer's most recently POSITIVELY-engaged post target ids in
 * this scope (event_type IN the caller-supplied positive set, weight > 0),
 * newest first, de-duplicated. Only post targets (the only feature-bearing
 * target in Phase 5). Scoped by verse + recipe + viewer_subaccount_id — one
 * viewer's history can never seed another viewer's ranking.
 */
export async function listRecentPositiveTargetIdsForViewer(
  { verseId, recipeKey, viewerSubaccountId, positiveEventTypes = [], limit = 40, scanLimit = 200 },
  db = supabase
) {
  const types = (Array.isArray(positiveEventTypes) ? positiveEventTypes : []).map(String).filter(Boolean);
  if (types.length === 0) return { ok: true, targetIds: [] };
  let q = db
    .from(EVENTS_TABLE)
    .select("target_id, event_type, weight, created_at")
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("viewer_subaccount_id", num(viewerSubaccountId))
    .eq("target_type", "post")
    .in("event_type", types)
    .gt("weight", 0)
    .order("created_at", { ascending: false })
    .limit(Math.min(Math.max(1, scanLimit), 500));
  const { data, error } = await q;
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_RECENT_POSITIVE_FAILED", error };
  }
  const seen = new Set();
  const out = [];
  for (const row of data || []) {
    const id = String(row.target_id);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= Math.min(Math.max(1, limit), 200)) break;
  }
  return { ok: true, targetIds: out };
}

/**
 * Set a target's aggregate safety_state (moderation cleanup). A plain UPDATE:
 * if no stats row exists (target never accumulated signals) it no-ops, which
 * is correct — there is no aggregate influence to neutralize. The ranker
 * additionally excludes moderated targets at read time, so this is defense in
 * depth, not the sole guard.
 */
export async function setTargetSignalStatsSafetyState(
  { verseId, recipeKey, targetType, targetId, safetyState },
  db = supabase
) {
  const { data, error } = await db
    .from(TARGET_STATS_TABLE)
    .update({ safety_state: safetyState ? String(safetyState) : null, updated_at: new Date().toISOString() })
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("target_type", String(targetType))
    .eq("target_id", String(targetId))
    .select("target_id");
  if (error) {
    if (isMissingTableError(error)) return { ok: false, code: SIGNAL_STORE_ABSENT };
    return { ok: false, code: error.code || "SIGNAL_TARGET_SAFETY_UPDATE_FAILED", error };
  }
  return { ok: true, updated: (data || []).length };
}

// ─── Target reads (access resolver inputs) ───────────────────────────────────

// The narrow rora_posts projection the access gate needs: instance scope
// (verse_id), post visibility, the author identity, and the metadata that
// yields recipe traits. Never returns media/urls — the signal path never
// serves content.
export async function fetchSignalTargetPost(postId, db = supabase) {
  const { data, error } = await db
    .from("rora_posts")
    .select("id, verse_id, visibility, metadata, verse_subaccount_id, user_id")
    .eq("id", String(postId))
    .maybeSingle();
  if (error) return { ok: false, code: error.code || "SIGNAL_TARGET_POST_READ_FAILED", error };
  return { ok: true, post: data || null };
}
