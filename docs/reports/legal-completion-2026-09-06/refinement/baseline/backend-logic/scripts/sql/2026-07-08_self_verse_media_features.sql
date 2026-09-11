-- =====================================================================
-- 2026-07-08 — Discovery Loop Phase 4B: Generic Self-Verse Media Feature /
--              Vector Foundation
-- =====================================================================
--
-- Background
-- ----------
-- Phase 4A (sibling artifact 2026-07-08_self_verse_signals.sql) installed the
-- durable INSTANCE-NATIVE behavioral signal layer ("what did this viewer do
-- inside this verse?"). Phase 4B installs the durable media/vector feature
-- layer ("what are the media/text features of this target inside this
-- verse?"). The immediate consumer is media_social.discovery_loop, but the
-- tables are deliberately generic so future adaptive self-verse recipes reuse
-- them without new storage.
--
-- The critical keying rules (docs/parking3.md, Phase 4B brief):
--
--     feature key : verse_id + recipe_key + target_type + target_id + feature_kind
--     cluster key : verse_id + recipe_key + cluster_id
--
-- These tables NEVER key anything by verse_type. Two self-verses sharing a
-- template can never contaminate each other's vectors, similarity results, or
-- clusters. The legacy Aesthetic Verse vector tables
-- (verse_embedding_jobs / verse_feed_post_features / verse_feed_user_profiles
-- / verse_aesthetics_seed / verse_seed_asset_features /
-- verse_seed_embedding_jobs / verse_builder_feature_sources) and the legacy
-- KNN RPCs (aesthetic_knn_post_ids / aesthetic_related_post_ids /
-- upsert_feed_user_taste_emb) are UNTOUCHED by this migration — the new
-- system sits beside them. The Python worker's legacy /process path is also
-- untouched: features here are written by the backend adapter
-- (verseArch/selfVerseMediaFeatures/) which calls the worker's stateless
-- /embed/image and /embed/text endpoints directly.
--
-- Embedding contract (source audit, embed-worker/rora_embed_worker.py):
--   model  ......... OpenCLIP ViT-B-32 / laion2b_s34b_b79k ("ViT-B-32/laion2b_s34b_b79k")
--   dimension ...... 512 (all live RPCs/indexes cast vector(512))
--   normalization .. L2-normalized by the worker, so cosine sim = dot product
-- Rows store embedding_model + embedding_dim + embedding_version anyway so a
-- future model migration can coexist; the KNN functions below filter by model
-- so mixed-model similarity is structurally impossible.
--
-- Video honesty: there is no video-frame embedding. feature_kind is
--   clip_image ........ embedding of actual image media
--   clip_text ......... embedding of caption/title/tags/prompt text
--   clip_fused ........ reserved (server-side blend; NOT written in Phase 4B)
--   thumbnail_image ... embedding of a video's thumbnail/preview IMAGE only
-- A video without a thumbnail gets clip_text at most — never a fake visual
-- feature.
--
-- Privacy: these tables are BACKEND-PRIVATE (raw vectors never reach the
-- frontend). Row Level Security is enabled with NO policies at the bottom of
-- this file (also retroactively for the Phase 4A signal tables): the backend
-- uses the service role (bypasses RLS); anon/authenticated PostgREST access
-- fails closed.
--
-- Repo-native types (same as Phase 4A):
--   verses.verse_id ............... bigint
--   rora_posts.id ................. bigint  (targets carried as text for
--                                            generality: posts, resources)
--   verse_resources.id ............ uuid
--   verse_recipe_instances.id ..... uuid
--
-- Migration infrastructure note
-- -----------------------------
-- Same workflow as the sibling artifacts: documented idempotent SQL under
-- backend-logic/scripts/sql/, applied via the Supabase SQL editor, `psql
-- "$DATABASE_URL"`, or the repo apply script
-- backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs (node + pg,
-- reads backend-logic/.env). The media-feature model degrades gracefully when
-- these tables are absent (PGRST205 / 42P01 → honest "feature store absent"
-- responses, never a 500).
--
-- Apply order
-- -----------
-- 1. Apply 2026-07-08_self_verse_signals.sql (Phase 4A) first.
-- 2. Apply this file.
-- 3. Reload the PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- Rollback
-- --------
-- Brand-new, additive objects. To fully reverse:
--   DROP FUNCTION IF EXISTS self_verse_similar_targets(bigint, text, text, text, text, integer, text, text);
--   DROP FUNCTION IF EXISTS self_verse_related_targets(bigint, text, text, text, text, integer);
--   DROP TABLE IF EXISTS self_verse_target_feature_jobs;
--   DROP TABLE IF EXISTS self_verse_media_clusters;
--   DROP TABLE IF EXISTS self_verse_target_features;
-- (RLS enablement on the Phase 4A tables can be reversed with
--   ALTER TABLE ... DISABLE ROW LEVEL SECURITY; if ever required.)
-- =====================================================================

-- ─── self_verse_target_features ──────────────────────────────────────
-- Durable media/text/vector feature rows for a target inside a specific
-- self-verse recipe instance. One row per (scope, target, feature kind).
-- `embedding` is written ONLY by the backend adapter after dimension/model
-- validation; `source_hash` makes regeneration idempotent (same inputs → same
-- hash → skip); `cluster_ids` is maintained by the generic cluster assigner
-- (verse/recipe-scoped — never verse_aesthetics_seed).
CREATE TABLE IF NOT EXISTS self_verse_target_features (
  verse_id             bigint      NOT NULL,
  recipe_key           text        NOT NULL,
  recipe_instance_id   uuid        NULL,

  target_type          text        NOT NULL,
  target_id            text        NOT NULL,

  source_post_id       bigint      NULL,
  source_resource_id   uuid        NULL,

  media_type           text        NULL,
  feature_kind         text        NOT NULL,

  embedding            vector(512) NULL,
  embedding_model      text        NOT NULL,
  embedding_dim        integer     NOT NULL DEFAULT 512,
  embedding_version    text        NULL,
  source_hash          text        NULL,

  text_features        jsonb       NOT NULL DEFAULT '{}'::jsonb,
  visual_features      jsonb       NOT NULL DEFAULT '{}'::jsonb,
  tags                 jsonb       NOT NULL DEFAULT '[]'::jsonb,
  metadata             jsonb       NOT NULL DEFAULT '{}'::jsonb,

  cluster_ids          jsonb       NOT NULL DEFAULT '[]'::jsonb,

  status               text        NOT NULL DEFAULT 'ready',
  error                text        NULL,

  embedding_updated_at timestamptz NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT self_verse_target_features_recipe_key_chk
    CHECK (length(trim(recipe_key)) > 0),
  CONSTRAINT self_verse_target_features_target_type_chk
    CHECK (target_type IN ('post','resource')),
  CONSTRAINT self_verse_target_features_target_id_chk
    CHECK (length(trim(target_id)) > 0),
  CONSTRAINT self_verse_target_features_feature_kind_chk
    CHECK (feature_kind IN ('clip_image','clip_text','clip_fused','thumbnail_image')),
  CONSTRAINT self_verse_target_features_status_chk
    CHECK (status IN ('pending','ready','failed','skipped','stale')),
  -- A stored vector must declare the dimension the column enforces; rows
  -- without a vector (failed/skipped/pending text-only bookkeeping) may keep
  -- the model default declaration.
  CONSTRAINT self_verse_target_features_dim_chk
    CHECK (embedding IS NULL OR embedding_dim = 512),

  PRIMARY KEY (verse_id, recipe_key, target_type, target_id, feature_kind)
);

-- Scope reads (feature listing / cluster recompute inside one verse+recipe).
CREATE INDEX IF NOT EXISTS self_verse_target_features_scope_idx
  ON self_verse_target_features (verse_id, recipe_key, feature_kind, status, updated_at DESC);

-- Source-row invalidation lookups (post updated/removed → mark stale).
CREATE INDEX IF NOT EXISTS self_verse_target_features_post_idx
  ON self_verse_target_features (source_post_id)
  WHERE source_post_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS self_verse_target_features_resource_idx
  ON self_verse_target_features (source_resource_id)
  WHERE source_resource_id IS NOT NULL;

-- Vector index. HNSW follows live repo precedent
-- (verse_feed_post_features_img_emb_hnsw; pgvector 0.8.0 supports it).
-- Partial: only ready rows with vectors participate in similarity.
CREATE INDEX IF NOT EXISTS self_verse_target_features_embedding_hnsw
  ON self_verse_target_features
  USING hnsw (embedding vector_cosine_ops)
  WHERE embedding IS NOT NULL AND status = 'ready';

-- ─── self_verse_media_clusters ───────────────────────────────────────
-- Verse/recipe-scoped clusters of media features. These are LOCAL media
-- groups — never aesthetic seeds, never canonical taxonomy, never promoted
-- into verse_aesthetics_seed. Labels stay null/conservative in Phase 4B.
CREATE TABLE IF NOT EXISTS self_verse_media_clusters (
  verse_id           bigint      NOT NULL,
  recipe_key         text        NOT NULL,
  cluster_id         text        NOT NULL,

  label              text        NULL,
  feature_kind       text        NOT NULL DEFAULT 'clip_image',

  centroid           vector(512) NULL,
  embedding_model    text        NOT NULL,
  embedding_dim      integer     NOT NULL DEFAULT 512,

  size               integer     NOT NULL DEFAULT 0,
  tags               jsonb       NOT NULL DEFAULT '[]'::jsonb,
  sample_target_ids  jsonb       NOT NULL DEFAULT '[]'::jsonb,
  metadata           jsonb       NOT NULL DEFAULT '{}'::jsonb,

  status             text        NOT NULL DEFAULT 'active',

  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT self_verse_media_clusters_recipe_key_chk
    CHECK (length(trim(recipe_key)) > 0),
  CONSTRAINT self_verse_media_clusters_cluster_id_chk
    CHECK (length(trim(cluster_id)) > 0),
  CONSTRAINT self_verse_media_clusters_feature_kind_chk
    CHECK (feature_kind IN ('clip_image','clip_text','clip_fused','thumbnail_image')),
  CONSTRAINT self_verse_media_clusters_status_chk
    CHECK (status IN ('active','stale','archived')),
  CONSTRAINT self_verse_media_clusters_dim_chk
    CHECK (centroid IS NULL OR embedding_dim = 512),

  PRIMARY KEY (verse_id, recipe_key, cluster_id)
);

CREATE INDEX IF NOT EXISTS self_verse_media_clusters_scope_idx
  ON self_verse_media_clusters (verse_id, recipe_key, feature_kind, status, updated_at DESC);

CREATE INDEX IF NOT EXISTS self_verse_media_clusters_centroid_hnsw
  ON self_verse_media_clusters
  USING hnsw (centroid vector_cosine_ops)
  WHERE centroid IS NOT NULL AND status = 'active';

-- ─── self_verse_target_feature_jobs ──────────────────────────────────
-- Durable async queue for self-verse feature extraction (Strategy A: post
-- create/update ENQUEUES here — user writes never block on the embedding
-- worker). Jobs are processed by the backend adapter (manager process route /
-- scripts), NOT by the Python worker's legacy /process loop — this queue is
-- deliberately separate from verse_embedding_jobs, whose (post_id,
-- verse_type) conflict key and aesthetic output sink cannot express generic
-- targets. `payload` carries only safe extraction inputs (media urls, text,
-- tags) — never vectors or profiles.
CREATE TABLE IF NOT EXISTS self_verse_target_feature_jobs (
  id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  verse_id            bigint      NOT NULL,
  recipe_key          text        NOT NULL,
  recipe_instance_id  uuid        NULL,

  target_type         text        NOT NULL,
  target_id           text        NOT NULL,
  feature_kind        text        NOT NULL,

  payload             jsonb       NOT NULL DEFAULT '{}'::jsonb,

  status              text        NOT NULL DEFAULT 'pending',
  priority            integer     NOT NULL DEFAULT 100,
  attempts            integer     NOT NULL DEFAULT 0,

  locked_at           timestamptz NULL,
  locked_by           text        NULL,
  available_at        timestamptz NOT NULL DEFAULT now(),
  last_error          text        NULL,

  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT self_verse_target_feature_jobs_recipe_key_chk
    CHECK (length(trim(recipe_key)) > 0),
  CONSTRAINT self_verse_target_feature_jobs_target_type_chk
    CHECK (target_type IN ('post','resource')),
  CONSTRAINT self_verse_target_feature_jobs_target_id_chk
    CHECK (length(trim(target_id)) > 0),
  CONSTRAINT self_verse_target_feature_jobs_feature_kind_chk
    CHECK (feature_kind IN ('clip_image','clip_text','clip_fused','thumbnail_image')),
  CONSTRAINT self_verse_target_feature_jobs_status_chk
    CHECK (status IN ('pending','processing','done','failed','skipped')),

  CONSTRAINT self_verse_target_feature_jobs_target_uniq
    UNIQUE (verse_id, recipe_key, target_type, target_id, feature_kind)
);

-- Claim scans (pending work inside one verse+recipe, then globally by
-- availability).
CREATE INDEX IF NOT EXISTS self_verse_target_feature_jobs_claim_idx
  ON self_verse_target_feature_jobs (status, available_at, priority)
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS self_verse_target_feature_jobs_scope_idx
  ON self_verse_target_feature_jobs (verse_id, recipe_key, status, updated_at DESC);

-- ─── self_verse_similar_targets ──────────────────────────────────────
-- Generic scoped KNN: nearest ready feature rows to a query embedding INSIDE
-- one verse + recipe + feature kind + model. Every scope filter is applied
-- BEFORE vector ordering, so cross-verse / cross-recipe / cross-kind /
-- cross-model similarity is structurally impossible. Vectors are worker-side
-- L2-normalized; similarity = 1 - cosine distance.
--
-- This deliberately does NOT replace or alter the legacy
-- aesthetic_knn_post_ids / aesthetic_related_post_ids RPCs.
CREATE OR REPLACE FUNCTION self_verse_similar_targets(
  p_verse_id            bigint,
  p_recipe_key          text,
  p_feature_kind        text,
  p_query_embedding     text,
  p_embedding_model     text,
  p_limit               integer DEFAULT 24,
  p_exclude_target_type text    DEFAULT NULL,
  p_exclude_target_id   text    DEFAULT NULL
)
RETURNS TABLE (
  target_type    text,
  target_id      text,
  source_post_id bigint,
  media_type     text,
  similarity     double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    f.target_type,
    f.target_id,
    f.source_post_id,
    f.media_type,
    (1 - (f.embedding <=> p_query_embedding::vector(512)))::double precision AS similarity
  FROM self_verse_target_features f
  WHERE f.verse_id = p_verse_id
    AND f.recipe_key = p_recipe_key
    AND f.feature_kind = p_feature_kind
    AND f.embedding_model = p_embedding_model
    AND f.embedding_dim = 512
    AND f.status = 'ready'
    AND f.embedding IS NOT NULL
    AND NOT (
      p_exclude_target_type IS NOT NULL
      AND p_exclude_target_id IS NOT NULL
      AND f.target_type = p_exclude_target_type
      AND f.target_id = p_exclude_target_id
    )
  ORDER BY f.embedding <=> p_query_embedding::vector(512)
  LIMIT greatest(1, least(coalesce(p_limit, 24), 100));
$$;

-- ─── self_verse_related_targets ──────────────────────────────────────
-- Related-target lookup seeded by an EXISTING target's own feature row inside
-- the same scope. The base row must itself be ready + in-scope; the target
-- never returns itself. Same structural scope guarantees as above.
CREATE OR REPLACE FUNCTION self_verse_related_targets(
  p_verse_id     bigint,
  p_recipe_key   text,
  p_target_type  text,
  p_target_id    text,
  p_feature_kind text,
  p_limit        integer DEFAULT 24
)
RETURNS TABLE (
  target_type    text,
  target_id      text,
  source_post_id bigint,
  media_type     text,
  similarity     double precision
)
LANGUAGE sql
STABLE
AS $$
  WITH base AS (
    SELECT b.embedding, b.embedding_model
    FROM self_verse_target_features b
    WHERE b.verse_id = p_verse_id
      AND b.recipe_key = p_recipe_key
      AND b.target_type = p_target_type
      AND b.target_id = p_target_id
      AND b.feature_kind = p_feature_kind
      AND b.status = 'ready'
      AND b.embedding IS NOT NULL
    LIMIT 1
  )
  SELECT
    f.target_type,
    f.target_id,
    f.source_post_id,
    f.media_type,
    (1 - (f.embedding <=> base.embedding))::double precision AS similarity
  FROM self_verse_target_features f, base
  WHERE f.verse_id = p_verse_id
    AND f.recipe_key = p_recipe_key
    AND f.feature_kind = p_feature_kind
    AND f.embedding_model = base.embedding_model
    AND f.embedding_dim = 512
    AND f.status = 'ready'
    AND f.embedding IS NOT NULL
    AND NOT (f.target_type = p_target_type AND f.target_id = p_target_id)
  ORDER BY f.embedding <=> base.embedding
  LIMIT greatest(1, least(coalesce(p_limit, 24), 100));
$$;

-- ─── Row Level Security (backend-private tables) ─────────────────────
-- All six self_verse adaptive-foundation tables are backend-only: the service
-- role bypasses RLS, and with RLS enabled + NO policies, anon/authenticated
-- PostgREST access fails closed. This also covers the Phase 4A signal tables
-- (viewer behavioral profiles), applied here retroactively and idempotently.
ALTER TABLE IF EXISTS self_verse_target_features       ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS self_verse_media_clusters        ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS self_verse_target_feature_jobs   ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS self_verse_signal_events         ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS self_verse_interest_profiles     ENABLE ROW LEVEL SECURITY;
ALTER TABLE IF EXISTS self_verse_target_signal_stats   ENABLE ROW LEVEL SECURITY;

-- Reload PostgREST's schema cache so the new tables/functions are visible.
NOTIFY pgrst, 'reload schema';
