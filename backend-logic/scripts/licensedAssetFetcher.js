import {fetchPublicAsset} from '../shared/publicAssetFetch.js';
import { assertLegalServingReady } from "../../shared/legal/releaseGuard.mjs";
import "dotenv/config";
import crypto from "crypto";
import path from "path";
import axios from "axios";
import { fileURLToPath } from "url";
import { logger } from "../shared/logger.js";
import { uploadToBucket } from "../shared/mediaUpload.js";
import {
  getSeedAssetBySource,
  insertSeedAsset,
  normalizeSeedVerseType,
  repairLegacySeedVerseTypes,
  updateSeedAsset,
  upsertSeedEmbeddingJob,
} from "../verseArch/seedAssetModel.js";
import {
  listSeedFetchStates,
  upsertSeedFetchState,
} from "../verseArch/seedFetchStateModel.js";
import { fetchPexelsAssets } from "../verseArch/seedAssets/pexelsAdapter.js";
import { getPexelsAestheticFamilyRegistry } from "../verseArch/seedAssets/pexelsSeedRegistry.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const SOURCE_PLATFORM = "pexels";
const DUPLICATE_HEAVY_RATIO = 0.8;

function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (const arg of argv) {
    const match = arg.match(/^--([^=]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

function envFlag(name, fallback = false) {
  const raw = String(process.env[name] ?? "").trim().toLowerCase();
  if (!raw) return fallback;
  return raw === "1" || raw === "true" || raw === "yes" || raw === "on";
}

function safeNumber(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function toIsoOrNull(value) {
  if (!value) return null;
  const stamp = new Date(value);
  return Number.isNaN(stamp.getTime()) ? null : stamp.toISOString();
}

function toMillis(value, fallback = Number.NEGATIVE_INFINITY) {
  if (!value) return fallback;
  const stamp = new Date(value);
  const ms = stamp.getTime();
  return Number.isFinite(ms) ? ms : fallback;
}

function addHours(date, hours) {
  const base = new Date(date);
  base.setTime(base.getTime() + (Math.max(0, Number(hours) || 0) * 60 * 60 * 1000));
  return base;
}

function sha1(value) {
  return crypto.createHash("sha1").update(String(value)).digest("hex");
}

function stableAssetFingerprint(asset) {
  return sha1(JSON.stringify({
    imageUrl: asset.imageUrl,
    thumbUrl: asset.thumbUrl,
    captionRaw: asset.captionRaw,
    tagsRaw: asset.tagsRaw,
    attributionText: asset.attributionText,
    creatorName: asset.creatorName,
    creatorUrl: asset.creatorUrl,
    licenseType: asset.licenseType,
    licenseUrl: asset.licenseUrl,
    sourcePageUrl: asset.sourcePageUrl,
    sourceUrl: asset.sourceUrl,
  }));
}

function variantStateKey(familyKey, queryVariant) {
  return `${String(familyKey || "").trim()}::${String(queryVariant || "").trim()}`;
}

function normalizeVariantState(row, verseType) {
  return {
    source_platform: SOURCE_PLATFORM,
    verse_type: normalizeSeedVerseType(row?.verse_type || verseType),
    family_key: String(row?.family_key || "").trim(),
    query_variant: String(row?.query_variant || "").trim(),
    last_page: Math.max(1, Number(row?.last_page) || 1),
    last_run_at: toIsoOrNull(row?.last_run_at),
    duplicate_streak: Math.max(0, Number(row?.duplicate_streak) || 0),
    cooldown_until: toIsoOrNull(row?.cooldown_until),
    times_used: Math.max(0, Number(row?.times_used) || 0),
    last_result_count: Math.max(0, Number(row?.last_result_count) || 0),
  };
}

function buildFetchStateMap(rows, verseType) {
  const map = new Map();
  for (const row of rows || []) {
    const normalized = normalizeVariantState(row, verseType);
    map.set(variantStateKey(normalized.family_key, normalized.query_variant), normalized);
  }
  return map;
}

function getVariantState(stateMap, { verseType, familyKey, queryVariant }) {
  const key = variantStateKey(familyKey, queryVariant);
  return stateMap.get(key) || normalizeVariantState({
    family_key: familyKey,
    query_variant: queryVariant,
    last_page: 1,
    duplicate_streak: 0,
    times_used: 0,
    last_result_count: 0,
  }, verseType);
}

function setVariantState(stateMap, verseType, row) {
  const normalized = normalizeVariantState(row, verseType);
  stateMap.set(variantStateKey(normalized.family_key, normalized.query_variant), normalized);
  return normalized;
}

function isCooldownActive(state, now) {
  const untilMs = toMillis(state?.cooldown_until, Number.NEGATIVE_INFINITY);
  return Number.isFinite(untilMs) && untilMs > now.getTime();
}

function summarizeFamilyForOrdering(family, stateMap, now, verseType) {
  const states = family.variants.map((queryVariant) => {
    const state = getVariantState(stateMap, {
      verseType,
      familyKey: family.key,
      queryVariant,
    });

    return {
      queryVariant,
      state,
      cooldownActive: isCooldownActive(state, now),
      lastRunMs: toMillis(state.last_run_at),
      timesUsed: Number(state.times_used || 0),
      duplicateStreak: Number(state.duplicate_streak || 0),
    };
  });

  const available = states.filter((entry) => !entry.cooldownActive);
  const pool = available.length ? available : states;
  const best = [...pool].sort((a, b) => {
    if (a.lastRunMs !== b.lastRunMs) return a.lastRunMs - b.lastRunMs;
    if (a.timesUsed !== b.timesUsed) return a.timesUsed - b.timesUsed;
    if (a.duplicateStreak !== b.duplicateStreak) return a.duplicateStreak - b.duplicateStreak;
    return a.queryVariant.localeCompare(b.queryVariant);
  })[0];

  return {
    family,
    availableCount: available.length,
    neverUsedCount: available.filter((entry) => !entry.state.last_run_at).length,
    bestLastRunMs: best?.lastRunMs ?? Number.NEGATIVE_INFINITY,
    totalTimesUsed: pool.reduce((sum, entry) => sum + entry.timesUsed, 0),
    totalDuplicateStreak: pool.reduce((sum, entry) => sum + entry.duplicateStreak, 0),
  };
}

function orderFamiliesForRun(registry, stateMap, now, verseType) {
  return registry
    .map((family) => summarizeFamilyForOrdering(family, stateMap, now, verseType))
    .sort((a, b) => {
      if (a.availableCount !== b.availableCount) return b.availableCount - a.availableCount;
      if (a.neverUsedCount !== b.neverUsedCount) return b.neverUsedCount - a.neverUsedCount;
      if (a.bestLastRunMs !== b.bestLastRunMs) return a.bestLastRunMs - b.bestLastRunMs;
      if (a.totalTimesUsed !== b.totalTimesUsed) return a.totalTimesUsed - b.totalTimesUsed;
      if (a.totalDuplicateStreak !== b.totalDuplicateStreak) return a.totalDuplicateStreak - b.totalDuplicateStreak;
      return a.family.key.localeCompare(b.family.key);
    })
    .map((entry) => entry.family);
}

function getVariantCandidates({
  family,
  stateMap,
  runState,
  now,
  verseType,
  variantsPerRun,
}) {
  const distinctVariantLimitReached = runState.usedVariants.size >= variantsPerRun;

  return family.variants
    .map((queryVariant) => {
      const state = getVariantState(stateMap, {
        verseType,
        familyKey: family.key,
        queryVariant,
      });
      const key = variantStateKey(family.key, queryVariant);
      const usedThisRun = runState.usedVariants.has(key);
      return {
        familyKey: family.key,
        key,
        queryVariant,
        state,
        usedThisRun,
        cooldownActive: isCooldownActive(state, now),
        lastRunMs: toMillis(state.last_run_at),
        timesUsed: Number(state.times_used || 0),
        duplicateStreak: Number(state.duplicate_streak || 0),
      };
    })
    .filter((entry) => !entry.cooldownActive)
    .filter((entry) => !distinctVariantLimitReached || entry.usedThisRun)
    .sort((a, b) => {
      if (a.usedThisRun !== b.usedThisRun) return a.usedThisRun ? 1 : -1;
      if (a.lastRunMs !== b.lastRunMs) return a.lastRunMs - b.lastRunMs;
      if (a.timesUsed !== b.timesUsed) return a.timesUsed - b.timesUsed;
      if (a.duplicateStreak !== b.duplicateStreak) return a.duplicateStreak - b.duplicateStreak;
      return a.queryVariant.localeCompare(b.queryVariant);
    });
}

function ensureFamilyRuntime(runState, familyKey) {
  if (!runState.familyRuntime.has(familyKey)) {
    runState.familyRuntime.set(familyKey, {
      attempts: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      duplicates: 0,
    });
  }
  return runState.familyRuntime.get(familyKey);
}

function addNextFamily(familyOrder, selectedFamilies, selectedKeys, familyCursor, selectionLog) {
  let cursor = familyCursor;
  while (cursor < familyOrder.length) {
    const family = familyOrder[cursor];
    cursor += 1;
    if (selectedKeys.has(family.key)) continue;
    selectedFamilies.push(family);
    selectedKeys.add(family.key);
    selectionLog.push(family.key);
    return cursor;
  }
  return cursor;
}

function getFamilyCandidates({
  selectedFamilies,
  stateMap,
  runState,
  now,
  verseType,
  variantsPerRun,
  familyInsertCap,
  allowOverCap = false,
}) {
  return selectedFamilies
    .map((family, index) => {
      const runtime = ensureFamilyRuntime(runState, family.key);
      const variants = getVariantCandidates({
        family,
        stateMap,
        runState,
        now,
        verseType,
        variantsPerRun,
      });

      return {
        family,
        variants,
        runtime,
        selectedIndex: index,
        underCap: runtime.inserted < familyInsertCap,
      };
    })
    .filter((entry) => entry.variants.length > 0)
    .filter((entry) => allowOverCap || entry.underCap)
    .sort((a, b) => {
      if ((a.runtime.attempts === 0) !== (b.runtime.attempts === 0)) return a.runtime.attempts === 0 ? -1 : 1;
      if (a.runtime.inserted !== b.runtime.inserted) return a.runtime.inserted - b.runtime.inserted;
      if (a.runtime.attempts !== b.runtime.attempts) return a.runtime.attempts - b.runtime.attempts;
      return a.selectedIndex - b.selectedIndex;
    });
}

async function triggerSeedEmbedWorkerProcess({ maxJobs = 3, maxSeconds = 60 } = {}) {
  const baseUrl = String(process.env.EMBED_WORKER_URL || process.env.RORA_EMBED_WORKER_URL || "").trim();
  const authToken = String(process.env.EMBED_WORKER_TOKEN || "").trim();

  if (!baseUrl) {
    logger.warn({ context: "licensedAssetFetcher.workerWake" }, "EMBED_WORKER_URL missing, cannot wake worker");
    return false;
  }

  const endpoint = `${baseUrl.replace(/\/+$/, "")}/process`;

  try {
    const response = await axios.post(endpoint, null, {
      params: {
        max_jobs: Math.max(1, Math.min(Number(maxJobs) || 3, 50)),
        max_seconds: Math.max(1, Math.min(Number(maxSeconds) || 60, 120)),
      },
      headers: authToken ? { Authorization: `Bearer ${authToken}` } : undefined,
      timeout: 30000,
      validateStatus: () => true,
    });

    const bodyPreview = typeof response.data === "string"
      ? response.data.slice(0, 300)
      : JSON.stringify(response.data || {}).slice(0, 300);

    if (response.status < 200 || response.status >= 300) {
      logger.warn({
        context: "licensedAssetFetcher.workerWake",
        status: response.status,
        body: bodyPreview,
      }, "Embed worker /process failed");
      return false;
    }

    logger.info({
      context: "licensedAssetFetcher.workerWake",
      body: bodyPreview,
    }, "Embed worker /process ok");
    return true;
  } catch (err) {
    logger.warn({ err, context: "licensedAssetFetcher.workerWake" }, "Embed worker /process fetch error");
    return false;
  }
}

function assetRowFromNormalized(asset, { verseType }) {
  const dedupeHash = sha1(`${asset.sourcePlatform}:${asset.sourceAssetId}:${asset.imageUrl}`);
  return {
    verse_type: verseType,
    source_platform: asset.sourcePlatform,
    source_asset_id: asset.sourceAssetId,
    source_url: asset.sourceUrl || null,
    source_page_url: asset.sourcePageUrl || null,
    creator_name: asset.creatorName || null,
    creator_url: asset.creatorUrl || null,
    license_type: asset.licenseType || null,
    license_url: asset.licenseUrl || null,
    attribution_text: asset.attributionText || null,
    can_store_binary: Boolean(asset.canStoreBinary),
    hotlink_only: Boolean(asset.hotlinkOnly),
    storage_object_key: asset.storageObjectKey || null,
    image_url: asset.imageUrl,
    thumb_url: asset.thumbUrl || null,
    width: asset.width ?? null,
    height: asset.height ?? null,
    caption_raw: asset.captionRaw || null,
    tags_raw: Array.isArray(asset.tagsRaw) ? asset.tagsRaw : [],
    source_payload: asset.sourcePayload || {},
    status: "queued",
    dedupe_hash: dedupeHash,
    feed_eligible: false,
    curated_label: "Curated by Rora",
    moderation_status: "approved",
    processed_at: null,
    published_at: null,
  };
}

async function maybeMirrorAssetBinary(asset, enabled) {
  if (!enabled || !asset?.canStoreBinary || !asset?.imageUrl) return asset;

  const response = await fetchPublicAsset(asset.imageUrl);
  if (!response.ok) throw new Error("external_asset_unavailable");

  const parsedUrl = new URL(asset.imageUrl);
  const fileName = path.basename(parsedUrl.pathname) || `${asset.sourceAssetId}.jpg`;
  const mimetype = String(response.headers.get("content-type") || "image/jpeg").split(";")[0].trim();

  const upload = await uploadToBucket({ independent: true,
    file: {
      originalname: fileName,
      mimetype,
      buffer: Buffer.from(await response.arrayBuffer()),
    },
    folder: `editorial-seeds/${asset.verseType || "aesthetics"}/${asset.sourcePlatform}`,
  });

  return {
    ...asset,
    storageObjectKey: upload.objectKey,
    imageUrl: upload.publicUrl,
    thumbUrl: asset.thumbUrl || upload.publicUrl,
  };
}

async function upsertNormalizedAsset(asset, options) {
  const existing = await getSeedAssetBySource({
    sourcePlatform: asset.sourcePlatform,
    sourceAssetId: asset.sourceAssetId,
  });

  const row = assetRowFromNormalized(asset, options);
  const fingerprint = stableAssetFingerprint(asset);

  if (!existing) {
    const inserted = await insertSeedAsset(row);
    await upsertSeedEmbeddingJob({
      assetId: inserted.id,
      verseType: options.verseType,
      payload: {
        sourcePlatform: asset.sourcePlatform,
        sourceAssetId: asset.sourceAssetId,
        familyKey: asset.familyKey || null,
        queryVariant: asset.queryVariant || null,
        fetchPage: asset.fetchPage || null,
      },
    });
    return { action: "inserted", assetId: inserted.id, jobQueued: true };
  }

  const existingFingerprint = sha1(JSON.stringify({
    imageUrl: existing.image_url,
    thumbUrl: existing.thumb_url,
    captionRaw: existing.caption_raw,
    tagsRaw: existing.tags_raw,
    attributionText: existing.attribution_text,
    creatorName: existing.creator_name,
    creatorUrl: existing.creator_url,
    licenseType: existing.license_type,
    licenseUrl: existing.license_url,
    sourcePageUrl: existing.source_page_url,
    sourceUrl: existing.source_url,
  }));

  if (existingFingerprint === fingerprint) {
    return { action: "skipped", assetId: existing.id, jobQueued: false };
  }

  const updated = await updateSeedAsset(existing.id, {
    ...row,
    feed_eligible: false,
    curated_label: existing.curated_label || row.curated_label,
    moderation_status: existing.moderation_status || row.moderation_status,
    status: "queued",
    processed_at: null,
    published_at: null,
  });

  await upsertSeedEmbeddingJob({
    assetId: updated.id,
    verseType: options.verseType,
    payload: {
      sourcePlatform: asset.sourcePlatform,
      sourceAssetId: asset.sourceAssetId,
      familyKey: asset.familyKey || null,
      queryVariant: asset.queryVariant || null,
      fetchPage: asset.fetchPage || null,
    },
  });

  return { action: "updated", assetId: updated.id, jobQueued: true };
}

function enrichNormalizedAsset(rawAsset, { verseType, familyKey, queryVariant, page }) {
  return {
    ...rawAsset,
    verseType,
    familyKey,
    queryVariant,
    fetchPage: page,
    sourcePayload: {
      ...(rawAsset?.sourcePayload || {}),
      fetch_family_key: familyKey,
      fetch_query_variant: queryVariant,
      fetch_page: page,
      fetch_source_platform: SOURCE_PLATFORM,
    },
  };
}

function computeNextState({
  currentState,
  now,
  currentPage,
  discoveredCount,
  duplicateLikeCount,
  duplicateHeavy,
  hasNextPage,
  duplicateStreakLimit,
  variantCooldownHours,
  maxPagePerVariant,
}) {
  let nextPage = currentPage + 1;
  let nextDuplicateStreak = duplicateHeavy
    ? (Number(currentState.duplicate_streak || 0) + 1)
    : 0;
  let cooldownUntil = null;
  let cooldownApplied = false;

  const pageExhausted = !hasNextPage || currentPage >= maxPagePerVariant || nextPage > maxPagePerVariant;
  if (pageExhausted || nextDuplicateStreak >= duplicateStreakLimit || (duplicateHeavy && discoveredCount === 0)) {
    cooldownApplied = true;
    cooldownUntil = addHours(now, variantCooldownHours).toISOString();
    nextPage = 1;
    nextDuplicateStreak = 0;
  }

  if (duplicateLikeCount === 0 && discoveredCount > 0 && !cooldownApplied) {
    cooldownUntil = null;
  }

  return {
    nextPage: Math.max(1, nextPage),
    nextDuplicateStreak,
    cooldownUntil,
    cooldownApplied,
  };
}

async function main() {
  // Attestable documents, not a future activation. The purpose gate for this
  // job is LICENSED_FETCH_ENABLED immediately below, and it is unchanged.
  assertLegalServingReady();
  const args = parseArgs();
  if (process.env.FETCH_LOG_LEVEL) logger.level = process.env.FETCH_LOG_LEVEL;

  const enabled = envFlag("LICENSED_FETCH_ENABLED", false);
  const dryRun = String(args.dryRun || process.env.DRY_RUN || "0").trim() === "1";
  const inputVerseType = String(args.verseType || process.env.FETCH_VERSE_TYPE || "aesthetics").trim() || "aesthetics";
  const verseType = normalizeSeedVerseType(inputVerseType);
  const maxPerRun = Math.max(1, Math.min(safeNumber(args.maxPerRun || process.env.FETCH_MAX_PER_RUN, 24), 200));
  const familiesPerRun = Math.max(1, Math.min(safeNumber(args.familiesPerRun || process.env.FETCH_FAMILIES_PER_RUN, 6), 24));
  const variantsPerRun = Math.max(familiesPerRun, Math.min(safeNumber(args.variantsPerRun || process.env.FETCH_VARIANTS_PER_RUN, 10), 60));
  const duplicateStreakLimit = Math.max(1, Math.min(safeNumber(args.duplicateStreakLimit || process.env.FETCH_DUPLICATE_STREAK_LIMIT, 3), 12));
  const variantCooldownHours = Math.max(1, Math.min(safeNumber(args.variantCooldownHours || process.env.FETCH_VARIANT_COOLDOWN_HOURS, 48), 24 * 30));
  const maxPagePerVariant = Math.max(1, Math.min(safeNumber(args.maxPagePerVariant || process.env.FETCH_MAX_PAGE_PER_VARIANT, 8), 50));
  const maxAttemptsPerRun = Math.max(1, Math.min(safeNumber(args.maxAttemptsPerRun || process.env.FETCH_MAX_ATTEMPTS_PER_RUN, 18), 100));
  const wakeMaxJobs = Math.max(1, Math.min(safeNumber(args.wakeMaxJobs || process.env.FETCH_WAKE_MAX_JOBS, 25), 50));
  const wakeMaxSeconds = Math.max(1, Math.min(safeNumber(args.wakeMaxSeconds || process.env.FETCH_WAKE_MAX_SECONDS, 60), 120));
  const mirrorEnabled = envFlag("FETCH_MIRROR_BINARIES_DEFAULT", false);
  const openverseRequested = envFlag("FETCH_SOURCE_OPENVERSE_ENABLED", false);
  const pexelsEnabled = envFlag("FETCH_SOURCE_PEXELS_ENABLED", true);
  const pexelsApiKey = String(process.env.PEXELS_API_KEY || "").trim();
  const pexelsBaseUrl = String(process.env.PEXELS_BASE_URL || "https://api.pexels.com/v1/search").trim();
  const perAttemptLimit = Math.max(6, Math.min(20, Math.ceil(maxPerRun / Math.max(1, Math.min(familiesPerRun, 4)))));
  const familyInsertCap = Math.max(1, Math.ceil(maxPerRun / Math.max(2, Math.min(familiesPerRun, maxPerRun))));

  logger.info({
    context: "licensedAssetFetcher",
    enabled,
    dryRun,
    inputVerseType,
    verseType,
    maxPerRun,
    familiesPerRun,
    variantsPerRun,
    duplicateStreakLimit,
    variantCooldownHours,
    maxPagePerVariant,
    maxAttemptsPerRun,
    perAttemptLimit,
    familyInsertCap,
    pexelsEnabled,
    openverseRequested,
    mirrorEnabled,
    scriptDir: __dirname,
  }, "Licensed asset fetcher starting");

  if (!enabled) {
    logger.info({ context: "licensedAssetFetcher" }, "LICENSED_FETCH_ENABLED is false; exiting without work");
    return;
  }

  if (openverseRequested) {
    logger.warn({ context: "licensedAssetFetcher", openverseRequested }, "FETCH_SOURCE_OPENVERSE_ENABLED was requested, but this fetcher pass is Pexels-only; ignoring Openverse");
  }

  if (!pexelsEnabled) {
    logger.warn({ context: "licensedAssetFetcher" }, "FETCH_SOURCE_PEXELS_ENABLED is false; no fetch work will run");
    return;
  }

  if (!pexelsApiKey) {
    logger.warn({ context: "licensedAssetFetcher" }, "PEXELS_API_KEY missing; exiting without fetch work");
    return;
  }

  let repairedVerseTypeRows = 0;
  if (!dryRun) {
    const repairResults = await repairLegacySeedVerseTypes().catch((err) => {
      logger.warn({ err, context: "licensedAssetFetcher.verseTypeRepair" }, "Legacy seed verse_type repair failed");
      return [];
    });

    repairedVerseTypeRows = (repairResults || [])
      .reduce((sum, row) => sum + Number(row?.updated || 0), 0);

    if (repairedVerseTypeRows > 0) {
      logger.info({
        context: "licensedAssetFetcher.verseTypeRepair",
        repairedVerseTypeRows,
        repairResults,
      }, "Legacy seed verse_type rows normalized");
    }
  }

  const registry = getPexelsAestheticFamilyRegistry();
  if (!registry.length) {
    logger.warn({ context: "licensedAssetFetcher" }, "No Pexels aesthetic families are registered");
    return;
  }

  let persistedStateRows = [];
  let fetchStatePersistenceEnabled = true;
  try {
    persistedStateRows = await listSeedFetchStates({
      sourcePlatform: SOURCE_PLATFORM,
      verseType,
    });
  } catch (err) {
    fetchStatePersistenceEnabled = false;
    logger.warn({ err, context: "licensedAssetFetcher.fetchState" }, "Failed to read persisted fetch state; continuing from defaults");
  }

  const now = new Date();
  const stateMap = buildFetchStateMap(persistedStateRows, verseType);
  const familyOrder = orderFamiliesForRun(registry, stateMap, now, verseType);
  const selectedFamilies = [];
  const selectedFamilyKeys = new Set();
  const selectedFamilyLog = [];
  let familyCursor = 0;

  while (selectedFamilies.length < Math.min(familiesPerRun, familyOrder.length)) {
    const nextCursor = addNextFamily(familyOrder, selectedFamilies, selectedFamilyKeys, familyCursor, selectedFamilyLog);
    if (nextCursor === familyCursor) break;
    familyCursor = nextCursor;
  }

  logger.info({
    context: "licensedAssetFetcher.rotation",
    selectedFamilies: selectedFamilyLog,
    familyPoolSize: familyOrder.length,
  }, "Selected initial family rotation set");

  const runState = {
    usedVariants: new Set(),
    familyRuntime: new Map(),
  };

  const stats = {
    attemptsUsed: 0,
    discovered: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    duplicates: 0,
    failed: 0,
    jobsQueued: 0,
    workerWakeAttempted: false,
    workerWakeOk: false,
    repairedVerseTypeRows,
    selectedFamilies: [...selectedFamilyLog],
    selectedVariants: [],
    pagesUsed: [],
    cooldownsApplied: [],
    familyBreakdown: {},
  };

  while (stats.inserted < maxPerRun && stats.attemptsUsed < maxAttemptsPerRun) {
    let familyCandidates = getFamilyCandidates({
      selectedFamilies,
      stateMap,
      runState,
      now: new Date(),
      verseType,
      variantsPerRun,
      familyInsertCap,
      allowOverCap: false,
    });

    if (!familyCandidates.length) {
      familyCandidates = getFamilyCandidates({
        selectedFamilies,
        stateMap,
        runState,
        now: new Date(),
        verseType,
        variantsPerRun,
        familyInsertCap,
        allowOverCap: true,
      });
    }

    if (!familyCandidates.length) {
      const nextCursor = addNextFamily(familyOrder, selectedFamilies, selectedFamilyKeys, familyCursor, selectedFamilyLog);
      if (nextCursor === familyCursor) {
        logger.info({
          context: "licensedAssetFetcher.rotation",
          attemptsUsed: stats.attemptsUsed,
          selectedFamilies: selectedFamilyLog,
        }, "No more eligible family or variant branches remain for this run");
        break;
      }

      familyCursor = nextCursor;
      stats.selectedFamilies = [...selectedFamilyLog];
      logger.info({
        context: "licensedAssetFetcher.rotation",
        selectedFamilies: selectedFamilyLog,
      }, "Expanded selected families due to exhausted or cooled-down branches");
      continue;
    }

    const familyCandidate = familyCandidates[0];
    const variantCandidate = familyCandidate.variants[0];
    const familyRuntime = familyCandidate.runtime;
    const currentPage = Math.max(1, Number(variantCandidate.state.last_page || 1));
    const attemptTimestamp = new Date();

    stats.attemptsUsed += 1;
    familyRuntime.attempts += 1;
    runState.usedVariants.add(variantCandidate.key);

    if (!stats.selectedVariants.includes(variantCandidate.queryVariant)) {
      stats.selectedVariants.push(variantCandidate.queryVariant);
    }

    stats.pagesUsed.push({
      familyKey: familyCandidate.family.key,
      queryVariant: variantCandidate.queryVariant,
      page: currentPage,
    });

    let response;
    try {
      response = await fetchPexelsAssets({
        query: variantCandidate.queryVariant,
        page: currentPage,
        limit: perAttemptLimit,
        apiKey: pexelsApiKey,
        baseUrl: pexelsBaseUrl,
      });
    } catch (err) {
      stats.failed += 1;
      logger.error({
        err,
        context: "licensedAssetFetcher.attempt",
        familyKey: familyCandidate.family.key,
        queryVariant: variantCandidate.queryVariant,
        page: currentPage,
      }, "Pexels fetch attempt failed");
      continue;
    }

    const fetchedAssets = Array.isArray(response?.assets) ? response.assets : [];
    const attemptStats = {
      familyKey: familyCandidate.family.key,
      queryVariant: variantCandidate.queryVariant,
      page: currentPage,
      discovered: fetchedAssets.length,
      inserted: 0,
      updated: 0,
      skipped: 0,
      duplicates: 0,
      failed: 0,
      nextPage: currentPage,
      cooldownApplied: false,
      cooldownUntil: null,
      totalResults: Number(response?.totalResults || 0),
    };

    stats.discovered += fetchedAssets.length;

    const insertBudgetForAttempt = familyCandidate.underCap
      ? Math.max(0, familyInsertCap - familyRuntime.inserted)
      : Number.POSITIVE_INFINITY;

    for (const rawAsset of fetchedAssets) {
      if (stats.inserted >= maxPerRun) break;
      if (attemptStats.inserted >= insertBudgetForAttempt && Number.isFinite(insertBudgetForAttempt)) break;

      try {
        const normalized = await maybeMirrorAssetBinary(
          enrichNormalizedAsset(rawAsset, {
            verseType,
            familyKey: familyCandidate.family.key,
            queryVariant: variantCandidate.queryVariant,
            page: currentPage,
          }),
          mirrorEnabled
        );

        if (dryRun) {
          logger.info({
            context: "licensedAssetFetcher.dryRun",
            familyKey: familyCandidate.family.key,
            queryVariant: variantCandidate.queryVariant,
            page: currentPage,
            sourcePlatform: normalized.sourcePlatform,
            sourceAssetId: normalized.sourceAssetId,
            imageUrl: normalized.imageUrl,
          }, "Dry run asset candidate");
          continue;
        }

        const result = await upsertNormalizedAsset(normalized, {
          verseType,
        });

        if (result.action === "inserted") {
          stats.inserted += 1;
          attemptStats.inserted += 1;
          familyRuntime.inserted += 1;
        } else if (result.action === "updated") {
          stats.updated += 1;
          attemptStats.updated += 1;
          familyRuntime.updated += 1;
        } else {
          stats.skipped += 1;
          attemptStats.skipped += 1;
          familyRuntime.skipped += 1;
        }

        if (result.jobQueued) {
          stats.jobsQueued += 1;
        }
      } catch (err) {
        stats.failed += 1;
        attemptStats.failed += 1;
        logger.error({
          err,
          context: "licensedAssetFetcher.upsert",
          familyKey: familyCandidate.family.key,
          queryVariant: variantCandidate.queryVariant,
          page: currentPage,
          sourcePlatform: rawAsset?.sourcePlatform,
          sourceAssetId: rawAsset?.sourceAssetId,
        }, "Failed to persist licensed asset");
      }
    }

    attemptStats.duplicates = attemptStats.skipped + attemptStats.updated;
    familyRuntime.duplicates += attemptStats.duplicates;
    stats.duplicates += attemptStats.duplicates;

    const duplicateHeavy = attemptStats.discovered === 0
      || attemptStats.inserted === 0
      || ((attemptStats.duplicates / Math.max(1, attemptStats.discovered)) >= DUPLICATE_HEAVY_RATIO);

    const nextState = computeNextState({
      currentState: variantCandidate.state,
      now: attemptTimestamp,
      currentPage,
      discoveredCount: attemptStats.discovered,
      duplicateLikeCount: attemptStats.duplicates,
      duplicateHeavy,
      hasNextPage: Boolean(response?.nextPageUrl),
      duplicateStreakLimit,
      variantCooldownHours,
      maxPagePerVariant,
    });

    attemptStats.nextPage = nextState.nextPage;
    attemptStats.cooldownApplied = nextState.cooldownApplied;
    attemptStats.cooldownUntil = nextState.cooldownUntil;

    const nextStateRow = {
      source_platform: SOURCE_PLATFORM,
      verse_type: verseType,
      family_key: familyCandidate.family.key,
      query_variant: variantCandidate.queryVariant,
      last_page: nextState.nextPage,
      last_run_at: attemptTimestamp.toISOString(),
      duplicate_streak: nextState.nextDuplicateStreak,
      cooldown_until: nextState.cooldownUntil,
      times_used: Number(variantCandidate.state.times_used || 0) + 1,
      last_result_count: attemptStats.discovered,
    };

    if (!dryRun && fetchStatePersistenceEnabled) {
      try {
        const persisted = await upsertSeedFetchState({
          sourcePlatform: SOURCE_PLATFORM,
          verseType,
          familyKey: familyCandidate.family.key,
          queryVariant: variantCandidate.queryVariant,
          lastPage: nextStateRow.last_page,
          lastRunAt: nextStateRow.last_run_at,
          duplicateStreak: nextStateRow.duplicate_streak,
          cooldownUntil: nextStateRow.cooldown_until,
          timesUsed: nextStateRow.times_used,
          lastResultCount: nextStateRow.last_result_count,
        });
        setVariantState(stateMap, verseType, persisted);
      } catch (err) {
        logger.warn({
          err,
          context: "licensedAssetFetcher.fetchState",
          familyKey: familyCandidate.family.key,
          queryVariant: variantCandidate.queryVariant,
        }, "Failed to persist fetch state update");
        fetchStatePersistenceEnabled = false;
        setVariantState(stateMap, verseType, nextStateRow);
      }
    } else {
      setVariantState(stateMap, verseType, nextStateRow);
    }

    if (attemptStats.cooldownApplied) {
      stats.cooldownsApplied.push({
        familyKey: attemptStats.familyKey,
        queryVariant: attemptStats.queryVariant,
        cooldownUntil: attemptStats.cooldownUntil,
      });
    }

    logger.info({
      context: "licensedAssetFetcher.attempt",
      familyKey: attemptStats.familyKey,
      queryVariant: attemptStats.queryVariant,
      page: attemptStats.page,
      discovered: attemptStats.discovered,
      inserted: attemptStats.inserted,
      updated: attemptStats.updated,
      skipped: attemptStats.skipped,
      duplicates: attemptStats.duplicates,
      duplicateHeavy,
      nextPage: attemptStats.nextPage,
      cooldownApplied: attemptStats.cooldownApplied,
      cooldownUntil: attemptStats.cooldownUntil,
      totalResults: attemptStats.totalResults,
    }, "Processed Pexels family/query branch");
  }

  for (const [familyKey, breakdown] of runState.familyRuntime.entries()) {
    stats.familyBreakdown[familyKey] = breakdown;
  }

  if (!dryRun && stats.jobsQueued > 0) {
    stats.workerWakeAttempted = true;
    stats.workerWakeOk = await triggerSeedEmbedWorkerProcess({
      maxJobs: Math.min(wakeMaxJobs, stats.jobsQueued),
      maxSeconds: wakeMaxSeconds,
    });
  }

  logger.info({
    context: "licensedAssetFetcher",
    stats,
  }, "Licensed asset fetcher complete");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error({ err, context: "licensedAssetFetcher.main" }, "Licensed asset fetcher failed");
    process.exit(1);
  });
