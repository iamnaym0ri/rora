import { supabase } from "../shared/db.js";
import { normalizeSeedVerseType } from "./seedAssetModel.js";

function safePositiveInt(value, fallback = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.max(0, Math.floor(numeric));
}

function normalizeSourcePlatform(value, fallback = "pexels") {
  const raw = String(value || fallback || "").trim().toLowerCase();
  return raw || "pexels";
}

function normalizeNullableTimestamp(value) {
  if (!value) return null;
  const stamp = new Date(value);
  return Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
}

export async function listSeedFetchStates({
  sourcePlatform = "pexels",
  verseType = "aesthetics",
} = {}) {
  const { data, error } = await supabase
    .from("verse_seed_fetch_state")
    .select("*")
    .eq("source_platform", normalizeSourcePlatform(sourcePlatform))
    .eq("verse_type", normalizeSeedVerseType(verseType));

  if (error) throw error;
  return data || [];
}

export async function upsertSeedFetchState({
  sourcePlatform = "pexels",
  verseType = "aesthetics",
  familyKey,
  queryVariant,
  lastPage = 1,
  lastRunAt = null,
  duplicateStreak = 0,
  cooldownUntil = null,
  timesUsed = 0,
  lastResultCount = 0,
}) {
  const row = {
    source_platform: normalizeSourcePlatform(sourcePlatform),
    verse_type: normalizeSeedVerseType(verseType),
    family_key: String(familyKey || "").trim(),
    query_variant: String(queryVariant || "").trim(),
    last_page: Math.max(1, safePositiveInt(lastPage, 1)),
    last_run_at: normalizeNullableTimestamp(lastRunAt),
    duplicate_streak: safePositiveInt(duplicateStreak, 0),
    cooldown_until: normalizeNullableTimestamp(cooldownUntil),
    times_used: safePositiveInt(timesUsed, 0),
    last_result_count: safePositiveInt(lastResultCount, 0),
    updated_at: new Date().toISOString(),
  };

  if (!row.family_key) throw new Error("familyKey is required");
  if (!row.query_variant) throw new Error("queryVariant is required");

  const { data, error } = await supabase
    .from("verse_seed_fetch_state")
    .upsert(row, { onConflict: "source_platform,verse_type,family_key,query_variant" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}
