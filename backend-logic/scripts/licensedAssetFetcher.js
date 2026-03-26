import "dotenv/config";
import crypto from "crypto";
import path from "path";
import axios from "axios";
import { fileURLToPath } from "url";
import { logger } from "../shared/logger.js";
import { uploadToBucket } from "../shared/mediaUpload.js";
import {
  countPendingSeedEmbeddingJobs,
  getSeedAssetBySource,
  insertSeedAsset,
  normalizeSeedVerseType,
  repairLegacySeedVerseTypes,
  updateSeedAsset,
  upsertSeedEmbeddingJob,
} from "../verseArch/seedAssetModel.js";
import { fetchOpenverseAssets } from "../verseArch/seedAssets/openverseAdapter.js";
import { fetchPexelsAssets } from "../verseArch/seedAssets/pexelsAdapter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

function parseQuerySeeds(raw) {
  if (!raw) return ["grunge", "goth", "soft girl", "y2k"];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return [...new Set(parsed.map((entry) => String(entry || "").trim()).filter(Boolean))];
    }
  } catch (err) {
    logger.warn({ err, context: "licensedAssetFetcher.parseQuerySeeds" }, "Failed to parse FETCH_QUERY_SEEDS_JSON");
  }
  return ["grunge", "goth", "soft girl", "y2k"];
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

function assetRowFromNormalized(asset, { verseType, defaultFeedEligible }) {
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
    feed_eligible: Boolean(defaultFeedEligible),
    curated_label: "Curated by Rora",
    moderation_status: "approved",
    processed_at: null,
    published_at: null,
  };
}

async function maybeMirrorAssetBinary(asset, enabled) {
  if (!enabled || !asset?.canStoreBinary || !asset?.imageUrl) return asset;

  const response = await axios.get(asset.imageUrl, {
    responseType: "arraybuffer",
    timeout: 45000,
  });

  const parsedUrl = new URL(asset.imageUrl);
  const fileName = path.basename(parsedUrl.pathname) || `${asset.sourceAssetId}.jpg`;
  const mimetype = String(response.headers["content-type"] || "image/jpeg").split(";")[0].trim();

  const upload = await uploadToBucket({
    file: {
      originalname: fileName,
      mimetype,
      buffer: Buffer.from(response.data),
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
      payload: { sourcePlatform: asset.sourcePlatform, sourceAssetId: asset.sourceAssetId },
    });
    return { action: "inserted", assetId: inserted.id };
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
    return { action: "skipped", assetId: existing.id };
  }

  const updated = await updateSeedAsset(existing.id, {
    ...row,
    feed_eligible: existing.feed_eligible,
    curated_label: existing.curated_label || row.curated_label,
    moderation_status: existing.moderation_status || row.moderation_status,
    status: "queued",
    processed_at: null,
    published_at: null,
  });

  await upsertSeedEmbeddingJob({
    assetId: updated.id,
    verseType: options.verseType,
    payload: { sourcePlatform: asset.sourcePlatform, sourceAssetId: asset.sourceAssetId },
  });

  return { action: "updated", assetId: updated.id };
}

async function fetchFromAdapter(adapter) {
  try {
    const rows = await adapter.run();
    return Array.isArray(rows) ? rows : [];
  } catch (err) {
    logger.error({ err, source: adapter.name, context: "licensedAssetFetcher.adapter" }, "Licensed asset adapter failed");
    return [];
  }
}

async function main() {
  const args = parseArgs();
  if (process.env.FETCH_LOG_LEVEL) logger.level = process.env.FETCH_LOG_LEVEL;

  const enabled = envFlag("LICENSED_FETCH_ENABLED", false);
  const dryRun = String(args.dryRun || process.env.DRY_RUN || "0").trim() === "1";
  const inputVerseType = String(args.verseType || process.env.FETCH_VERSE_TYPE || "aesthetics").trim() || "aesthetics";
  const verseType = normalizeSeedVerseType(inputVerseType);
  const maxPerRun = Math.max(1, Math.min(safeNumber(args.maxPerRun || process.env.FETCH_MAX_PER_RUN, 24), 200));
  const wakeMaxJobs = Math.max(1, Math.min(safeNumber(args.wakeMaxJobs || process.env.FETCH_WAKE_MAX_JOBS, 25), 50));
  const wakeMaxSeconds = Math.max(1, Math.min(safeNumber(args.wakeMaxSeconds || process.env.FETCH_WAKE_MAX_SECONDS, 60), 120));
  const querySeeds = parseQuerySeeds(process.env.FETCH_QUERY_SEEDS_JSON);
  const defaultFeedEligible = envFlag("FETCH_DEFAULT_FEED_ELIGIBLE", false);
  const mirrorEnabled = envFlag("FETCH_MIRROR_BINARIES_DEFAULT", false);
  const openverseEnabled = envFlag("FETCH_SOURCE_OPENVERSE_ENABLED", true);
  const pexelsEnabled = envFlag("FETCH_SOURCE_PEXELS_ENABLED", false);
  const openverseBaseUrl = String(process.env.OPENVERSE_BASE_URL || "https://api.openverse.org/v1/images/").trim();
  const pexelsApiKey = String(process.env.PEXELS_API_KEY || "").trim();
  const pexelsBaseUrl = String(process.env.PEXELS_BASE_URL || "https://api.pexels.com/v1/search").trim();

  logger.info({
    context: "licensedAssetFetcher",
    enabled,
    dryRun,
    inputVerseType,
    verseType,
    maxPerRun,
    querySeeds,
    openverseEnabled,
    pexelsEnabled,
    mirrorEnabled,
    scriptDir: __dirname,
  }, "Licensed asset fetcher starting");

  if (!enabled) {
    logger.info({ context: "licensedAssetFetcher" }, "LICENSED_FETCH_ENABLED is false; exiting without work");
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

  const activeSources = [
    openverseEnabled ? "openverse" : null,
    pexelsEnabled ? "pexels" : null,
  ].filter(Boolean);

  if (!activeSources.length) {
    logger.warn({ context: "licensedAssetFetcher" }, "No licensed asset adapters are enabled");
    return;
  }

  const perSourceLimit = Math.max(1, Math.ceil(maxPerRun / activeSources.length / Math.max(1, querySeeds.length)));

  const adapters = [];
  for (const querySeed of querySeeds) {
    if (openverseEnabled) {
      adapters.push({
        name: `openverse:${querySeed}`,
        run: () => fetchOpenverseAssets({ querySeed, limit: perSourceLimit, baseUrl: openverseBaseUrl }),
      });
    }
    if (pexelsEnabled) {
      adapters.push({
        name: `pexels:${querySeed}`,
        run: () => fetchPexelsAssets({ querySeed, limit: perSourceLimit, apiKey: pexelsApiKey, baseUrl: pexelsBaseUrl }),
      });
    }
  }

  const stats = {
    discovered: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    pendingJobs: 0,
    workerWakeAttempted: false,
    workerWakeOk: false,
    repairedVerseTypeRows,
  };

  for (const adapter of adapters) {
    const fetched = await fetchFromAdapter(adapter);
    for (const rawAsset of fetched) {
      if ((stats.inserted + stats.updated) >= maxPerRun) break;

      stats.discovered += 1;

      try {
        const normalized = await maybeMirrorAssetBinary({
          ...rawAsset,
          verseType,
        }, mirrorEnabled);

        if (dryRun) {
          logger.info({
            context: "licensedAssetFetcher.dryRun",
            sourcePlatform: normalized.sourcePlatform,
            sourceAssetId: normalized.sourceAssetId,
            imageUrl: normalized.imageUrl,
          }, "Dry run asset candidate");
          continue;
        }

        const result = await upsertNormalizedAsset(normalized, {
          verseType,
          defaultFeedEligible,
        });

        if (result.action === "inserted") stats.inserted += 1;
        else if (result.action === "updated") stats.updated += 1;
        else stats.skipped += 1;
      } catch (err) {
        stats.failed += 1;
        logger.error({
          err,
          context: "licensedAssetFetcher.upsert",
          source: adapter.name,
          sourcePlatform: rawAsset?.sourcePlatform,
          sourceAssetId: rawAsset?.sourceAssetId,
        }, "Failed to persist licensed asset");
      }
    }
  }

  if (!dryRun) {
    try {
      stats.pendingJobs = await countPendingSeedEmbeddingJobs({ verseType });
    } catch (err) {
      logger.warn({ err, context: "licensedAssetFetcher.pendingJobs" }, "Failed to count pending seed jobs");
    }

    if (stats.pendingJobs > 0) {
      stats.workerWakeAttempted = true;
      stats.workerWakeOk = await triggerSeedEmbedWorkerProcess({
        maxJobs: Math.min(wakeMaxJobs, stats.pendingJobs),
        maxSeconds: wakeMaxSeconds,
      });
    }
  }

  logger.info({ context: "licensedAssetFetcher", stats }, "Licensed asset fetcher complete");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error({ err, context: "licensedAssetFetcher.main" }, "Licensed asset fetcher failed");
    process.exit(1);
  });
