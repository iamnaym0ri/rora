-- =====================================================================
-- 2026-07-08 — Discovery Loop Phase 4A: Generic Self-Verse Signal Foundation
-- =====================================================================
--
-- Background
-- ----------
-- Phase 4A installs Rora's first durable, reusable, INSTANCE-NATIVE behavioral
-- signal layer for self-verse recipes ("what did the viewer do inside this
-- verse?"). The immediate consumer is media_social.discovery_loop, but the
-- tables are deliberately generic so future adaptive self-verse recipes reuse
-- them without new storage.
--
-- The critical keying rule (docs/parking3.md, Phase 4A brief):
--
--     verse_id + recipe_key + viewer identity + target identity
--
-- These tables NEVER key learning by verse_type. Two self-verses sharing a
-- template can never contaminate each other, and one viewer's profile can
-- never affect another viewer. The legacy Aesthetic Verse tables
-- (verse_feed_events / verse_feed_user_profiles / verse_feed_post_features /
-- verse_feed_impressions / verse_embedding_jobs / verse_aesthetics_seed /
-- verse_seed_asset_features) are UNTOUCHED by this migration and by the
-- services that write these tables — the new system sits beside them.
--
-- Identity note (source audit): the durable instance-native actor identity is
-- verse_sub_accounts.id resolved through the ACTIVE verse_memberships row
-- (verseModel.fetchSubAccountUser Mode 2). Both viewer_user_id and
-- viewer_subaccount_id are recorded; the profile primary key uses
-- viewer_subaccount_id (membership-linked, instance-native). Signals are only
-- recorded for authenticated ACTIVE members, so both ids are NOT NULL.
--
-- Privacy note: viewer profiles and raw signal events are BACKEND-PRIVATE.
-- No route exposes another viewer's events/profile; owners get no per-viewer
-- analytics from these tables in Phase 4A.
--
-- Repo-native types:
--   verses.verse_id ............... bigint  (instance coordinate)
--   verse_sub_accounts.id ......... bigint  (instance-native actor identity)
--   verse_memberships.user_id ..... bigint
--   rora_posts.id ................. bigint  (targets carried as text for
--                                            generality: posts, resources
--                                            (uuid), tags, prompts, lanes)
--   verse_recipe_instances.id ..... uuid
--
-- Migration infrastructure note
-- -----------------------------
-- This checkout has NO `backend-logic/migrations/` folder and the backend DB
-- layer disables raw SQL. The established repo workflow is a documented SQL
-- artifact under `backend-logic/scripts/sql/` applied via the Supabase SQL
-- editor (or `psql "$DATABASE_URL"`) — see the sibling
-- `2026-06-23_verse_resource_import_runs.sql`. This file follows that workflow
-- and is fully idempotent.
--
-- The signal model degrades gracefully when these tables are absent
-- (PGRST205 / 42P01 → honest "signal store absent" responses, never a 500), so
-- shipping the code before this SQL is applied cannot break any surface.
-- Signal recording turns on the moment the tables exist.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`).
-- 2. No backfill required (greenfield — three new tables only).
-- 3. Reload the PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- If applying to a live/prod DB, require explicit operator authorization.
--
-- Rollback
-- --------
-- Brand-new, additive tables. To fully reverse:
--   DROP TABLE IF EXISTS self_verse_signal_events;
--   DROP TABLE IF EXISTS self_verse_interest_profiles;
--   DROP TABLE IF EXISTS self_verse_target_signal_stats;
-- =====================================================================

-- ─── self_verse_signal_events ────────────────────────────────────────
-- Durable behavioral event log for self-verse recipes. One row per accepted
-- signal. `weight` is SERVER-OWNED (computed by selfVerseSignalService from
-- the event type + clamped dwell); the client can never submit a final score.
-- `metadata` is the sanitized, allowlisted safe context (lane/tag/promptKey/
-- mediaType/source) — never raw client json.
CREATE TABLE IF NOT EXISTS self_verse_signal_events (
  id                    uuid        PRIMARY KEY DEFAULT gen_random_uuid(),

  verse_id              bigint      NOT NULL,
  recipe_key            text        NOT NULL,
  recipe_instance_id    uuid        NULL,

  surface               text        NOT NULL DEFAULT 'feed',

  target_type           text        NOT NULL,
  target_id             text        NOT NULL,

  viewer_user_id        bigint      NOT NULL,
  viewer_subaccount_id  bigint      NOT NULL,
  actor_role            text        NULL,

  event_type            text        NOT NULL,
  event_value           numeric     NULL,
  weight                numeric     NULL,
  dwell_ms              integer     NULL,
  duration_ms           integer     NULL,
  session_id            text        NULL,

  metadata              jsonb       NOT NULL DEFAULT '{}'::jsonb,

  created_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT self_verse_signal_events_recipe_key_chk
    CHECK (length(trim(recipe_key)) > 0),
  CONSTRAINT self_verse_signal_events_target_type_chk
    CHECK (target_type IN ('post','resource','tag','prompt','lane','loop')),
  CONSTRAINT self_verse_signal_events_target_id_chk
    CHECK (length(trim(target_id)) > 0),
  CONSTRAINT self_verse_signal_events_event_type_chk
    CHECK (event_type IN (
      'impression','view','open_detail','dwell','lane_open','tag_filter',
      'prompt_open','like','comment','save','share','resource_open',
      'hide','not_interested','unhide','skip','report'
    )),
  -- Same dwell ceiling as the legacy feedEventSchema (300000 ms = 5 min).
  CONSTRAINT self_verse_signal_events_dwell_chk
    CHECK (dwell_ms IS NULL OR (dwell_ms >= 0 AND dwell_ms <= 300000)),
  CONSTRAINT self_verse_signal_events_duration_chk
    CHECK (duration_ms IS NULL OR (duration_ms >= 0 AND duration_ms <= 300000))
);

-- Per-viewer scope reads (profile rebuild / viewer history within one verse
-- instance + recipe). Never queried across verses.
CREATE INDEX IF NOT EXISTS self_verse_signal_events_scope_viewer_idx
  ON self_verse_signal_events (verse_id, recipe_key, viewer_subaccount_id, created_at DESC);

CREATE INDEX IF NOT EXISTS self_verse_signal_events_scope_user_idx
  ON self_verse_signal_events (verse_id, recipe_key, viewer_user_id, created_at DESC);

-- Per-target scope reads (target stat recompute inside one verse + recipe).
CREATE INDEX IF NOT EXISTS self_verse_signal_events_target_idx
  ON self_verse_signal_events (verse_id, recipe_key, target_type, target_id, created_at DESC);

-- Per-event-type scope reads (weight tuning / safety review inside scope).
CREATE INDEX IF NOT EXISTS self_verse_signal_events_event_idx
  ON self_verse_signal_events (verse_id, recipe_key, event_type, created_at DESC);

-- ─── self_verse_interest_profiles ────────────────────────────────────
-- Per-viewer interest profile INSIDE one verse instance + recipe. BACKEND
-- PRIVATE: no route returns this row to any client; the only viewer-facing
-- derivative is the viewer's OWN suppression list (hide / not-interested
-- target keys) so their client can keep hidden posts hidden.
--
-- Affinity columns are jsonb maps of key → cumulative server-owned weight,
-- capped in service code (top-N by weight) so rows stay bounded:
--   interest_tags      { "<tag>": weight }        (tags + interestTags)
--   media_type_weights { "<mediaType>": weight }
--   creator_affinities { "<subaccountId>": weight }
--   prompt_affinities  { "<promptKey>": weight }
--   negative_signals   { "<type>:<id>": negWeight }
--   suppression_summary{ targets: { "<type>:<id>": { kind, at } }, count }
CREATE TABLE IF NOT EXISTS self_verse_interest_profiles (
  verse_id              bigint      NOT NULL,
  recipe_key            text        NOT NULL,
  viewer_user_id        bigint      NOT NULL,
  viewer_subaccount_id  bigint      NOT NULL,

  profile               jsonb       NOT NULL DEFAULT '{}'::jsonb,
  interest_tags         jsonb       NOT NULL DEFAULT '{}'::jsonb,
  media_type_weights    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  creator_affinities    jsonb       NOT NULL DEFAULT '{}'::jsonb,
  prompt_affinities     jsonb       NOT NULL DEFAULT '{}'::jsonb,
  negative_signals      jsonb       NOT NULL DEFAULT '{}'::jsonb,
  suppression_summary   jsonb       NOT NULL DEFAULT '{}'::jsonb,

  last_event_at         timestamptz NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT self_verse_interest_profiles_recipe_key_chk
    CHECK (length(trim(recipe_key)) > 0),

  PRIMARY KEY (verse_id, recipe_key, viewer_subaccount_id)
);

-- User-keyed lookup (e.g. account deletion / privacy erasure sweeps).
CREATE INDEX IF NOT EXISTS self_verse_interest_profiles_user_idx
  ON self_verse_interest_profiles (viewer_user_id);

-- ─── self_verse_target_signal_stats ──────────────────────────────────
-- Aggregate target-level stats INSIDE one verse instance + recipe. Feeds the
-- future (Phase 4B+) ranking blend. Aggregates are community-level counters —
-- they are NOT suppression: one viewer's hide never hides a target for
-- another viewer (suppression lives per-viewer in interest_profiles).
--   aggregate_signals { "<event_type>": count }
--   safety_state      null | 'reported'  (moderation-clear is a Phase 5 hook)
CREATE TABLE IF NOT EXISTS self_verse_target_signal_stats (
  verse_id           bigint      NOT NULL,
  recipe_key         text        NOT NULL,

  target_type        text        NOT NULL,
  target_id          text        NOT NULL,

  aggregate_signals  jsonb       NOT NULL DEFAULT '{}'::jsonb,
  positive_score     numeric     NOT NULL DEFAULT 0,
  negative_score     numeric     NOT NULL DEFAULT 0,
  trend_score        numeric     NOT NULL DEFAULT 0,
  freshness_score    numeric     NULL,
  safety_state       text        NULL,

  last_event_at      timestamptz NULL,
  recomputed_at      timestamptz NULL,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT self_verse_target_signal_stats_recipe_key_chk
    CHECK (length(trim(recipe_key)) > 0),
  CONSTRAINT self_verse_target_signal_stats_target_type_chk
    CHECK (target_type IN ('post','resource','tag','prompt','lane','loop')),
  CONSTRAINT self_verse_target_signal_stats_target_id_chk
    CHECK (length(trim(target_id)) > 0),

  PRIMARY KEY (verse_id, recipe_key, target_type, target_id)
);

-- Scope read for future rank blending (per verse + recipe, most recent first).
CREATE INDEX IF NOT EXISTS self_verse_target_signal_stats_scope_idx
  ON self_verse_target_signal_stats (verse_id, recipe_key, updated_at DESC);

-- Reload PostgREST's schema cache so the new tables are queryable via the API.
NOTIFY pgrst, 'reload schema';
