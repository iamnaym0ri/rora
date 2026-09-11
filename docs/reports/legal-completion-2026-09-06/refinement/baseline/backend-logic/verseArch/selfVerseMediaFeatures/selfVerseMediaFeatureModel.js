// SELF-VERSE MEDIA FEATURES — Phase 4B Model (backend, DB layer)
// Owner: the single reader/writer for the three generic self-verse media
// feature tables (self_verse_target_features / self_verse_media_clusters /
// self_verse_target_feature_jobs) plus the two scoped KNN RPCs
// (self_verse_similar_targets / self_verse_related_targets) and the narrow
// rora_posts read the feature extractor needs.
//
// Mirrors selfVerseSignalModel.js: every function takes an injectable
// `db = supabase` (so contract tests run against a fake chainable client),
// every read/write is scoped by verse_id + recipe_key, and a missing table /
// function degrades gracefully (PGRST205 / 42P01 / PGRST202 / 42883 →
// honest "feature store absent" rather than a 500). The SQL lives at
// backend-logic/scripts/sql/2026-07-08_self_verse_media_features.sql.
//
// PRIVACY SPLIT: reads come in two tiers.
//   * SAFE_* column lists NEVER include the embedding/centroid vector — these
//     feed anything that could reach a response.
//   * the *Vectors functions DO read vectors and are BACKEND-PRIVATE — only
//     the cluster assigner and similarity seeding consume them; no controller
//     returns their output.
//
// FORBIDDEN (Phase 4B brief): this module never touches the legacy Aesthetic
// Verse vector tables — verse_embedding_jobs, verse_feed_post_features,
// verse_feed_user_profiles, verse_aesthetics_seed, verse_seed_asset_features,
// verse_seed_embedding_jobs, verse_builder_feature_sources — never calls the
// legacy aesthetic KNN RPCs, and never keys anything by verse_type.

import { supabase } from "../../shared/db.js";
import { logger } from "../../shared/logger.js";

// 42P01/PGRST205: missing table. 42883/PGRST202: missing function (RPC).
const MISSING_STORE_CODES = new Set(["42P01", "PGRST205", "PGRST204", "42883", "PGRST202"]);

export const FEATURE_STORE_ABSENT = "FEATURE_STORE_ABSENT";

const FEATURES_TABLE = "self_verse_target_features";
const CLUSTERS_TABLE = "self_verse_media_clusters";
const JOBS_TABLE = "self_verse_target_feature_jobs";

// Vector columns are deliberately ABSENT from the safe lists.
const SAFE_FEATURE_COLS =
  "verse_id, recipe_key, recipe_instance_id, target_type, target_id, " +
  "source_post_id, source_resource_id, media_type, feature_kind, " +
  "embedding_model, embedding_dim, embedding_version, source_hash, " +
  "text_features, visual_features, tags, metadata, cluster_ids, status, " +
  "error, embedding_updated_at, created_at, updated_at";

const SAFE_CLUSTER_COLS =
  "verse_id, recipe_key, cluster_id, label, feature_kind, embedding_model, " +
  "embedding_dim, size, tags, sample_target_ids, metadata, status, " +
  "created_at, updated_at";

const JOB_COLS =
  "id, verse_id, recipe_key, recipe_instance_id, target_type, target_id, " +
  "feature_kind, payload, status, priority, attempts, locked_at, locked_by, " +
  "available_at, last_error, created_at, updated_at";

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function isMissingStoreError(err, tableHint = "self_verse_") {
  if (!err) return false;
  const code = String(err.code || "").trim();
  if (MISSING_STORE_CODES.has(code)) return true;
  const msg = String(err.message || "").toLowerCase();
  return msg.includes(tableHint) && (msg.includes("does not exist") || msg.includes("schema cache"));
}

function storeAbsent(context, scope) {
  logger.warn({ ...scope, context }, "self-verse media feature store absent — operation skipped");
  return { ok: false, code: FEATURE_STORE_ABSENT };
}

// ─── Target features ─────────────────────────────────────────────────────────

export async function upsertTargetFeature(row, db = supabase) {
  const { data, error } = await db
    .from(FEATURES_TABLE)
    .upsert(row, { onConflict: "verse_id,recipe_key,target_type,target_id,feature_kind" })
    .select(SAFE_FEATURE_COLS)
    .single();
  if (error) {
    if (isMissingStoreError(error)) {
      return storeAbsent("upsertTargetFeature", { verseId: row?.verse_id, recipeKey: row?.recipe_key });
    }
    return { ok: false, code: error.code || "FEATURE_UPSERT_FAILED", error };
  }
  return { ok: true, feature: data };
}

export async function getTargetFeature(
  { verseId, recipeKey, targetType, targetId, featureKind },
  db = supabase
) {
  const { data, error } = await db
    .from(FEATURES_TABLE)
    .select(SAFE_FEATURE_COLS)
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("target_type", String(targetType))
    .eq("target_id", String(targetId))
    .eq("feature_kind", String(featureKind))
    .maybeSingle();
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_READ_FAILED", error };
  }
  return { ok: true, feature: data || null };
}

export async function listTargetFeatures(
  { verseId, recipeKey, targetType = null, targetId = null, featureKind = null, status = null, limit = 100 },
  db = supabase
) {
  let q = db
    .from(FEATURES_TABLE)
    .select(SAFE_FEATURE_COLS)
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey));
  if (targetType) q = q.eq("target_type", String(targetType));
  if (targetId != null) q = q.eq("target_id", String(targetId));
  if (featureKind) q = q.eq("feature_kind", String(featureKind));
  if (status) q = q.eq("status", String(status));
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(Math.min(Math.max(1, limit), 500));
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_LIST_FAILED", error };
  }
  return { ok: true, features: data || [] };
}

/**
 * BACKEND-PRIVATE: ready feature rows INCLUDING the embedding vector (as the
 * pgvector text literal supabase returns). Only the cluster assigner and
 * similarity seeding may consume this — never a controller response.
 */
export async function listTargetFeatureVectors(
  { verseId, recipeKey, featureKind, limit = 400 },
  db = supabase
) {
  const { data, error } = await db
    .from(FEATURES_TABLE)
    .select("target_type, target_id, feature_kind, embedding, embedding_model, embedding_dim, media_type, cluster_ids, updated_at")
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("feature_kind", String(featureKind))
    .eq("status", "ready")
    .not("embedding", "is", null)
    .order("updated_at", { ascending: false })
    .limit(Math.min(Math.max(1, limit), 1000));
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_VECTOR_LIST_FAILED", error };
  }
  return { ok: true, features: data || [] };
}

/**
 * BACKEND-PRIVATE: ready feature vectors for an explicit set of targets, one
 * feature kind, in ONE scoped query (verse + recipe + kind + target_id IN …).
 * The ranker consumes this to build its candidate/reference vector map; the
 * vectors never leave the backend. Rows come back as the pgvector text
 * literal (parsed by the service).
 */
export async function listTargetFeatureVectorsByTargets(
  { verseId, recipeKey, featureKind, targetType = "post", targetIds = [] },
  db = supabase
) {
  const ids = (Array.isArray(targetIds) ? targetIds : []).map((v) => String(v)).filter(Boolean);
  if (ids.length === 0) return { ok: true, features: [] };
  const { data, error } = await db
    .from(FEATURES_TABLE)
    .select("target_type, target_id, feature_kind, embedding, embedding_model, embedding_dim, media_type, status")
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("feature_kind", String(featureKind))
    .eq("target_type", String(targetType))
    .eq("status", "ready")
    .not("embedding", "is", null)
    .in("target_id", ids);
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_VECTOR_BY_TARGETS_FAILED", error };
  }
  return { ok: true, features: data || [] };
}

/**
 * Mark every feature row sourced from a post as SKIPPED (moderation removal
 * hook). Unlike stale — which invites regeneration — skipped rows are inert:
 * they are excluded from KNN/cluster/rank inputs and never re-armed on their
 * own. Used when a post is removed/quarantined so its vectors keep no active
 * influence.
 */
export async function skipTargetFeaturesForPost({ verseId, postId, error: reason = null }, db = supabase) {
  const { data, error } = await db
    .from(FEATURES_TABLE)
    .update({
      status: "skipped",
      error: reason ? String(reason).slice(0, 200) : "moderation_removed",
      updated_at: new Date().toISOString(),
    })
    .eq("verse_id", num(verseId))
    .eq("source_post_id", num(postId))
    .select("target_id, feature_kind");
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_SKIP_FAILED", error };
  }
  return { ok: true, skipped: (data || []).length };
}

/**
 * Skip any pending/processing jobs for a post's target (moderation removal).
 * Jobs carry no source_post_id — a post's job is keyed by target_type='post'
 * + target_id = the post id, so we scope by that.
 */
export async function skipFeatureJobsForPost({ verseId, recipeKey = null, postId }, db = supabase) {
  let q = db
    .from(JOBS_TABLE)
    .update({
      status: "skipped",
      locked_at: null,
      locked_by: null,
      last_error: "moderation_removed",
      updated_at: new Date().toISOString(),
    })
    .eq("verse_id", num(verseId))
    .eq("target_type", "post")
    .eq("target_id", String(postId))
    .in("status", ["pending", "processing"]);
  if (recipeKey) q = q.eq("recipe_key", String(recipeKey));
  const { data, error } = await q.select("id");
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_JOB_SKIP_FAILED", error };
  }
  return { ok: true, skipped: (data || []).length };
}

/** Mark every feature row sourced from a post as stale (update/removal hook). */
export async function markTargetFeaturesStaleForPost({ verseId, postId }, db = supabase) {
  const { data, error } = await db
    .from(FEATURES_TABLE)
    .update({ status: "stale", updated_at: new Date().toISOString() })
    .eq("verse_id", num(verseId))
    .eq("source_post_id", num(postId))
    .select("target_id, feature_kind");
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_STALE_FAILED", error };
  }
  return { ok: true, staled: (data || []).length };
}

export async function updateFeatureClusterIds(
  { verseId, recipeKey, targetType, targetId, featureKind, clusterIds },
  db = supabase
) {
  const { error } = await db
    .from(FEATURES_TABLE)
    .update({ cluster_ids: clusterIds, updated_at: new Date().toISOString() })
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("target_type", String(targetType))
    .eq("target_id", String(targetId))
    .eq("feature_kind", String(featureKind));
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_CLUSTER_UPDATE_FAILED", error };
  }
  return { ok: true };
}

// ─── Media clusters ──────────────────────────────────────────────────────────

export async function upsertMediaCluster(row, db = supabase) {
  const { data, error } = await db
    .from(CLUSTERS_TABLE)
    .upsert(row, { onConflict: "verse_id,recipe_key,cluster_id" })
    .select(SAFE_CLUSTER_COLS)
    .single();
  if (error) {
    if (isMissingStoreError(error)) {
      return storeAbsent("upsertMediaCluster", { verseId: row?.verse_id, recipeKey: row?.recipe_key });
    }
    return { ok: false, code: error.code || "CLUSTER_UPSERT_FAILED", error };
  }
  return { ok: true, cluster: data };
}

export async function listMediaClusters(
  { verseId, recipeKey, featureKind = null, status = "active", limit = 100 },
  db = supabase
) {
  let q = db
    .from(CLUSTERS_TABLE)
    .select(SAFE_CLUSTER_COLS)
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey));
  if (featureKind) q = q.eq("feature_kind", String(featureKind));
  if (status) q = q.eq("status", String(status));
  const { data, error } = await q.order("updated_at", { ascending: false }).limit(Math.min(Math.max(1, limit), 500));
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "CLUSTER_LIST_FAILED", error };
  }
  return { ok: true, clusters: data || [] };
}

/** BACKEND-PRIVATE: clusters including centroids, for recompute only. */
export async function listMediaClusterVectors(
  { verseId, recipeKey, featureKind, limit = 200 },
  db = supabase
) {
  const { data, error } = await db
    .from(CLUSTERS_TABLE)
    .select("cluster_id, feature_kind, centroid, embedding_model, embedding_dim, size, sample_target_ids, status")
    .eq("verse_id", num(verseId))
    .eq("recipe_key", String(recipeKey))
    .eq("feature_kind", String(featureKind))
    .eq("status", "active")
    .not("centroid", "is", null)
    .limit(Math.min(Math.max(1, limit), 500));
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "CLUSTER_VECTOR_LIST_FAILED", error };
  }
  return { ok: true, clusters: data || [] };
}

// ─── Feature jobs ────────────────────────────────────────────────────────────

/**
 * Enqueue (or re-arm) one feature job. The unique scope+target+kind key means
 * re-enqueueing an existing job resets it to pending with the fresh payload —
 * exactly what a post update needs.
 */
export async function enqueueFeatureJob(row, db = supabase) {
  const now = new Date().toISOString();
  const { data, error } = await db
    .from(JOBS_TABLE)
    .upsert(
      {
        ...row,
        status: "pending",
        attempts: 0,
        locked_at: null,
        locked_by: null,
        last_error: null,
        available_at: now,
        updated_at: now,
      },
      { onConflict: "verse_id,recipe_key,target_type,target_id,feature_kind" }
    )
    .select(JOB_COLS)
    .single();
  if (error) {
    if (isMissingStoreError(error)) {
      return storeAbsent("enqueueFeatureJob", { verseId: row?.verse_id, recipeKey: row?.recipe_key });
    }
    return { ok: false, code: error.code || "FEATURE_JOB_ENQUEUE_FAILED", error };
  }
  return { ok: true, job: data };
}

/**
 * Claim up to `limit` pending jobs. PostgREST has no FOR UPDATE SKIP LOCKED,
 * so the claim is a per-row conditional update (id + status='pending'): a row
 * another worker already flipped simply returns empty and is skipped. This is
 * adequate for the Phase 4B processing volume (manager process route +
 * scripts); a SQL claim function can replace it if volume ever demands.
 */
export async function claimFeatureJobs(
  { verseId = null, recipeKey = null, limit = 5, lockedBy = "self-verse-feature-adapter" },
  db = supabase
) {
  const nowIso = new Date().toISOString();
  let q = db
    .from(JOBS_TABLE)
    .select(JOB_COLS)
    .eq("status", "pending")
    .lte("available_at", nowIso);
  if (verseId != null) q = q.eq("verse_id", num(verseId));
  if (recipeKey) q = q.eq("recipe_key", String(recipeKey));
  const { data, error } = await q
    .order("priority", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(Math.min(Math.max(1, limit), 25));
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_JOB_CLAIM_FAILED", error };
  }

  const claimed = [];
  for (const job of data || []) {
    const { data: rows, error: updErr } = await db
      .from(JOBS_TABLE)
      .update({
        status: "processing",
        locked_at: nowIso,
        locked_by: String(lockedBy),
        attempts: (Number(job.attempts) || 0) + 1,
        updated_at: nowIso,
      })
      .eq("id", job.id)
      .eq("status", "pending")
      .select(JOB_COLS);
    if (updErr || !rows || rows.length === 0) continue;
    claimed.push(rows[0]);
  }
  return { ok: true, jobs: claimed };
}

/**
 * Return leases that have expired back to the queue.
 *
 * `claimFeatureJobs` only ever queries status='pending', so a worker that dies
 * between claim and complete leaves its row at 'processing' with locked_at set
 * and NOTHING looks at it again — there was no TTL reclaim anywhere in the
 * codebase. This is that reclaim.
 *
 * Attempts are deliberately preserved across a reclaim: a job that repeatedly
 * wedges its worker should eventually dead-letter rather than crash-loop a
 * consumer forever.
 */
export async function reclaimExpiredFeatureJobs({ leaseSeconds = 900, limit = 50 }, db = supabase) {
  const { data, error } = await db.rpc("self_verse_reclaim_expired_jobs", {
    p_lease_seconds: leaseSeconds,
    p_limit: limit,
  });
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT, reclaimed: [] };
    return { ok: false, code: error.code || "FEATURE_JOB_RECLAIM_FAILED", error, reclaimed: [] };
  }
  return { ok: true, reclaimed: data || [] };
}

/**
 * Fail a job with backoff, dead-lettering it at the attempt ceiling.
 *
 * The retry/give-up decision lives in SQL so it is made in exactly one place.
 * `attempts` was incremented on every claim and never read, which is why
 * nothing could ever stop retrying a permanently broken job.
 */
export async function failFeatureJob({ id, error: failureError, maxAttempts = 5, baseBackoffSeconds = 60 }, db = supabase) {
  const { data, error } = await db.rpc("self_verse_fail_job", {
    p_job_id: id,
    p_error: failureError ? String(failureError).slice(0, 2000) : null,
    p_max_attempts: maxAttempts,
    p_base_backoff_seconds: baseBackoffSeconds,
  });
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_JOB_FAIL_FAILED", error };
  }
  const row = Array.isArray(data) ? data[0] : data;
  return { ok: true, status: row?.out_status || null, attempts: row?.out_attempts ?? null };
}

/**
 * Queue health.
 *
 * `oldestPendingAgeSeconds` is the number that would have surfaced this whole
 * problem: the queue's oldest pending job is ~54 days old, which no count-based
 * check would have flagged as unusual.
 */
export async function getFeatureJobHealth({ verseId = null } = {}, db = supabase) {
  const { data, error } = await db.rpc("self_verse_job_health", { p_verse_id: verseId });
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT, byStatus: {} };
    return { ok: false, code: error.code || "FEATURE_JOB_HEALTH_FAILED", error, byStatus: {} };
  }
  const byStatus = {};
  let oldestPendingAgeSeconds = 0;
  for (const row of data || []) {
    byStatus[row.status] = Number(row.job_count || 0);
    if (row.status === "pending" && row.oldest_pending_age_seconds != null) {
      oldestPendingAgeSeconds = Number(row.oldest_pending_age_seconds);
    }
  }
  return {
    ok: true,
    byStatus,
    pending: byStatus.pending || 0,
    processing: byStatus.processing || 0,
    deadLetter: byStatus.dead_letter || 0,
    oldestPendingAgeSeconds,
  };
}

export async function completeFeatureJob({ id, status, lastError = null }, db = supabase) {
  // `dead_letter` is admitted here because the live CHECK constraint now allows
  // it; without this, a caller passing it would be silently downgraded to
  // "failed" and the job would be retried forever.
  const safeStatus = ["done", "failed", "skipped", "pending", "dead_letter"].includes(String(status))
    ? String(status)
    : "failed";
  const { error } = await db
    .from(JOBS_TABLE)
    .update({
      status: safeStatus,
      last_error: lastError ? String(lastError).slice(0, 500) : null,
      locked_at: null,
      locked_by: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_JOB_COMPLETE_FAILED", error };
  }
  return { ok: true };
}

// ─── Scoped KNN RPCs ─────────────────────────────────────────────────────────

/**
 * BACKEND-PRIVATE similarity read. The RPC itself re-applies every scope
 * filter (verse/recipe/kind/model/dim/status) before vector ordering. Rows
 * come back WITHOUT vectors (target ids + similarity only).
 */
export async function rpcSimilarTargets(
  { verseId, recipeKey, featureKind, queryEmbeddingLiteral, embeddingModel, limit = 24, excludeTargetType = null, excludeTargetId = null },
  db = supabase
) {
  const { data, error } = await db.rpc("self_verse_similar_targets", {
    p_verse_id: num(verseId),
    p_recipe_key: String(recipeKey),
    p_feature_kind: String(featureKind),
    p_query_embedding: String(queryEmbeddingLiteral),
    p_embedding_model: String(embeddingModel),
    p_limit: limit,
    p_exclude_target_type: excludeTargetType ? String(excludeTargetType) : null,
    p_exclude_target_id: excludeTargetId != null ? String(excludeTargetId) : null,
  });
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_KNN_FAILED", error };
  }
  return { ok: true, rows: data || [] };
}

export async function rpcRelatedTargets(
  { verseId, recipeKey, targetType, targetId, featureKind, limit = 24 },
  db = supabase
) {
  const { data, error } = await db.rpc("self_verse_related_targets", {
    p_verse_id: num(verseId),
    p_recipe_key: String(recipeKey),
    p_target_type: String(targetType),
    p_target_id: String(targetId),
    p_feature_kind: String(featureKind),
    p_limit: limit,
  });
  if (error) {
    if (isMissingStoreError(error)) return { ok: false, code: FEATURE_STORE_ABSENT };
    return { ok: false, code: error.code || "FEATURE_RELATED_FAILED", error };
  }
  return { ok: true, rows: data || [] };
}

// ─── Target reads (feature extraction inputs) ────────────────────────────────

/**
 * The narrow rora_posts projection feature extraction needs: instance scope
 * (verse_id), the media array (urls/kinds for image/thumbnail inputs), the
 * canonical caption, visibility, author identity, and metadata (for the
 * discoveryLoop projection). Wider than the signal model's read because the
 * extractor needs media/caption — still backend-private.
 */
export async function fetchFeatureTargetPost(postId, db = supabase) {
  const { data, error } = await db
    .from("rora_posts")
    // The caption text lives in `text_content` (there is NO `caption` column —
    // the same convention Reader/Collection Atlas use); alias it so the feature
    // extractor's `row.caption` keeps working.
    .select("id, verse_id, caption:text_content, media, visibility, metadata, verse_subaccount_id, user_id")
    .eq("id", String(postId))
    .maybeSingle();
  if (error) return { ok: false, code: error.code || "FEATURE_TARGET_POST_READ_FAILED", error };
  return { ok: true, post: data || null };
}
