#!/usr/bin/env node
import {fetchPublicAsset} from '../shared/publicAssetFetch.js';
/**
 * Backfill representative images for active canonical aesthetic seeds.
 *
 * Safety contract:
 *   - dry-run by default; --apply is required for writes
 *   - only fills rows whose image_url is still NULL
 *   - only uses processed, approved, feed-eligible seed assets
 *   - prefers an asset already classified to the canonical, then falls back
 *     to the nearest eligible CLIP image above the configured similarity floor
 *   - verifies every selected URL resolves to an image before writing
 *   - assigns a distinct asset and URL to each canonical in the same run
 *   - preserves updated_at so a media repair cannot distort Explore freshness
 *
 * Usage:
 *   node scripts/backfillCanonicalAestheticImages.mjs
 *   node scripts/backfillCanonicalAestheticImages.mjs --apply
 *   node scripts/backfillCanonicalAestheticImages.mjs --only=boho,dark_romance
 */

import "dotenv/config";
import pg from "pg";

import { logger } from "../shared/logger.js";

const args = new Map(
  process.argv.slice(2).map((raw) => {
    const [key, value = "true"] = raw.replace(/^--/, "").split("=");
    return [key, value];
  }),
);

const databaseUrl = String(process.env.DATABASE_URL || "").trim();
const apply = args.get("apply") === "true";
const verseType = String(args.get("verse-type") || "aesthetics").trim().toLowerCase();
const only = String(args.get("only") || "")
  .split(",")
  .map((value) => value.trim().toLowerCase())
  .filter(Boolean);
const candidatesPerSeed = Math.max(5, Math.min(50, Number(args.get("candidates")) || 24));
const verifyConcurrency = Math.max(1, Math.min(20, Number(args.get("verify-concurrency")) || 10));
const requestTimeoutMs = Math.max(1_000, Math.min(30_000, Number(args.get("request-timeout-ms")) || 8_000));
const minimumSimilarity = Math.max(-1, Math.min(1, Number(args.get("min-similarity")) || 0.2));
const verbose = args.get("verbose") === "true";

if (!databaseUrl) {
  logger.error({ context: "canonicalAestheticImageBackfill" }, "DATABASE_URL is required");
  process.exit(2);
}

if (!verseType) {
  logger.error({ context: "canonicalAestheticImageBackfill" }, "verse-type cannot be empty");
  process.exit(2);
}

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: true },
});

function groupCandidates(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = String(row.seed_key || "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({
      ...row,
      similarity: Number(row.similarity),
      is_exact: row.is_exact === true,
    });
  }
  return groups;
}

function selectDistinctRepresentatives({ groups, existingUrls, invalidUrls }) {
  const usedAssets = new Set();
  const usedUrls = new Set(existingUrls);
  const entries = [...groups.entries()].sort(([keyA, rowsA], [keyB, rowsB]) => {
    const exactA = rowsA.some((row) => row.is_exact) ? 1 : 0;
    const exactB = rowsB.some((row) => row.is_exact) ? 1 : 0;
    return exactB - exactA || keyA.localeCompare(keyB);
  });

  const selections = [];
  for (const [seedKey, candidates] of entries) {
    const candidate = candidates.find((row) => {
      const url = String(row.image_url || "").trim();
      const assetId = String(row.asset_id || "").trim();
      return url
        && assetId
        && !invalidUrls.has(url)
        && !usedUrls.has(url)
        && !usedAssets.has(assetId);
    });

    if (!candidate) {
      throw new Error(`No distinct, valid representative remains for '${seedKey}'`);
    }

    usedAssets.add(String(candidate.asset_id));
    usedUrls.add(String(candidate.image_url));
    selections.push(candidate);
  }

  return selections.sort((a, b) => String(a.seed_key).localeCompare(String(b.seed_key)));
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function runWorker() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
  return results;
}

async function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), requestTimeoutMs);
  try {
    return await fetchPublicAsset(url, { ...options, timeoutMs: requestTimeoutMs });
  } finally {
    clearTimeout(timer);
  }
}

async function verifyImageUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }

  if (!new Set(["http:", "https:"]).has(parsed.protocol)) {
    return { ok: false, reason: "unsupported_protocol" };
  }

  try {
    let response = await fetchWithTimeout(url, { method: "HEAD" });
    if (response.status === 403 || response.status === 405 || response.status === 501) {
      response = await fetchWithTimeout(url, {
        method: "GET",
        headers: { Range: "bytes=0-0" },
      });
      await response.body?.cancel();
    }

    const contentType = String(response.headers.get("content-type") || "").toLowerCase();
    return {
      ok: response.ok && contentType.startsWith("image/"),
      status: response.status,
      contentType,
      reason: response.ok ? "not_an_image" : `http_${response.status}`,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error?.name === "AbortError" ? "timeout" : "request_failed",
    };
  }
}

async function loadBackfillPlan() {
  const onlyKeys = only.length ? only : null;
  const { rows: coverageRows } = await client.query(
    `
      select
        count(*)::int as missing_count,
        count(*) filter (where seed_emb is null)::int as missing_embedding_count
      from verse_aesthetics_seed
      where verse_type = $1
        and kind = 'canonical'
        and is_active = true
        and image_url is null
        and ($2::text[] is null or seed_key = any($2::text[]))
    `,
    [verseType, onlyKeys],
  );

  const coverage = coverageRows[0] || { missing_count: 0, missing_embedding_count: 0 };
  if (Number(coverage.missing_embedding_count) > 0) {
    throw new Error(`${coverage.missing_embedding_count} image-less canonical seeds also lack seed_emb`);
  }

  if (Number(coverage.missing_count) === 0) {
    return { missingCount: 0, groups: new Map(), existingUrls: new Set() };
  }

  const { rows } = await client.query(
    `
      with targets as (
        select seed_key, title, seed_emb
        from verse_aesthetics_seed
        where verse_type = $1
          and kind = 'canonical'
          and is_active = true
          and image_url is null
          and seed_emb is not null
          and ($2::text[] is null or seed_key = any($2::text[]))
      )
      select
        target.seed_key,
        target.title,
        candidate.asset_id,
        candidate.image_url,
        candidate.source_platform,
        candidate.is_exact,
        candidate.similarity
      from targets target
      cross join lateral (
        select
          asset.id as asset_id,
          coalesce(nullif(asset.thumb_url, ''), nullif(asset.image_url, '')) as image_url,
          asset.source_platform,
          coalesce(feature.top_aesthetic = target.seed_key, false) as is_exact,
          1 - (feature.img_emb <=> target.seed_emb) as similarity
        from verse_seed_asset_features feature
        join verse_seed_assets asset on asset.id = feature.asset_id
        where feature.verse_type = $1
          and feature.img_emb is not null
          and asset.verse_type = $1
          and asset.status = 'processed'
          and asset.moderation_status = 'approved'
          and asset.feed_eligible = true
          and coalesce(nullif(asset.thumb_url, ''), nullif(asset.image_url, '')) is not null
          and (1 - (feature.img_emb <=> target.seed_emb)) >= $3
        order by
          coalesce(feature.top_aesthetic = target.seed_key, false) desc,
          feature.img_emb <=> target.seed_emb asc,
          asset.id asc
        limit $4
      ) candidate
      order by target.seed_key, candidate.is_exact desc, candidate.similarity desc, candidate.asset_id
    `,
    [verseType, onlyKeys, minimumSimilarity, candidatesPerSeed],
  );

  const groups = groupCandidates(rows);
  if (groups.size !== Number(coverage.missing_count)) {
    const missingWithoutCandidates = [];
    const { rows: targets } = await client.query(
      `
        select seed_key
        from verse_aesthetics_seed
        where verse_type = $1
          and kind = 'canonical'
          and is_active = true
          and image_url is null
          and ($2::text[] is null or seed_key = any($2::text[]))
        order by seed_key
      `,
      [verseType, onlyKeys],
    );
    for (const target of targets) {
      if (!groups.has(target.seed_key)) missingWithoutCandidates.push(target.seed_key);
    }
    throw new Error(`No eligible image candidate for: ${missingWithoutCandidates.join(", ")}`);
  }

  const { rows: existingRows } = await client.query(
    `
      select image_url
      from verse_aesthetics_seed
      where verse_type = $1
        and kind = 'canonical'
        and is_active = true
        and image_url is not null
    `,
    [verseType],
  );

  return {
    missingCount: Number(coverage.missing_count),
    groups,
    existingUrls: new Set(existingRows.map((row) => String(row.image_url || "").trim()).filter(Boolean)),
  };
}

async function buildVerifiedSelections(plan) {
  const invalidUrls = new Set();
  const verificationCache = new Map();

  for (let pass = 1; pass <= candidatesPerSeed; pass += 1) {
    const selections = selectDistinctRepresentatives({
      groups: plan.groups,
      existingUrls: plan.existingUrls,
      invalidUrls,
    });
    const unchecked = selections.filter((selection) => !verificationCache.has(selection.image_url));
    const checks = await mapWithConcurrency(unchecked, verifyConcurrency, async (selection) => ({
      url: selection.image_url,
      result: await verifyImageUrl(selection.image_url),
    }));

    for (const check of checks) verificationCache.set(check.url, check.result);
    const failed = selections.filter((selection) => !verificationCache.get(selection.image_url)?.ok);
    if (!failed.length) return selections;

    for (const selection of failed) invalidUrls.add(selection.image_url);
    logger.warn({
      context: "canonicalAestheticImageBackfill.verify",
      pass,
      failures: failed.map((selection) => ({
        seedKey: selection.seed_key,
        reason: verificationCache.get(selection.image_url)?.reason || "unknown",
      })),
    }, "Rejected unavailable representative image candidates");
  }

  throw new Error("Could not build a fully verified representative-image selection");
}

async function applySelections(selections) {
  await client.query("begin");
  try {
    let updated = 0;
    let raced = 0;
    for (const selection of selections) {
      const result = await client.query(
        `
          update verse_aesthetics_seed
          set image_url = $1
          where verse_type = $2
            and seed_key = $3
            and kind = 'canonical'
            and is_active = true
            and image_url is null
          returning seed_key
        `,
        [selection.image_url, verseType, selection.seed_key],
      );
      if (result.rowCount === 1) updated += 1;
      else raced += 1;
    }

    if (updated + raced !== selections.length) {
      throw new Error("Selection/update accounting mismatch");
    }

    await client.query("commit");
    return { updated, raced };
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}

async function countRemainingMissing() {
  const { rows } = await client.query(
    `
      select count(*)::int as count
      from verse_aesthetics_seed
      where verse_type = $1
        and kind = 'canonical'
        and is_active = true
        and image_url is null
    `,
    [verseType],
  );
  return Number(rows[0]?.count || 0);
}

async function main() {
  await client.connect();
  const plan = await loadBackfillPlan();
  if (!plan.missingCount) {
    logger.info({ context: "canonicalAestheticImageBackfill", verseType }, "No canonical aesthetic images need backfilling");
    return;
  }

  const selections = await buildVerifiedSelections(plan);
  const exactCount = selections.filter((selection) => selection.is_exact).length;
  const fallbackSelections = selections.filter((selection) => !selection.is_exact);
  const similarities = selections.map((selection) => Number(selection.similarity));

  logger.info({
    context: "canonicalAestheticImageBackfill.plan",
    mode: apply ? "apply" : "dry-run",
    verseType,
    missingCount: plan.missingCount,
    selectedCount: selections.length,
    exactClassificationCount: exactCount,
    nearestEmbeddingCount: fallbackSelections.length,
    minimumSelectedSimilarity: Math.min(...similarities),
    distinctAssets: new Set(selections.map((selection) => selection.asset_id)).size,
    distinctUrls: new Set(selections.map((selection) => selection.image_url)).size,
    nearestEmbeddingSelections: fallbackSelections.map((selection) => ({
      seedKey: selection.seed_key,
      similarity: Number(selection.similarity.toFixed(4)),
    })),
  }, "Canonical aesthetic representative-image plan is valid");

  if (verbose) {
    for (const selection of selections) {
      logger.info({
        context: "canonicalAestheticImageBackfill.selection",
        seedKey: selection.seed_key,
        assetId: selection.asset_id,
        sourcePlatform: selection.source_platform,
        selectionMode: selection.is_exact ? "exact_classification" : "nearest_embedding",
        similarity: Number(selection.similarity.toFixed(4)),
      }, "Selected canonical aesthetic representative image");
    }
  }

  if (!apply) {
    logger.info({ context: "canonicalAestheticImageBackfill", verseType }, "Dry run complete; use --apply to write the verified plan");
    return;
  }

  const result = await applySelections(selections);
  const remainingMissing = await countRemainingMissing();
  if (!only.length && remainingMissing !== 0) {
    throw new Error(`Backfill committed but ${remainingMissing} active canonical rows still lack image_url`);
  }

  logger.info({
    context: "canonicalAestheticImageBackfill.complete",
    verseType,
    updated: result.updated,
    skippedBecauseAlreadyFilled: result.raced,
    remainingMissing,
  }, "Canonical aesthetic image backfill completed");
}

main()
  .catch((error) => {
    logger.error({ err: error, context: "canonicalAestheticImageBackfill" }, "Canonical aesthetic image backfill failed");
    process.exitCode = 1;
  })
  .finally(async () => {
    await client.end().catch(() => {});
  });
