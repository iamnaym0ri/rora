// HYBRID CLUB — Phase 6 Open Hours GA Model (backend, DB layer)
//
// Narrow persistence for Open Hours GA:
//   * verse_open_hours_featured_responses
//   * verse_open_hours_streaks
//
// Archive rows are NOT persisted in a generic archive table. Archive reads come
// from closed/archived cadence-linked verse_prompts plus real prompt responses.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const MISSING_TABLE_CODES = new Set(["42P01", "PGRST205", "PGRST204"]);

export const OPEN_HOURS_GA_TABLES_ABSENT = "OPEN_HOURS_GA_TABLES_ABSENT";

export function isMissingOpenHoursGAError(err) {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_TABLE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes("verse_open_hours_") && (msg.includes("does not exist") || msg.includes("schema cache"));
}

const PROMPT_COLS =
  "id, verse_id, recipe_instance_id, text, response_shape, response_options, " +
  "status, opens_at, closes_at, cadence_id, created_by, created_at, updated_at";
const RESPONSE_COLS =
  "id, prompt_id, verse_id, subaccount_id, value, status, created_at, edited_at, updated_at";
const FEATURE_COLS =
  "id, verse_id, recipe_instance_id, cadence_id, prompt_id, response_id, " +
  "featured_by, note, status, featured_at, updated_at";
const STREAK_COLS =
  "verse_id, recipe_instance_id, subaccount_id, current_streak, longest_streak, " +
  "last_participated_prompt_id, last_participated_at, last_cadence_period, updated_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function listArchivePromptRows({ verseId, recipeInstanceId = null, limit = 50 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase
    .from("verse_prompts")
    .select(PROMPT_COLS)
    .eq("verse_id", vid)
    .not("cadence_id", "is", null)
    .in("status", ["closed", "archived"]);
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q
    .order("closes_at", { ascending: false, nullsFirst: false })
    .limit(Math.min(Number(limit) || 50, 200));
  if (error) {
    if (isMissingOpenHoursGAError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function listRitualPromptRowsForStreaks({ verseId, recipeInstanceId = null, limit = 300 }) {
  const vid = num(verseId);
  if (vid == null) return [];
  let q = supabase
    .from("verse_prompts")
    .select(PROMPT_COLS)
    .eq("verse_id", vid)
    .not("cadence_id", "is", null);
  if (recipeInstanceId) q = q.eq("recipe_instance_id", recipeInstanceId);
  const { data, error } = await q.order("opens_at", { ascending: false }).limit(Math.min(Number(limit) || 300, 1000));
  if (error) {
    if (isMissingOpenHoursGAError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function listResponsesForPromptRows({ verseId, promptIds = [], limit = 1000 }) {
  const vid = num(verseId);
  const ids = (Array.isArray(promptIds) ? promptIds : []).filter(Boolean);
  if (vid == null || ids.length === 0) return [];
  const { data, error } = await supabase
    .from("verse_prompt_responses")
    .select(RESPONSE_COLS)
    .eq("verse_id", vid)
    .in("prompt_id", ids)
    .eq("status", "visible")
    .order("created_at", { ascending: false })
    .limit(Math.min(Number(limit) || 1000, 5000));
  if (error) {
    if (isMissingOpenHoursGAError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function listFeaturedResponsesForPrompts({ verseId, promptIds = [] }) {
  const vid = num(verseId);
  const ids = (Array.isArray(promptIds) ? promptIds : []).filter(Boolean);
  if (vid == null || ids.length === 0) return [];
  const { data, error } = await supabase
    .from("verse_open_hours_featured_responses")
    .select(FEATURE_COLS)
    .eq("verse_id", vid)
    .in("prompt_id", ids)
    .eq("status", "featured");
  if (error) {
    if (isMissingOpenHoursGAError(error)) return [];
    throw error;
  }
  return data || [];
}

export async function getFeaturedResponseById({ featureId, verseId }) {
  const vid = num(verseId);
  if (!featureId || vid == null) return null;
  const { data, error } = await supabase
    .from("verse_open_hours_featured_responses")
    .select(FEATURE_COLS)
    .eq("id", featureId)
    .eq("verse_id", vid)
    .maybeSingle();
  if (error) {
    if (isMissingOpenHoursGAError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function upsertFeaturedResponse(row) {
  const vid = num(row?.verse_id);
  if (vid == null || !row?.prompt_id || !row?.response_id) return { ok: false, code: "MISSING_SCOPE" };

  const clearErr = await supabase
    .from("verse_open_hours_featured_responses")
    .update({ status: "cleared", updated_at: new Date().toISOString() })
    .eq("verse_id", vid)
    .eq("prompt_id", row.prompt_id)
    .eq("status", "featured");
  if (clearErr.error) {
    if (isMissingOpenHoursGAError(clearErr.error)) {
      logger.warn({ verseId: vid }, "verse_open_hours_featured_responses table missing — feature not persisted");
      return { ok: false, code: OPEN_HOURS_GA_TABLES_ABSENT };
    }
    throw clearErr.error;
  }

  const { data, error } = await supabase
    .from("verse_open_hours_featured_responses")
    .insert([{ ...row, status: "featured" }])
    .select(FEATURE_COLS)
    .single();
  if (error) {
    if (isMissingOpenHoursGAError(error)) return { ok: false, code: OPEN_HOURS_GA_TABLES_ABSENT };
    throw error;
  }
  return { ok: true, featured: data };
}

export async function clearFeaturedResponse({ verseId, featureId, promptId = null }) {
  const vid = num(verseId);
  if (vid == null || (!featureId && !promptId)) return null;
  let q = supabase
    .from("verse_open_hours_featured_responses")
    .update({ status: "cleared", updated_at: new Date().toISOString() })
    .eq("verse_id", vid)
    .eq("status", "featured");
  if (featureId) q = q.eq("id", featureId);
  if (promptId) q = q.eq("prompt_id", promptId);
  const { data, error } = await q.select(FEATURE_COLS).maybeSingle();
  if (error) {
    if (isMissingOpenHoursGAError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function getStreakRow({ verseId, subaccountId }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (vid == null || sid == null) return null;
  const { data, error } = await supabase
    .from("verse_open_hours_streaks")
    .select(STREAK_COLS)
    .eq("verse_id", vid)
    .eq("subaccount_id", sid)
    .maybeSingle();
  if (error) {
    if (isMissingOpenHoursGAError(error)) return null;
    throw error;
  }
  return data || null;
}

export async function upsertStreakRow({ verseId, subaccountId, recipeInstanceId = null, summary }) {
  const vid = num(verseId);
  const sid = num(subaccountId);
  if (vid == null || sid == null || !summary) return { ok: false, code: "MISSING_SCOPE" };
  const row = {
    verse_id: vid,
    subaccount_id: sid,
    recipe_instance_id: recipeInstanceId || summary.recipeInstanceId || null,
    current_streak: Number(summary.currentStreak) || 0,
    longest_streak: Number(summary.longestStreak) || 0,
    last_participated_prompt_id: summary.lastParticipatedPromptId || null,
    last_participated_at: summary.lastParticipatedAt || null,
    last_cadence_period: summary.lastCadencePeriod || null,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await supabase
    .from("verse_open_hours_streaks")
    .upsert(row, { onConflict: "verse_id,subaccount_id" })
    .select(STREAK_COLS)
    .maybeSingle();
  if (error) {
    if (isMissingOpenHoursGAError(error)) return { ok: false, code: OPEN_HOURS_GA_TABLES_ABSENT };
    throw error;
  }
  return { ok: true, streak: data || row };
}

export async function getTableAvailability() {
  const probe = async (table) => {
    const { error } = await supabase.from(table).select("*", { head: true, count: "exact" }).limit(1);
    return !(error && isMissingOpenHoursGAError(error));
  };
  const [featuredResponses, streaks] = await Promise.all([
    probe("verse_open_hours_featured_responses"),
    probe("verse_open_hours_streaks"),
  ]);
  return { featuredResponses, streaks };
}
