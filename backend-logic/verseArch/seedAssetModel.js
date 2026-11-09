import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

export function normalizeSeedVerseType(value, fallback = "aesthetics") {
  const raw = String(value || fallback || "").trim().toLowerCase();
  if (!raw) return String(fallback || "aesthetics").trim().toLowerCase();
  if (raw === "aesthetic") return "aesthetics";
  return raw;
}

function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(String(value || "").trim());
}

function uniqueStrings(values) {
  return [...new Set((Array.isArray(values) ? values : []).map((value) => String(value || "").trim()).filter(Boolean))];
}

export async function getSeedAssetBySource({ sourcePlatform, sourceAssetId }) {
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .select("*")
    .eq("source_platform", String(sourcePlatform || "").trim())
    .eq("source_asset_id", String(sourceAssetId || "").trim())
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

export async function insertSeedAsset(row) {
  const normalizedRow = {
    ...(row || {}),
    verse_type: normalizeSeedVerseType(row?.verse_type),
  };

  const { data, error } = await supabase
    .from("verse_seed_assets")
    .insert(normalizedRow)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateSeedAsset(assetId, patch) {
  const normalizedPatch = patch?.verse_type
    ? { ...patch, verse_type: normalizeSeedVerseType(patch.verse_type) }
    : patch;

  const { data, error } = await supabase
    .from("verse_seed_assets")
    .update(normalizedPatch)
    .eq("id", assetId)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function getSeedAssetById(assetId) {
  if (!isUuid(assetId)) return null;
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .select("*")
    .eq("id", assetId)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

export async function listPromotableSeedAssets({
  verseType,
  limit = 100,
  onlyMissingPromotedPost = true,
} = {}) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 500));

  let query = supabase
    .from("verse_seed_assets")
    .select("*")
    .eq("verse_type", normalizeSeedVerseType(verseType))
    .eq("status", "processed")
    .eq("moderation_status", "approved")
    .eq("feed_eligible", true)
    .order("published_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (onlyMissingPromotedPost) {
    query = query.is("promoted_post_id", null);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function getSeedAssetFeatures(assetId) {
  if (!isUuid(assetId)) return null;
  const { data, error } = await supabase
    .from("verse_seed_asset_features")
    .select("*")
    .eq("asset_id", assetId)
    .maybeSingle();

  if (error) throw error;
  return data || null;
}

export async function upsertSeedEmbeddingJob({
  assetId,
  verseType,
  payload = {},
  status = "pending",
  priority = 100,
}) {
  const row = {
    asset_id: assetId,
    verse_type: normalizeSeedVerseType(verseType),
    payload,
    status,
    priority,
    attempt_count: 0,
    claimed_by: null,
    claimed_at: null,
    last_error: null,
    available_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("verse_seed_embedding_jobs")
    .upsert(row, { onConflict: "asset_id" })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function countPendingSeedEmbeddingJobs({ verseType = null } = {}) {
  let query = supabase
    .from("verse_seed_embedding_jobs")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");

  if (verseType) query = query.eq("verse_type", normalizeSeedVerseType(verseType));

  const { count, error } = await query;
  if (error) throw error;
  return Number(count || 0);
}

export async function repairLegacySeedVerseTypes({ from = "aesthetic", to = "aesthetics" } = {}) {
  const fromType = String(from || "").trim().toLowerCase();
  const toType = normalizeSeedVerseType(to);
  if (!fromType || fromType === toType) return [];

  const tables = [
    "verse_seed_assets",
    "verse_seed_asset_features",
    "verse_seed_embedding_jobs",
    "verse_seed_asset_events",
    "verse_seed_fetch_state",
  ];

  const results = [];

  for (const table of tables) {
    const { count, error: countError } = await supabase
      .from(table)
      .select("verse_type", { count: "exact", head: true })
      .eq("verse_type", fromType);

    if (countError) throw countError;

    const affected = Number(count || 0);
    if (!affected) {
      results.push({ table, updated: 0 });
      continue;
    }

    const { error: updateError } = await supabase
      .from(table)
      .update({ verse_type: toType })
      .eq("verse_type", fromType);

    if (updateError) throw updateError;
    results.push({ table, updated: affected });
  }

  return results;
}

// PLATFORM-SWEEP 2.2.8 ("Pexels as posts"): the attribution of the posts a page shows, by the authoritative link
// (verse_seed_assets.promoted_post_id, unique). Only the public credit fields; one indexed read per page.
export async function listSeedAssetsByPromotedPostIds(postIds = []) {
  const ids = [...new Set((Array.isArray(postIds) ? postIds : [])
    .map((value) => Number(value)).filter((value) => Number.isSafeInteger(value) && value > 0))];
  if (!ids.length) return [];
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .select("id, promoted_post_id, source_platform, source_page_url, creator_name, creator_url, license_type, license_url, attribution_text, curated_label")
    .in("promoted_post_id", ids);
  if (error) throw error;
  return data || [];
}

export async function listSeedAssetPromotedPostIds(assetIds = []) {
  const ids = uniqueStrings(assetIds).filter(isUuid);
  if (!ids.length) return [];
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .select("id, promoted_post_id")
    .in("id", ids);
  if (error) throw error;
  return (data || []).map((row) => Number(row?.promoted_post_id || 0)).filter((value) => value > 0);
}

export async function listSeedAssetFeatureSources({
  verseType,
  limit = 120,
  feedEligibleOnly = false,
}) {
  const safeLimit = Math.max(1, Math.min(Number(limit) || 120, 500));
  let query = supabase
    .from("verse_builder_feature_sources")
    .select("*")
    .eq("entity_type", "seed_asset")
    .eq("verse_type", normalizeSeedVerseType(verseType))
    .eq("moderation_status", "approved")
    .order("source_published_at", { ascending: false })
    .limit(safeLimit);

  if (feedEligibleOnly) query = query.eq("feed_eligible", true);

  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

export async function getSeedAssetViewerState({ subAccId, assetIds = [] }) {
  const uniqueIds = uniqueStrings(assetIds).filter(isUuid);
  if (!uniqueIds.length) return new Map();

  const { data, error } = await supabase
    .from("verse_seed_asset_events")
    .select("asset_id, event_type")
    .eq("subaccount_id", subAccId)
    .in("asset_id", uniqueIds)
    .in("event_type", ["like", "save", "hide", "dismiss"]);

  if (error) throw error;

  const map = new Map();
  for (const assetId of uniqueIds) {
    map.set(assetId, {
      likedByMe: false,
      savedByMe: false,
      hiddenByMe: false,
      dismissedByMe: false,
    });
  }

  for (const row of data || []) {
    const state = map.get(String(row.asset_id));
    if (!state) continue;
    if (row.event_type === "like") state.likedByMe = true;
    else if (row.event_type === "save") state.savedByMe = true;
    else if (row.event_type === "hide") state.hiddenByMe = true;
    else if (row.event_type === "dismiss") state.dismissedByMe = true;
  }

  return map;
}

export async function getSeedAssetEventCounts({ assetId }) {
  if (!isUuid(assetId)) {
    return {
      likes: 0,
      saves: 0,
      views: 0,
      opens: 0,
    };
  }

  const { data, error } = await supabase
    .from("verse_seed_asset_events")
    .select("event_type")
    .eq("asset_id", assetId)
    .in("event_type", ["like", "save", "view", "open"]);

  if (error) throw error;

  const counts = {
    likes: 0,
    saves: 0,
    views: 0,
    opens: 0,
  };

  for (const row of data || []) {
    if (row?.event_type === "like") counts.likes += 1;
    else if (row?.event_type === "save") counts.saves += 1;
    else if (row?.event_type === "view") counts.views += 1;
    else if (row?.event_type === "open") counts.opens += 1;
  }

  return counts;
}

export async function listSuppressedSeedAssetIds({ subAccId, verseType }) {
  const { data, error } = await supabase
    .from("verse_seed_asset_events")
    .select("asset_id")
    .eq("subaccount_id", subAccId)
    .eq("verse_type", normalizeSeedVerseType(verseType))
    .in("event_type", ["hide", "dismiss"]);

  if (error) throw error;
  return uniqueStrings((data || []).map((row) => row.asset_id)).filter(isUuid);
}

export async function hasSeedAssetEvent({ subAccId, assetId, eventType }) {
  const { data, error } = await supabase
    .from("verse_seed_asset_events")
    .select("id")
    .eq("subaccount_id", subAccId)
    .eq("asset_id", assetId)
    .eq("event_type", eventType)
    .limit(1);

  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

export async function insertSeedAssetEvent({
  verseType,
  assetId,
  subAccId,
  eventType,
  eventValue = null,
  metadata = {},
}) {
  const { data, error } = await supabase
    .from("verse_seed_asset_events")
    .insert({
      verse_type: normalizeSeedVerseType(verseType),
      asset_id: assetId,
      subaccount_id: subAccId,
      event_type: eventType,
      event_value: eventValue,
      metadata,
    })
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function logSeedAssetTasteBridge({
  subAccId,
  verseType,
  assetId,
  eventType,
  metadata = {},
}) {
  logger.info(
    {
      context: "seedAssetTasteBridge",
      subAccId,
      verseType,
      assetId,
      eventType,
      metadata,
    },
    "Seed asset signal recorded for future taste-bridge consumption"
  );
  return true;
}
