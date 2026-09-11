// SELF-VERSE MEDIA FEATURES — Phase 4B Service (generic media/vector layer)
//
// The durable, reusable, INSTANCE-NATIVE media feature layer for self-verse
// recipes: "what are the media/text features of this target inside this
// verse?" (Phase 4A answered "what did this viewer do?"). The immediate
// consumer is media_social.discovery_loop, but nothing here is
// Discovery-Loop-only except the input extractor registered for that recipe
// key.
//
// Architectural contract (docs/parking3.md Phase 4B brief):
//   * Feature key: verse_id + recipe_key + target_type + target_id +
//     feature_kind. Cluster key: verse_id + recipe_key + cluster_id.
//     verse_type is NEVER a scope key.
//   * One shared embedding factory (the worker's /embed endpoints via
//     selfVerseEmbeddingAdapter), two separate storage worlds: these generic
//     tables for self-verse recipes, the legacy Aesthetic Verse tables
//     untouched. No code path here reads or writes verse_feed_post_features,
//     verse_feed_user_profiles, verse_embedding_jobs, verse_aesthetics_seed,
//     or the legacy aesthetic KNN RPCs.
//   * Video honesty: a video without a real thumbnail image gets clip_text at
//     most. thumbnail_image is only produced from an actual thumbnail/poster
//     image URL. Caption embedding is never called video understanding.
//   * Raw vectors are BACKEND-PRIVATE. Every externally-consumable shape goes
//     through buildSelfVerseMediaFeatureSummary / the related-target summary,
//     which structurally cannot carry an embedding (allowlisted keys only).
//   * Similarity/related reads filter verse + recipe + kind + model BEFORE
//     vector ordering (enforced again inside the SQL functions) and
//     related-target results are viewer-access filtered fail-closed: a
//     candidate the viewer cannot see is dropped, never leaked.
//   * source_hash idempotence: identical extraction inputs (per kind + model)
//     skip regeneration; changed inputs regenerate; post updates mark old
//     rows stale.
//   * Clusters are LOCAL media groups per verse+recipe — never aesthetic
//     seeds, never canonical taxonomy, never written to verse_aesthetics_seed.
//
// Design rules (mirroring selfVerseSignalService.js): pure helpers do no DB
// access; orchestration takes injectable deps ({ model, adapter }) so
// contract tests prove isolation against an in-memory store and a mocked
// worker.

import { createHash } from "node:crypto";
import * as featureModel from "./selfVerseMediaFeatureModel.js";
import { FEATURE_STORE_ABSENT } from "./selfVerseMediaFeatureModel.js";
import * as embeddingAdapter from "./selfVerseEmbeddingAdapter.js";
import {
  SELF_VERSE_EMBEDDING_MODEL,
  SELF_VERSE_EMBEDDING_DIM,
} from "./selfVerseEmbeddingAdapter.js";
import {
  projectDiscoveryLoopMetadata,
  DISCOVERY_LOOP_RECIPE_KEY,
} from "../recipes/discoveryLoopMetadata.js";
import { logger } from "../../shared/logger.js";

import { VERSE_CAPABILITY, can, resolveVerseActor } from "../authority/verseAuthority.js";

export { FEATURE_STORE_ABSENT };

// ─── Taxonomy ────────────────────────────────────────────────────────────────

export const SELF_VERSE_FEATURE_KINDS = Object.freeze([
  "clip_image",
  "clip_text",
  "clip_fused",
  "thumbnail_image",
]);
const FEATURE_KIND_SET = new Set(SELF_VERSE_FEATURE_KINDS);

// Phase 4B generates post-target features only. `resource` is reserved in the
// schema (Resource Core targets) but generation is DEFERRED: private-storage
// resources resolve through signed URLs and access gates whose extraction
// semantics are not yet designed — faking Resource Core media understanding
// is forbidden.
export const SELF_VERSE_FEATURE_TARGET_TYPES = Object.freeze(["post", "resource"]);
const TARGET_TYPE_SET = new Set(SELF_VERSE_FEATURE_TARGET_TYPES);
export const SELF_VERSE_FEATURE_GENERATION_TARGET_TYPES = Object.freeze(["post"]);

export const SELF_VERSE_MEDIA_FEATURE_SUPPORTED_RECIPES = Object.freeze([
  DISCOVERY_LOOP_RECIPE_KEY,
]);
const SUPPORTED_RECIPE_SET = new Set(SELF_VERSE_MEDIA_FEATURE_SUPPORTED_RECIPES);

export function isSelfVerseMediaFeatureSupportedRecipe(recipeKey) {
  return SUPPORTED_RECIPE_SET.has(String(recipeKey || ""));
}

export const SELF_VERSE_FEATURE_LIMITS = Object.freeze({
  TARGET_ID_MAX: 120,
  TEXT_INPUT_MAX: 512, // CLIP truncates ~77 tokens anyway; keep hashes stable
  IMAGE_URLS_MAX: 4, // same MAX_IMAGES ceiling as the legacy worker
  KNN_LIMIT_MAX: 50,
  RELATED_LIMIT_MAX: 24,
  CLUSTER_BATCH_MAX: 400,
  CLUSTER_MIN_SIZE: 2,
  CLUSTER_SIM_THRESHOLD: 0.8,
  SAMPLE_TARGETS_MAX: 8,
});

// ─── Pure helpers ────────────────────────────────────────────────────────────

function isPlainObject(v) {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

function trimStr(v) {
  return typeof v === "string" ? v.trim() : "";
}

/** Shape-validate a feature target reference (NOT access control). */
export function normalizeSelfVerseFeatureTarget({ targetType, targetId }) {
  const type = trimStr(targetType).toLowerCase();
  if (!TARGET_TYPE_SET.has(type)) return { ok: false, error: "unsupported target type" };
  const rawId = trimStr(targetId == null ? "" : String(targetId));
  if (!rawId || rawId.length > SELF_VERSE_FEATURE_LIMITS.TARGET_ID_MAX) {
    return { ok: false, error: "invalid target id" };
  }
  if (type === "post") {
    if (!/^\d+$/.test(rawId)) return { ok: false, error: "post target id must be numeric" };
    return { ok: true, targetType: type, targetId: rawId };
  }
  if (!/^[0-9a-z-]{8,64}$/i.test(rawId)) return { ok: false, error: "invalid resource target id" };
  return { ok: true, targetType: type, targetId: rawId };
}

/**
 * Media item signature: "video" | "gif" | "image" | null. Mirrors
 * discoveryLoopMetadata's (unexported) mediaItemSignature: reads mime hints,
 * the persisted `kind` (image|video from buildMediaFromMetaAndFiles), or a
 * url/name extension.
 */
export function classifySelfVerseMediaItem(m) {
  if (!isPlainObject(m)) return null;
  const mime = String(m.type || m.mime || m.mimeType || m.contentType || m.content_type || "").toLowerCase();
  const kind = String(m.kind || "").toLowerCase();
  const ref = String(m.url || m.name || m.storagePath || m.storage_path || "").toLowerCase();
  const clean = ref.split(/[?#]/)[0];
  const ext = clean.includes(".") ? clean.slice(clean.lastIndexOf(".") + 1) : "";

  const VIDEO_EXT = new Set(["mp4", "webm", "mov", "m4v", "ogv"]);
  const IMAGE_EXT = new Set(["jpg", "jpeg", "png", "webp", "avif", "heic", "heif", "bmp", "tif", "tiff"]);

  const isGif = mime === "image/gif" || ext === "gif";
  const isVideo = mime.startsWith("video/") || kind === "video" || VIDEO_EXT.has(ext);
  const isImage =
    (mime.startsWith("image/") && mime !== "image/gif") ||
    IMAGE_EXT.has(ext) ||
    (kind === "image" && !isGif);

  if (isVideo) return "video";
  if (isGif) return "gif";
  if (isImage) return "image";
  return null;
}

/**
 * A video item's REAL thumbnail/preview image url, if the media item carries
 * one. Today's composer (buildMediaFromMetaAndFiles) does not produce
 * thumbnails, so this usually returns null — which is exactly the honest
 * outcome: no thumbnail → no visual feature for that video.
 */
export function extractVideoThumbnailUrl(m) {
  if (!isPlainObject(m)) return null;
  const candidate =
    m.thumbnailUrl || m.thumbnail_url || m.thumbUrl || m.thumb_url ||
    m.posterUrl || m.poster_url || m.poster || m.previewUrl || m.preview_url || null;
  const url = trimStr(candidate);
  return url || null;
}

/**
 * Discovery Loop feature-input extractor. Reads the post's media array + the
 * SAFE metadata.discoveryLoop projection (never raw metadata) and plans which
 * feature kinds are honestly derivable:
 *
 *   clip_image ........ image/gif media urls exist (cover first, capped)
 *   thumbnail_image ... a video item carries a REAL thumbnail image url
 *   clip_text ......... title / caption / tags / prompt / drop text exists
 *
 * A video without a thumbnail contributes NO visual input. Never invents
 * urls, never claims video understanding.
 *
 * @returns {{ mediaType:(string|null), inputs: Array<{featureKind:string, imageUrls?:string[], text?:string}> }}
 */
export function extractSelfVerseTargetFeatureInputs(post) {
  const row = isPlainObject(post) ? post : {};
  const media = Array.isArray(row.media) ? row.media : [];
  const projection = projectDiscoveryLoopMetadata(row.metadata);
  const mediaType = projection?.mediaType || null;

  const imageUrls = [];
  const thumbnailUrls = [];
  const seen = new Set();

  // Cover-first ordering, same intent as the worker's extract_candidate_image_urls.
  const ordered = [...media].sort((a, b) => (b?.isCover === true) - (a?.isCover === true));
  for (const item of ordered) {
    const sig = classifySelfVerseMediaItem(item);
    if (sig === "image" || sig === "gif") {
      const url = trimStr(item.url);
      if (url && !seen.has(url) && imageUrls.length < SELF_VERSE_FEATURE_LIMITS.IMAGE_URLS_MAX) {
        seen.add(url);
        imageUrls.push(url);
      }
    } else if (sig === "video") {
      const thumb = extractVideoThumbnailUrl(item);
      if (thumb && !seen.has(thumb) && thumbnailUrls.length < SELF_VERSE_FEATURE_LIMITS.IMAGE_URLS_MAX) {
        seen.add(thumb);
        thumbnailUrls.push(thumb);
      }
    }
  }

  const textParts = [
    projection?.title,
    projection?.caption || trimStr(row.caption),
    (projection?.tags || []).join(" "),
    (projection?.moodTags || []).join(" "),
    (projection?.interestTags || []).join(" "),
    projection?.promptLabel,
    projection?.dropLabel,
  ]
    .map((s) => trimStr(s))
    .filter(Boolean);
  const text = textParts.join(" · ").slice(0, SELF_VERSE_FEATURE_LIMITS.TEXT_INPUT_MAX);

  const inputs = [];
  if (imageUrls.length > 0) inputs.push({ featureKind: "clip_image", imageUrls });
  if (thumbnailUrls.length > 0) inputs.push({ featureKind: "thumbnail_image", imageUrls: thumbnailUrls });
  if (text) inputs.push({ featureKind: "clip_text", text });

  return { mediaType, inputs };
}

const INPUT_EXTRACTORS = Object.freeze({
  [DISCOVERY_LOOP_RECIPE_KEY]: extractSelfVerseTargetFeatureInputs,
});

export function extractFeatureInputsForRecipe(recipeKey, post) {
  const extractor = INPUT_EXTRACTORS[String(recipeKey || "")];
  if (typeof extractor !== "function") return { mediaType: null, inputs: [] };
  return extractor(post);
}

/**
 * Deterministic hash of one feature's extraction inputs + model identity.
 * Same inputs → same hash → regeneration is skipped for a ready row.
 */
export function buildSelfVerseFeatureSourceHash({ featureKind, imageUrls = [], text = "", model = SELF_VERSE_EMBEDDING_MODEL }) {
  const canonical = JSON.stringify({
    k: String(featureKind || ""),
    u: (Array.isArray(imageUrls) ? imageUrls : []).map((u) => String(u)),
    t: String(text || ""),
    m: String(model || ""),
  });
  return createHash("sha256").update(canonical).digest("hex");
}

// ─── Vector math (backend-private helpers) ───────────────────────────────────

/** pgvector text literal "[a,b,…]" → float array, dimension-validated. */
export function parseVectorLiteral(value, dim = SELF_VERSE_EMBEDDING_DIM) {
  if (Array.isArray(value)) return embeddingAdapter.validateSelfVerseEmbedding(value, dim);
  const s = trimStr(value);
  if (!s.startsWith("[") || !s.endsWith("]")) return null;
  const parts = s.slice(1, -1).split(",");
  if (parts.length !== dim) return null;
  const out = new Array(dim);
  for (let i = 0; i < dim; i += 1) {
    const n = Number(parts[i]);
    if (!Number.isFinite(n)) return null;
    out[i] = n;
  }
  return out;
}

/** float array → pgvector text literal. */
export function vectorToLiteral(arr) {
  return "[" + arr.map((x) => Number(x).toFixed(6)).join(",") + "]";
}

/** Cosine similarity of L2-normalized vectors = dot product. */
export function cosineSimilarity(a, b) {
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
}

/** L2-normalized mean of vectors (the worker's own multi-image math). */
export function normalizedCentroid(vectors, dim = SELF_VERSE_EMBEDDING_DIM) {
  if (!Array.isArray(vectors) || vectors.length === 0) return null;
  const mean = new Array(dim).fill(0);
  for (const v of vectors) {
    if (!Array.isArray(v) || v.length !== dim) return null;
    for (let i = 0; i < dim; i += 1) mean[i] += v[i];
  }
  for (let i = 0; i < dim; i += 1) mean[i] /= vectors.length;
  let norm = 0;
  for (let i = 0; i < dim; i += 1) norm += mean[i] * mean[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < dim; i += 1) mean[i] /= norm;
  return mean;
}

/** cluster_<12-hex> id derived from scope + seed target (stable per recompute seed). */
export function buildSelfVerseClusterId({ verseId, recipeKey, featureKind, seedTargetKey }) {
  const h = createHash("sha256")
    .update(`${verseId}|${recipeKey}|${featureKind}|${seedTargetKey}`)
    .digest("hex")
    .slice(0, 12);
  return `cluster_${h}`;
}

// ─── Safe summaries (the ONLY externally consumable shapes) ──────────────────

/**
 * Structural allowlist: copies ONLY these display-safe keys, so an embedding /
 * centroid / raw vector can never ride along no matter what the row carries.
 */
export function buildSelfVerseMediaFeatureSummary(featureRow) {
  if (!isPlainObject(featureRow)) return null;
  return {
    targetType: featureRow.target_type ?? featureRow.targetType ?? null,
    targetId: featureRow.target_id != null ? String(featureRow.target_id) : (featureRow.targetId != null ? String(featureRow.targetId) : null),
    featureKind: featureRow.feature_kind ?? featureRow.featureKind ?? null,
    mediaType: featureRow.media_type ?? featureRow.mediaType ?? null,
    status: featureRow.status ?? null,
    embeddingModel: featureRow.embedding_model ?? featureRow.embeddingModel ?? null,
    clusterIds: Array.isArray(featureRow.cluster_ids) ? featureRow.cluster_ids.map(String) : [],
    updatedAt: featureRow.updated_at ?? featureRow.updatedAt ?? null,
  };
}

function buildRelatedTargetSummary(row) {
  return {
    targetType: String(row.target_type || "post"),
    targetId: String(row.target_id),
    mediaType: row.media_type || null,
    similarity: Number.isFinite(Number(row.similarity)) ? Number(Number(row.similarity).toFixed(4)) : null,
    // Conservative internal reason label — NOT user-facing product copy.
    reason: "similar_media_in_verse",
  };
}

function buildClusterSummary(row) {
  if (!isPlainObject(row)) return null;
  return {
    clusterId: String(row.cluster_id || ""),
    label: row.label || null,
    featureKind: row.feature_kind || null,
    size: Number(row.size) || 0,
    sampleTargetIds: Array.isArray(row.sample_target_ids) ? row.sample_target_ids.map(String) : [],
    status: row.status || null,
    updatedAt: row.updated_at || null,
  };
}

// ─── Orchestration ───────────────────────────────────────────────────────────

function defaultDeps() {
  return { model: featureModel, adapter: embeddingAdapter };
}

function invalid(error, code = "FEATURE_INVALID") {
  return { ok: false, httpStatus: 400, code, error };
}

/**
 * Fail-closed target access for feature GENERATION: the target must exist,
 * belong to THIS verse, and be moderation-visible. Private/member posts may
 * still be embedded (features are backend-private; the verse owns its
 * content) — but removed/quarantined targets never get features, and lookup
 * failures skip rather than guess.
 *
 * deps.getModerationState is optional; when absent, generation proceeds only
 * for posts (still verse-scoped) and Phase 5 moderation cleanup applies.
 */
export async function resolveSelfVerseFeatureTargetAccess({
  verseId, targetType, targetId,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  if (targetType !== "post") {
    return { allowed: false, skipped: true, reason: "target_type_deferred" };
  }
  let postRes;
  try {
    postRes = await model.fetchFeatureTargetPost(targetId);
  } catch {
    return { allowed: false, skipped: true, reason: "target_not_found" };
  }
  const post = postRes?.ok ? postRes.post : null;
  if (!post) return { allowed: false, skipped: true, reason: "target_not_found" };
  if (String(post.verse_id ?? "") !== String(verseId)) {
    return { allowed: false, skipped: true, reason: "target_not_found" };
  }
  if (typeof deps.getModerationState === "function") {
    try {
      const modState = await deps.getModerationState("post", String(targetId));
      if (modState && modState.visibility_state !== "visible") {
        return { allowed: false, skipped: true, reason: "content_moderated" };
      }
    } catch {
      return { allowed: false, skipped: true, reason: "moderation_unavailable" };
    }
  }
  return { allowed: true, post };
}

/**
 * Strategy A enqueue: plan the honest feature kinds for a Discovery Loop post
 * and (re-)arm one durable job per kind. Existing feature rows for the post
 * are marked stale first on updates (`stale: true`) so removed media kinds
 * don't linger as ready. NEVER throws and never blocks the caller's write:
 * a missing table degrades to { ok:true, enqueued:0, reason }.
 */
export async function enqueueSelfVerseTargetFeatureJobsForPost({
  verseId, recipeKey, recipeInstanceId = null, post, stale = false,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  try {
    const vid = Number(verseId);
    if (!Number.isFinite(vid) || vid <= 0) return { ok: false, enqueued: 0, reason: "bad_verse" };
    if (!isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) {
      return { ok: true, enqueued: 0, reason: "unsupported_recipe" };
    }
    const postId = post?.id != null ? String(post.id) : null;
    if (!postId || !/^\d+$/.test(postId)) return { ok: false, enqueued: 0, reason: "bad_target" };

    const { mediaType, inputs } = extractFeatureInputsForRecipe(recipeKey, post);

    if (stale) {
      const staled = await model.markTargetFeaturesStaleForPost({ verseId: vid, postId: Number(postId) });
      if (!staled.ok && staled.code === FEATURE_STORE_ABSENT) {
        return { ok: true, enqueued: 0, reason: "feature_store_absent" };
      }
    }

    let enqueued = 0;
    for (const input of inputs) {
      const sourceHash = buildSelfVerseFeatureSourceHash(input);
      const res = await model.enqueueFeatureJob({
        verse_id: vid,
        recipe_key: String(recipeKey),
        recipe_instance_id: recipeInstanceId || null,
        target_type: "post",
        target_id: postId,
        feature_kind: input.featureKind,
        payload: {
          sourcePostId: Number(postId),
          mediaType: mediaType || null,
          imageUrls: input.imageUrls || [],
          text: input.text || "",
          sourceHash,
        },
      });
      if (res.ok) enqueued += 1;
      else if (res.code === FEATURE_STORE_ABSENT) {
        return { ok: true, enqueued, reason: "feature_store_absent" };
      }
    }
    return { ok: true, enqueued, plannedKinds: inputs.map((i) => i.featureKind) };
  } catch (err) {
    logger.warn({ err, verseId, context: "enqueueSelfVerseTargetFeatureJobsForPost" }, "feature enqueue failed (non-blocking)");
    return { ok: false, enqueued: 0, reason: "enqueue_failed" };
  }
}

/**
 * Generate + persist ONE feature row for a target/kind from already-extracted
 * inputs. Dimension/model validation lives in the adapter; a failed embed
 * writes an honest failed/skipped row (no vector) instead of throwing.
 * source_hash idempotence: an existing READY row with the same hash + model
 * short-circuits.
 */
export async function generateSelfVerseTargetFeature({
  verseId, recipeKey, recipeInstanceId = null,
  targetType, targetId, featureKind,
  imageUrls = [], text = "", mediaType = null, sourcePostId = null,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  const adapter = deps.adapter || embeddingAdapter;

  const vid = Number(verseId);
  if (!Number.isFinite(vid) || vid <= 0) return invalid("valid verse id required", "FEATURE_BAD_VERSE");
  if (!isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) {
    return { ok: true, generated: false, reason: "unsupported_recipe" };
  }
  const target = normalizeSelfVerseFeatureTarget({ targetType, targetId });
  if (!target.ok) return invalid(target.error, "FEATURE_BAD_TARGET");
  if (!FEATURE_KIND_SET.has(String(featureKind))) return invalid("unsupported feature kind", "FEATURE_BAD_KIND");
  // clip_fused is reserved: no fused blend is written in Phase 4B.
  if (featureKind === "clip_fused") {
    return { ok: true, generated: false, reason: "feature_kind_deferred" };
  }

  const isVisual = featureKind === "clip_image" || featureKind === "thumbnail_image";
  const urls = (Array.isArray(imageUrls) ? imageUrls : []).map((u) => trimStr(u)).filter(Boolean);
  const textInput = trimStr(text).slice(0, SELF_VERSE_FEATURE_LIMITS.TEXT_INPUT_MAX);
  if (isVisual && urls.length === 0) {
    // The honesty wall: a visual feature with no real image input is never
    // generated (this is the "video without thumbnail" case).
    return { ok: true, generated: false, reason: "no_visual_input" };
  }
  if (!isVisual && !textInput) {
    return { ok: true, generated: false, reason: "no_text_input" };
  }

  const sourceHash = buildSelfVerseFeatureSourceHash({
    featureKind,
    imageUrls: isVisual ? urls : [],
    text: isVisual ? "" : textInput,
  });

  const scope = {
    verseId: vid,
    recipeKey: String(recipeKey),
    targetType: target.targetType,
    targetId: target.targetId,
    featureKind,
  };

  const existing = await model.getTargetFeature(scope);
  if (existing.ok && existing.feature) {
    const f = existing.feature;
    if (
      f.status === "ready" &&
      f.source_hash === sourceHash &&
      f.embedding_model === SELF_VERSE_EMBEDDING_MODEL
    ) {
      return { ok: true, generated: false, reason: "source_unchanged", feature: buildSelfVerseMediaFeatureSummary(f) };
    }
  } else if (!existing.ok && existing.code === FEATURE_STORE_ABSENT) {
    return { ok: true, generated: false, reason: "feature_store_absent" };
  }

  const embedRes = isVisual
    ? await adapter.embedSelfVerseImages(urls)
    : await adapter.embedSelfVerseText(textInput);

  const nowIso = new Date().toISOString();
  const baseRow = {
    verse_id: vid,
    recipe_key: String(recipeKey),
    recipe_instance_id: recipeInstanceId || null,
    target_type: target.targetType,
    target_id: target.targetId,
    source_post_id: sourcePostId != null ? Number(sourcePostId) : (target.targetType === "post" ? Number(target.targetId) : null),
    source_resource_id: target.targetType === "resource" ? target.targetId : null,
    media_type: mediaType || null,
    feature_kind: featureKind,
    embedding_model: SELF_VERSE_EMBEDDING_MODEL,
    embedding_dim: SELF_VERSE_EMBEDDING_DIM,
    embedding_version: embedRes.ok ? embedRes.version : null,
    source_hash: sourceHash,
    text_features: !isVisual && textInput ? { textLength: textInput.length } : {},
    visual_features: isVisual ? { imageCount: urls.length } : {},
    updated_at: nowIso,
  };

  if (!embedRes.ok) {
    const skippedCodes = new Set(["worker_unconfigured", "empty_input"]);
    const status = skippedCodes.has(embedRes.code) ? "skipped" : "failed";
    const saved = await model.upsertTargetFeature({
      ...baseRow,
      embedding: null,
      status,
      error: String(embedRes.code || "embed_failed").slice(0, 200),
    });
    if (!saved.ok && saved.code === FEATURE_STORE_ABSENT) {
      return { ok: true, generated: false, reason: "feature_store_absent" };
    }
    return {
      ok: true,
      generated: false,
      reason: embedRes.code || "embed_failed",
      feature: saved.ok ? buildSelfVerseMediaFeatureSummary(saved.feature) : null,
    };
  }

  const saved = await model.upsertTargetFeature({
    ...baseRow,
    embedding: vectorToLiteral(embedRes.embedding),
    status: "ready",
    error: null,
    embedding_updated_at: nowIso,
  });
  if (!saved.ok) {
    if (saved.code === FEATURE_STORE_ABSENT) return { ok: true, generated: false, reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: saved.code, error: "feature upsert failed" };
  }
  return { ok: true, generated: true, feature: buildSelfVerseMediaFeatureSummary(saved.feature) };
}

/**
 * Generate every honestly-derivable feature for one post target (access
 * resolved fail-closed first). Used by the job processor and tests; also the
 * building block for a future backfill.
 */
export async function generateSelfVerseTargetFeatures({
  verseId, recipeKey, recipeInstanceId = null, targetType = "post", targetId,
}, deps = defaultDeps()) {
  const access = await resolveSelfVerseFeatureTargetAccess({ verseId, targetType, targetId }, deps);
  if (!access.allowed) {
    return { ok: true, generated: 0, skipped: true, reason: access.reason };
  }
  const { mediaType, inputs } = extractFeatureInputsForRecipe(recipeKey, access.post);
  const results = [];
  let generated = 0;
  for (const input of inputs) {
    const res = await generateSelfVerseTargetFeature({
      verseId, recipeKey, recipeInstanceId,
      targetType, targetId,
      featureKind: input.featureKind,
      imageUrls: input.imageUrls || [],
      text: input.text || "",
      mediaType,
      sourcePostId: Number(targetId),
    }, deps);
    if (res.ok && res.generated) generated += 1;
    results.push({ featureKind: input.featureKind, ok: !!res.ok, generated: !!res.generated, reason: res.reason || null });
  }
  return { ok: true, generated, results };
}

/** Thin validated upsert for tests/admin backfills. Vector must pre-validate. */
export async function recordSelfVerseTargetFeature(row, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  const target = normalizeSelfVerseFeatureTarget({ targetType: row?.targetType, targetId: row?.targetId });
  if (!target.ok) return invalid(target.error, "FEATURE_BAD_TARGET");
  if (!FEATURE_KIND_SET.has(String(row?.featureKind))) return invalid("unsupported feature kind", "FEATURE_BAD_KIND");
  const embedding = row?.embedding != null
    ? embeddingAdapter.validateSelfVerseEmbedding(row.embedding)
    : null;
  if (row?.embedding != null && !embedding) return invalid("invalid embedding dimension", "FEATURE_BAD_EMBEDDING");
  const saved = await model.upsertTargetFeature({
    verse_id: Number(row.verseId),
    recipe_key: String(row.recipeKey),
    recipe_instance_id: row.recipeInstanceId || null,
    target_type: target.targetType,
    target_id: target.targetId,
    source_post_id: target.targetType === "post" ? Number(target.targetId) : null,
    source_resource_id: target.targetType === "resource" ? target.targetId : null,
    media_type: row.mediaType || null,
    feature_kind: String(row.featureKind),
    embedding: embedding ? vectorToLiteral(embedding) : null,
    embedding_model: row.embeddingModel || SELF_VERSE_EMBEDDING_MODEL,
    embedding_dim: SELF_VERSE_EMBEDDING_DIM,
    embedding_version: row.embeddingVersion || null,
    source_hash: row.sourceHash || null,
    status: embedding ? "ready" : "skipped",
    updated_at: new Date().toISOString(),
  });
  if (!saved.ok) {
    if (saved.code === FEATURE_STORE_ABSENT) return { ok: true, recorded: false, reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: saved.code, error: "feature upsert failed" };
  }
  return { ok: true, recorded: true, feature: buildSelfVerseMediaFeatureSummary(saved.feature) };
}

/** Safe feature summaries for a target (never vectors). */
export async function getSelfVerseTargetFeatures({
  verseId, recipeKey, targetType, targetId,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  const res = await model.listTargetFeatures({ verseId: Number(verseId), recipeKey, targetType, targetId });
  if (!res.ok) {
    if (res.code === FEATURE_STORE_ABSENT) return { ok: true, features: [], reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: res.code, error: "feature read failed" };
  }
  return { ok: true, features: res.features.map(buildSelfVerseMediaFeatureSummary) };
}

// ─── Job processing ──────────────────────────────────────────────────────────

/** Process one claimed job row. Never throws; completes the job honestly. */
export async function processSelfVerseTargetFeatureJob(job, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  try {
    const payload = isPlainObject(job?.payload) ? job.payload : {};
    const access = await resolveSelfVerseFeatureTargetAccess({
      verseId: job.verse_id,
      targetType: job.target_type,
      targetId: job.target_id,
    }, deps);
    if (!access.allowed) {
      await model.completeFeatureJob({ id: job.id, status: "skipped", lastError: access.reason });
      return { ok: true, jobId: job.id, status: "skipped", reason: access.reason };
    }
    const res = await generateSelfVerseTargetFeature({
      verseId: job.verse_id,
      recipeKey: job.recipe_key,
      recipeInstanceId: job.recipe_instance_id || null,
      targetType: job.target_type,
      targetId: job.target_id,
      featureKind: job.feature_kind,
      imageUrls: Array.isArray(payload.imageUrls) ? payload.imageUrls : [],
      text: payload.text || "",
      mediaType: payload.mediaType || null,
      sourcePostId: payload.sourcePostId != null ? Number(payload.sourcePostId) : null,
    }, deps);
    if (res.ok && (res.generated || res.reason === "source_unchanged")) {
      await model.completeFeatureJob({ id: job.id, status: "done" });
      return { ok: true, jobId: job.id, status: "done", generated: !!res.generated };
    }
    const terminalSkips = new Set(["no_visual_input", "no_text_input", "feature_kind_deferred", "unsupported_recipe"]);
    const status = terminalSkips.has(res.reason) ? "skipped" : "failed";
    await model.completeFeatureJob({ id: job.id, status, lastError: res.reason || res.code || "generation_failed" });
    return { ok: true, jobId: job.id, status, reason: res.reason || null };
  } catch (err) {
    logger.warn({ err, jobId: job?.id, context: "processSelfVerseTargetFeatureJob" }, "feature job failed");
    await model.completeFeatureJob({ id: job.id, status: "failed", lastError: err?.message || "processing_error" }).catch(() => {});
    return { ok: true, jobId: job?.id || null, status: "failed" };
  }
}

/** Claim + process pending jobs (manager process route / ops script). */
export async function processSelfVerseFeatureJobs({
  verseId = null, recipeKey = null, limit = 5, lockedBy = "self-verse-feature-adapter",
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  const claimed = await model.claimFeatureJobs({ verseId, recipeKey, limit, lockedBy });
  if (!claimed.ok) {
    if (claimed.code === FEATURE_STORE_ABSENT) {
      return { ok: true, claimed: 0, done: 0, failed: 0, skipped: 0, reason: "feature_store_absent" };
    }
    return { ok: false, httpStatus: 500, code: claimed.code, error: "job claim failed" };
  }
  const counts = { claimed: claimed.jobs.length, done: 0, failed: 0, skipped: 0 };
  for (const job of claimed.jobs) {
    const res = await processSelfVerseTargetFeatureJob(job, deps);
    if (res.status === "done") counts.done += 1;
    else if (res.status === "skipped") counts.skipped += 1;
    else counts.failed += 1;
  }
  return { ok: true, ...counts };
}

// ─── Scoped similarity / related targets ─────────────────────────────────────

/**
 * BACKEND-PRIVATE scoped KNN by explicit query embedding (future ranking
 * input). Dimension is validated before the RPC; the RPC re-applies every
 * scope filter before vector ordering. Never exposed on a route in Phase 4B.
 */
export async function findSelfVerseSimilarTargets({
  verseId, recipeKey, featureKind, queryEmbedding, limit = 24, excludeTarget = null,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  if (!isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) return { ok: true, targets: [] };
  if (!FEATURE_KIND_SET.has(String(featureKind))) return invalid("unsupported feature kind", "FEATURE_BAD_KIND");
  const query = embeddingAdapter.validateSelfVerseEmbedding(queryEmbedding);
  if (!query) return invalid("invalid query embedding dimension", "FEATURE_BAD_EMBEDDING");
  const res = await model.rpcSimilarTargets({
    verseId: Number(verseId),
    recipeKey: String(recipeKey),
    featureKind: String(featureKind),
    queryEmbeddingLiteral: vectorToLiteral(query),
    embeddingModel: SELF_VERSE_EMBEDDING_MODEL,
    limit: Math.min(Math.max(1, limit), SELF_VERSE_FEATURE_LIMITS.KNN_LIMIT_MAX),
    excludeTargetType: excludeTarget?.targetType || null,
    excludeTargetId: excludeTarget?.targetId != null ? String(excludeTarget.targetId) : null,
  });
  if (!res.ok) {
    if (res.code === FEATURE_STORE_ABSENT) return { ok: true, targets: [], reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: res.code, error: "similarity lookup failed" };
  }
  return { ok: true, targets: res.rows.map(buildRelatedTargetSummary) };
}

/**
 * Related targets seeded by an existing target's own feature row, VIEWER
 * ACCESS FILTERED fail-closed: every candidate post is re-checked (same
 * verse, moderation-visible, and public unless the viewer is the author or a
 * manager). A candidate that cannot be verified is dropped — inaccessible
 * targets never leak through similarity. Returns safe summaries only.
 *
 * viewerContext: { viewerSubaccountId, role, isOwner } (all optional; absent
 * viewer context ⇒ public-only results).
 */
export async function findSelfVerseRelatedTargets({
  verseId, recipeKey, targetType, targetId, featureKind = "clip_image",
  limit = 12, viewerContext = {},
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  if (!isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) return { ok: true, related: [] };
  const target = normalizeSelfVerseFeatureTarget({ targetType, targetId });
  if (!target.ok) return invalid(target.error, "FEATURE_BAD_TARGET");
  if (!FEATURE_KIND_SET.has(String(featureKind))) return invalid("unsupported feature kind", "FEATURE_BAD_KIND");

  const capped = Math.min(Math.max(1, limit), SELF_VERSE_FEATURE_LIMITS.RELATED_LIMIT_MAX);
  const res = await model.rpcRelatedTargets({
    verseId: Number(verseId),
    recipeKey: String(recipeKey),
    targetType: target.targetType,
    targetId: target.targetId,
    featureKind: String(featureKind),
    // Over-fetch so access filtering can still fill the page.
    limit: Math.min(capped * 2, SELF_VERSE_FEATURE_LIMITS.KNN_LIMIT_MAX),
  });
  if (!res.ok) {
    if (res.code === FEATURE_STORE_ABSENT) return { ok: true, related: [], reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: res.code, error: "related lookup failed" };
  }

  // COMMAND PANEL V2 — Phase 1. A fourth local manager list (owner/mod/moderator
  // /admin) lived here and matched none of the other three exactly. One lookup.
  const isManager = viewerContext.isOwner === true || can(
    resolveVerseActor({ membershipRole: viewerContext.role ?? null, membershipStatus: "active" }),
    VERSE_CAPABILITY.MODERATION_REVIEW,
  );
  const viewerSubaccountId = viewerContext.viewerSubaccountId != null
    ? String(viewerContext.viewerSubaccountId)
    : null;

  const related = [];
  for (const row of res.rows) {
    if (related.length >= capped) break;
    if (String(row.target_type) !== "post") continue; // post targets only in Phase 4B
    let post = null;
    try {
      const postRes = await model.fetchFeatureTargetPost(String(row.target_id));
      post = postRes?.ok ? postRes.post : null;
    } catch {
      post = null;
    }
    if (!post) continue; // fail closed
    if (String(post.verse_id ?? "") !== String(verseId)) continue;
    if (typeof deps.getModerationState === "function") {
      try {
        const modState = await deps.getModerationState("post", String(row.target_id));
        if (modState && modState.visibility_state !== "visible") continue;
      } catch {
        continue; // fail closed
      }
    }
    const visibility = String(post.visibility || "public").toLowerCase();
    const isAuthor = viewerSubaccountId != null &&
      String(post.verse_subaccount_id ?? "") === viewerSubaccountId;
    if (visibility !== "public" && !isAuthor && !isManager) continue;
    related.push(buildRelatedTargetSummary(row));
  }
  return { ok: true, related };
}

// ─── Clustering (verse/recipe-scoped media groups) ───────────────────────────

/**
 * Minimal generic cluster recompute for one verse + recipe + feature kind:
 * greedy centroid grouping over the scope's ready vectors (cosine ≥
 * threshold joins the nearest cluster, else seeds a new one), then persists
 * cluster rows and stamps cluster_ids back onto the feature rows. Everything
 * read and written is inside verse_id + recipe_key — a cross-verse or
 * cross-recipe merge is structurally impossible, and nothing ever touches
 * verse_aesthetics_seed. Labels stay null (no generated creative names).
 */
export async function assignSelfVerseMediaClusters({
  verseId, recipeKey, featureKind = "clip_image",
  threshold = SELF_VERSE_FEATURE_LIMITS.CLUSTER_SIM_THRESHOLD,
  maxTargets = SELF_VERSE_FEATURE_LIMITS.CLUSTER_BATCH_MAX,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  const vid = Number(verseId);
  if (!Number.isFinite(vid) || vid <= 0) return invalid("valid verse id required", "FEATURE_BAD_VERSE");
  if (!isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) {
    return { ok: true, clusters: [], assigned: 0, reason: "unsupported_recipe" };
  }
  if (!FEATURE_KIND_SET.has(String(featureKind))) return invalid("unsupported feature kind", "FEATURE_BAD_KIND");
  const simThreshold = Math.min(Math.max(Number(threshold) || SELF_VERSE_FEATURE_LIMITS.CLUSTER_SIM_THRESHOLD, 0.5), 0.98);

  const vecRes = await model.listTargetFeatureVectors({
    verseId: vid, recipeKey: String(recipeKey), featureKind: String(featureKind), limit: maxTargets,
  });
  if (!vecRes.ok) {
    if (vecRes.code === FEATURE_STORE_ABSENT) return { ok: true, clusters: [], assigned: 0, reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: vecRes.code, error: "cluster read failed" };
  }

  const members = [];
  for (const row of vecRes.features) {
    if (row.embedding_model !== SELF_VERSE_EMBEDDING_MODEL) continue; // never mix models
    const vec = parseVectorLiteral(row.embedding);
    if (!vec) continue; // dimension-invalid rows never cluster
    members.push({ targetType: String(row.target_type), targetId: String(row.target_id), vec });
  }
  if (members.length < SELF_VERSE_FEATURE_LIMITS.CLUSTER_MIN_SIZE) {
    return { ok: true, clusters: [], assigned: 0, reason: "insufficient_features" };
  }

  // Greedy centroid grouping (deterministic over the scope's member order).
  const clusters = [];
  for (const m of members) {
    let best = null;
    let bestSim = -1;
    for (const c of clusters) {
      const sim = cosineSimilarity(m.vec, c.centroid);
      if (sim > bestSim) { bestSim = sim; best = c; }
    }
    if (best && bestSim >= simThreshold) {
      best.members.push(m);
      best.centroid = normalizedCentroid(best.members.map((x) => x.vec));
    } else {
      clusters.push({ seedKey: `${m.targetType}:${m.targetId}`, members: [m], centroid: m.vec });
    }
  }

  const kept = clusters.filter((c) => c.members.length >= SELF_VERSE_FEATURE_LIMITS.CLUSTER_MIN_SIZE);
  const nowIso = new Date().toISOString();
  const summaries = [];
  let assigned = 0;

  for (const c of kept) {
    const clusterId = buildSelfVerseClusterId({
      verseId: vid, recipeKey: String(recipeKey), featureKind: String(featureKind), seedTargetKey: c.seedKey,
    });
    const upserted = await model.upsertMediaCluster({
      verse_id: vid,
      recipe_key: String(recipeKey),
      cluster_id: clusterId,
      label: null,
      feature_kind: String(featureKind),
      centroid: vectorToLiteral(c.centroid),
      embedding_model: SELF_VERSE_EMBEDDING_MODEL,
      embedding_dim: SELF_VERSE_EMBEDDING_DIM,
      size: c.members.length,
      sample_target_ids: c.members.slice(0, SELF_VERSE_FEATURE_LIMITS.SAMPLE_TARGETS_MAX).map((m) => `${m.targetType}:${m.targetId}`),
      status: "active",
      updated_at: nowIso,
    });
    if (!upserted.ok) {
      if (upserted.code === FEATURE_STORE_ABSENT) return { ok: true, clusters: summaries, assigned, reason: "feature_store_absent" };
      continue;
    }
    for (const m of c.members) {
      const stamped = await model.updateFeatureClusterIds({
        verseId: vid, recipeKey: String(recipeKey),
        targetType: m.targetType, targetId: m.targetId,
        featureKind: String(featureKind), clusterIds: [clusterId],
      });
      if (stamped.ok) assigned += 1;
    }
    summaries.push(buildClusterSummary(upserted.cluster));
  }

  return { ok: true, clusters: summaries, assigned };
}

/** Safe cluster summaries for a scope (no centroids). */
export async function getSelfVerseMediaClusters({
  verseId, recipeKey, featureKind = null,
}, deps = defaultDeps()) {
  const model = deps.model || featureModel;
  const res = await model.listMediaClusters({ verseId: Number(verseId), recipeKey, featureKind });
  if (!res.ok) {
    if (res.code === FEATURE_STORE_ABSENT) return { ok: true, clusters: [], reason: "feature_store_absent" };
    return { ok: false, httpStatus: 500, code: res.code, error: "cluster read failed" };
  }
  return { ok: true, clusters: res.clusters.map(buildClusterSummary) };
}

// ─── Ranking preparation (backend-private; Phase 5 consumes) ────────────────

/**
 * Pure, BACKEND-PRIVATE candidate-fact builder for the future Phase 5 ranker.
 * Combines a target's Phase 4A aggregate stats with its Phase 4B feature
 * summary + the viewer's own suppression state into one flat fact row. No
 * vectors, no other viewer's data, no user-facing copy. Not wired to any
 * route.
 */
export function buildSelfVerseAdaptiveCandidateFacts({
  targetType, targetId, targetStats = null, featureSummaries = [], viewerSuppressions = [],
}) {
  const key = `${String(targetType)}:${String(targetId)}`;
  const suppressed = (Array.isArray(viewerSuppressions) ? viewerSuppressions : []).some(
    (s) => `${s.targetType}:${s.targetId}` === key
  );
  const kinds = (Array.isArray(featureSummaries) ? featureSummaries : [])
    .filter((f) => f && f.status === "ready")
    .map((f) => f.featureKind);
  const clusterIds = [...new Set(
    (Array.isArray(featureSummaries) ? featureSummaries : [])
      .flatMap((f) => (Array.isArray(f?.clusterIds) ? f.clusterIds : []))
  )];
  return {
    targetKey: key,
    targetType: String(targetType),
    targetId: String(targetId),
    positiveScore: Number(targetStats?.positive_score) || 0,
    negativeScore: Number(targetStats?.negative_score) || 0,
    safetyState: targetStats?.safety_state || null,
    suppressedForViewer: suppressed,
    readyFeatureKinds: kinds,
    clusterIds,
    hasVisualFeature: kinds.includes("clip_image") || kinds.includes("thumbnail_image"),
    hasTextFeature: kinds.includes("clip_text"),
  };
}
