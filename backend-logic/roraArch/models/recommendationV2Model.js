import {learningCleanupState} from '../services/learningCleanupService.js';
/**
 * Instance-aware data adapter for Verse Hub Recommendation V2.
 *
 * This model never treats a self Verse's template key as identity. All self
 * reads preserve `verses.verse_id`; predefined identity remains in the
 * predefined metadata registry and is enriched from `verses` only for routing.
 */

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

const VERSE_SELECT = [
  "verse_id",
  "owner_user_id",
  "slug",
  "template_key",
  "visibility",
  "status",
  "builder_config",
  "compiled_payload",
  "governance",
  "is_predefined",
  "created_at",
  "founding_at",
].join(", ");

const RECIPE_SELECT = [
  "id",
  "verse_id",
  "archetype_key",
  "recipe_key",
  "variant_key",
  "mode_key",
  "starter_key",
  "status",
  "created_at",
  "updated_at",
].join(", ");

function uniquePositiveIds(values = []) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map((value) => Number(value))
    .filter((value) => Number.isFinite(value) && value > 0))];
}

function chunk(values = [], size = 200) {
  const rows = [];
  for (let index = 0; index < values.length; index += size) rows.push(values.slice(index, index + size));
  return rows;
}

function compactError(error) {
  return { message: error?.message || null, code: error?.code || null };
}

async function safeRows(scope, task) {
  try {
    const { data, error } = await task();
    if (error) throw error;
    return data || [];
  } catch (error) {
    logger.warn({ err: compactError(error), scope }, "Recommendation V2 data source unavailable");
    return [];
  }
}

async function strictRows(scope, task) {
  try {
    const { data, error } = await task();
    if (error) throw error;
    return data || [];
  } catch (error) {
    logger.error({ err: compactError(error), scope }, "Recommendation V2 critical data source unavailable");
    throw error;
  }
}

async function safePagedRows(scope, task, { pageSize = 1000, maxRows = 100000 } = {}) {
  const rows = [];
  while (rows.length < maxRows) {
    const from = rows.length;
    const to = Math.min(maxRows, from + pageSize) - 1;
    const page = await safeRows(`${scope}.page`, () => task(from, to));
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

async function strictPagedRows(scope, task, { pageSize = 1000, maxRows = 100000 } = {}) {
  const rows = [];
  while (rows.length < maxRows) {
    const from = rows.length;
    const to = Math.min(maxRows, from + pageSize) - 1;
    const page = await strictRows(`${scope}.page`, () => task(from, to));
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

export async function getRecommendationVerseFleet() {
  // This is the catalog boundary, so a fixed LIMIT would make later-created
  // Verses invisible to the recommender. Page the complete eligible fleet in a
  // stable primary-key order. Policy filtering still happens in Postgres: the
  // engine never loads private, inactive, predefined, or owner-unapproved
  // self Verses as cross-Verse candidates.
  return strictPagedRows("getRecommendationVerseFleet", (from, to) => supabase
    .from("verses")
    .select(VERSE_SELECT)
    .eq("is_predefined", false)
    .eq("status", "active")
    .eq("visibility", "public")
    .contains("governance", { roraCanRecommend: true })
    .order("verse_id", { ascending: true })
    .range(from, to), {
    pageSize: 1000,
    maxRows: Number.POSITIVE_INFINITY,
  });
}

export async function getPredefinedVerseRows() {
  return safeRows("getPredefinedVerseRows", () => supabase
    .from("verses")
    .select(VERSE_SELECT)
    .eq("is_predefined", true)
    .order("verse_id", { ascending: true })
    .limit(100));
}

export async function getRecipeInstancesByVerseIds(verseIds = []) {
  const ids = uniquePositiveIds(verseIds);
  if (!ids.length) return [];
  const results = [];
  for (const idChunk of chunk(ids)) {
    const rows = await strictPagedRows("getRecipeInstancesByVerseIds", (from, to) => supabase
      .from("verse_recipe_instances")
      .select(RECIPE_SELECT)
      .in("verse_id", idChunk)
      .eq("status", "active")
      .order("verse_id", { ascending: true })
      .order("updated_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to));
    results.push(...rows);
  }
  return results;
}

export async function getVerseRowsByIds(verseIds = [], { strict = false } = {}) {
  const ids = uniquePositiveIds(verseIds);
  if (!ids.length) return [];
  const results = [];
  for (const idChunk of chunk(ids)) {
    const read = strict ? strictRows : safeRows;
    const rows = await read("getVerseRowsByIds", () => supabase
      .from("verses")
      .select(VERSE_SELECT)
      .in("verse_id", idChunk)
      .limit(idChunk.length));
    results.push(...rows);
  }
  return results;
}

export async function getUserRecommendationContext(userId, { includeTasteSignals = true } = {}) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0) {
    return { memberships: [], ownedVerses: [], likedVerseIds: [], verseRows: [], recipeInstances: [] };
  }

  const [memberships, ownedVerses, likes] = await Promise.all([
    strictPagedRows("getUserRecommendationContext.memberships", (from, to) => supabase
      .from("verse_memberships")
      .select("verse_id, role, status, joined_at, created_at")
      .eq("user_id", uid)
      .eq("status", "active")
      .order("joined_at", { ascending: false })
      .order("verse_id", { ascending: false })
      .range(from, to)),
    strictPagedRows("getUserRecommendationContext.owned", (from, to) => supabase
      .from("verses")
      .select(VERSE_SELECT)
      .eq("owner_user_id", uid)
      .eq("is_predefined", false)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .order("verse_id", { ascending: false })
      .range(from, to)),
    includeTasteSignals
      ? strictPagedRows("getUserRecommendationContext.likes", (from, to) => supabase
        .from("profile_verse_likes")
        .select("verse_id, created_at")
        .eq("user_id", uid)
        .order("created_at", { ascending: false })
        .order("verse_id", { ascending: false })
        .range(from, to))
      : Promise.resolve([]),
  ]);

  const verseIds = uniquePositiveIds([
    ...memberships.map((row) => row.verse_id),
    ...ownedVerses.map((row) => row.verse_id),
    ...likes.map((row) => row.verse_id),
  ]);
  const loadedOwnedIds = new Set(ownedVerses.map((row) => Number(row.verse_id)));
  const [missingRows, recipeInstances] = await Promise.all([
    getVerseRowsByIds(verseIds.filter((id) => !loadedOwnedIds.has(id)), { strict: true }),
    includeTasteSignals ? getRecipeInstancesByVerseIds(verseIds) : Promise.resolve([]),
  ]);
  const verseRows = [...ownedVerses, ...missingRows];

  return {
    memberships,
    ownedVerses,
    likes,
    likedVerseIds: likes.map((row) => Number(row.verse_id)).filter(Number.isFinite),
    verseRows,
    recipeInstances,
  };
}

export async function getUserRecommendationEvents(userId, windowDays = 180, limit = Number.POSITIVE_INFINITY) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0) return [];
  const days = Math.max(1, Math.min(Number(windowDays) || 180, 730));
  const cleanup = await learningCleanupState(uid);
  if (cleanup.pending) return [];
  const cutoff = new Date(Math.max(Date.now() - days * 86400000, Date.parse(cleanup.erased_before) || 0)).toISOString();
  const requestedLimit = Number(limit);
  const maxRows = Number.isFinite(requestedLimit)
    ? Math.max(1, Math.trunc(requestedLimit))
    : Number.POSITIVE_INFINITY;
  return strictPagedRows("getUserRecommendationEvents", (from, to) => supabase
    .from("verse_hub_events")
    .select("id, verse_key, event_type, surface, context, created_at")
    .eq("user_id", uid)
    .gte("created_at", cutoff)
    // Ascending append order keeps offset paging stable when a newer event is
    // inserted while the snapshot is being built.
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(from, to), { pageSize: 1000, maxRows });
}

export async function getCandidateMetricRows(verseIds = []) {
  const ids = uniquePositiveIds(verseIds);
  if (!ids.length) return { memberships: [], likes: [], posts: [] };
  const memberships = [];
  const likes = [];
  const posts = [];

  for (const idChunk of chunk(ids, 150)) {
    const [membershipRows, likeRows, postRows] = await Promise.all([
      safePagedRows("getCandidateMetricRows.memberships", (from, to) => supabase
        .from("verse_memberships")
        .select("verse_id, user_id, joined_at")
        .in("verse_id", idChunk)
        .eq("status", "active")
        .order("verse_id", { ascending: true })
        .order("user_id", { ascending: true })
        .range(from, to)),
      safePagedRows("getCandidateMetricRows.likes", (from, to) => supabase
        .from("profile_verse_likes")
        .select("verse_id, user_id, created_at")
        .in("verse_id", idChunk)
        .order("verse_id", { ascending: true })
        .order("user_id", { ascending: true })
        .range(from, to)),
      safePagedRows("getCandidateMetricRows.posts", (from, to) => supabase
        .from("rora_posts")
        .select("verse_id, view_count, created_at")
        .in("verse_id", idChunk.map(String))
        .order("verse_id", { ascending: true })
        .order("created_at", { ascending: true })
        .range(from, to)),
    ]);
    memberships.push(...membershipRows);
    likes.push(...likeRows);
    posts.push(...postRows);
  }
  return { memberships, likes, posts };
}

export async function getCollaborativeMembershipData(
  seedVerseIds = [],
  candidateVerseIds = [],
  userId = null,
  excludedUserIds = [],
) {
  const seeds = uniquePositiveIds(seedVerseIds);
  const candidates = new Set(uniquePositiveIds(candidateVerseIds));
  const excluded = new Set(uniquePositiveIds(excludedUserIds));
  excluded.add(Number(userId));
  if (!seeds.length || !candidates.size) return { neighborStrength: {}, candidateStrength: {} };

  const sharedRows = [];
  for (const seedChunk of chunk(seeds, 150)) {
    const rows = await safePagedRows("getCollaborativeMembershipData.shared", (from, to) => supabase
      .from("verse_memberships")
      .select("verse_id, user_id")
      .in("verse_id", seedChunk)
      .eq("status", "active")
      .order("verse_id", { ascending: true })
      .order("user_id", { ascending: true })
      .range(from, to));
    sharedRows.push(...rows);
  }

  const neighborStrength = {};
  for (const row of sharedRows) {
    const neighborId = Number(row.user_id);
    if (!Number.isFinite(neighborId) || excluded.has(neighborId)) continue;
    neighborStrength[neighborId] = Math.min(3, (neighborStrength[neighborId] || 0) + 1);
  }
  const neighborIds = Object.keys(neighborStrength).map(Number).filter(Number.isFinite);
  if (!neighborIds.length) return { neighborStrength, candidateStrength: {} };

  const candidateStrength = {};
  for (const neighborChunk of chunk(neighborIds, 150)) {
    const rows = await safePagedRows("getCollaborativeMembershipData.neighbors", (from, to) => supabase
      .from("verse_memberships")
      .select("verse_id, user_id")
      .in("user_id", neighborChunk)
      .eq("status", "active")
      .order("user_id", { ascending: true })
      .order("verse_id", { ascending: true })
      .range(from, to));
    for (const row of rows) {
      const verseId = Number(row.verse_id);
      const neighborId = Number(row.user_id);
      if (!candidates.has(verseId)) continue;
      candidateStrength[verseId] = (candidateStrength[verseId] || 0) + Number(neighborStrength[neighborId] || 0);
    }
  }

  return { neighborStrength, candidateStrength };
}

export async function getFriendCandidateMemberships(friendIds = [], candidateVerseIds = []) {
  const friends = uniquePositiveIds(friendIds);
  const candidates = new Set(uniquePositiveIds(candidateVerseIds));
  if (!friends.length || !candidates.size) return [];
  const results = [];
  for (const friendChunk of chunk(friends, 150)) {
    const rows = await safePagedRows("getFriendCandidateMemberships", (from, to) => supabase
      .from("verse_memberships")
      .select("verse_id, user_id")
      .in("user_id", friendChunk)
      .eq("status", "active")
      .order("user_id", { ascending: true })
      .order("verse_id", { ascending: true })
      .range(from, to));
    results.push(...rows.filter((row) => candidates.has(Number(row.verse_id))));
  }
  return results;
}

export async function persistUserTasteProfile(userId, profile = {}) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0) throw new Error("valid user id required");
  const { data, error } = await supabase.rpc("persist_verse_user_taste_profile_v1", {
    p_user_id: Math.trunc(uid),
    p_model_version: profile.modelVersion,
    p_feature_schema_version: profile.featureSchemaVersion,
    p_taste_vector: profile.tasteVector || {},
    p_source_summary: profile.sourceSummary || {},
    p_created_recipe_keys: profile.createdRecipeKeys || [],
    p_joined_recipe_keys: profile.joinedRecipeKeys || [],
    p_source_fingerprint: profile.sourceFingerprint,
    p_through_event_id: profile.throughEventId || null,
    p_through_event_at: profile.throughEventAt || null,
    p_reason: profile.reason || "rebuild",
    p_capture_checkpoint: profile.captureCheckpoint === true,
    p_computed_at: profile.computedAt || new Date().toISOString(),
    p_retain_days: 730,
  });
  if (error) {
    logger.warn({ err: compactError(error), userId: uid }, "Recommendation taste profile persistence failed");
    throw error;
  }
  return Array.isArray(data) ? (data[0] || null) : data;
}

export async function deleteUserTasteHistory(userId) {
  const uid = Number(userId);
  if (!Number.isFinite(uid) || uid <= 0) return;
  const [checkpointDelete, profileDelete] = await Promise.all([
    supabase.from("verse_user_taste_checkpoints").delete().eq("user_id", Math.trunc(uid)),
    supabase.from("verse_user_taste_profiles").delete().eq("user_id", Math.trunc(uid)),
  ]);
  if (checkpointDelete.error) throw checkpointDelete.error;
  if (profileDelete.error) throw profileDelete.error;
}

export async function cleanupExpiredTasteCheckpoints(now = new Date()) {
  const cutoff = now instanceof Date ? now.toISOString() : new Date(now).toISOString();
  const { data, error } = await supabase
    .from("verse_user_taste_checkpoints")
    .delete()
    .lt("retain_until", cutoff)
    .select("id");
  if (error) throw error;
  return Array.isArray(data) ? data.length : 0;
}
