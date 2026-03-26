import { supabase } from "../shared/db.js";
import { logger } from "../shared/logger.js";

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
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .insert(row)
    .select("*")
    .single();

  if (error) throw error;
  return data;
}

export async function updateSeedAsset(assetId, patch) {
  const { data, error } = await supabase
    .from("verse_seed_assets")
    .update(patch)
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
    verse_type: verseType,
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
    .eq("verse_type", verseType)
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

export async function listSuppressedSeedAssetIds({ subAccId, verseType }) {
  const { data, error } = await supabase
    .from("verse_seed_asset_events")
    .select("asset_id")
    .eq("subaccount_id", subAccId)
    .eq("verse_type", verseType)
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
      verse_type: verseType,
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
