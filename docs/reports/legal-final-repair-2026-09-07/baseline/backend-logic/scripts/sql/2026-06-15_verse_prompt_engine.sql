-- =====================================================================
-- 2026-06-15 — Prompt Engine (Hybrid Club Phase 2)
-- =====================================================================
--
-- Background
-- ----------
-- The Hybrid Club recipes (Hearth / Open Hours) are powered by one shared
-- global primitive — the Prompt Engine (Prompt + Response). See:
--   docs/blueprint.md §5.2.1 (data model + runtime)
--   docs/parkingLot.md §5.1 (Phase 2 schema scope)
--
-- A Prompt is a small social question with a defined response shape; a
-- Response is a member's lightweight answer (one tap / short text). Hearth
-- uses ONE always-on live prompt (cadence_id NULL); Open Hours will later
-- spawn prompts on a Cadence (cadence_id set) — the Cadence/scheduler layer
-- is NOT created here (Phase 5). `cadence_id` is a nullable uuid; its FK to
-- verse_cadences is DEFERRED until that table exists.
--
-- Repo-native types (confirmed live against the production schema):
--   verses.verse_id .................. bigint  (the instance coordinate)
--   verse_sub_accounts.id ............ bigint  (subaccount / member seat id)
--   verse_recipe_instances.id ........ uuid    (recipe instance id)
-- So: verse_id / subaccount_id / created_by are BIGINT; recipe_instance_id
-- and all prompt/response/reaction ids are UUID.
--
-- Migration infrastructure note
-- -----------------------------
-- This checkout has NO `backend-logic/migrations/` folder and the backend
-- DB layer disables raw SQL (`shared/db.js#query` throws). The established
-- repo workflow for schema changes is a documented SQL artifact under
-- `backend-logic/scripts/sql/` applied via the Supabase SQL editor (or
-- `psql`) — see the sibling `2026-05-27_predefined_subaccount_uniqueness.sql`.
-- This file follows that workflow. It is fully idempotent.
--
-- The Prompt Engine service/model degrade gracefully when these tables are
-- absent (PGRST205 / 42P01 → empty reads, no-op writes, never a 500), so
-- shipping the code before this SQL is applied cannot break verse creation
-- or any existing surface. Live prompt behavior turns on the moment the
-- tables exist.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`).
-- 2. No backfill required (greenfield — new tables only).
--
-- Rollback
-- --------
-- These are brand-new, additive tables with no other code depending on them.
-- To fully reverse:
--   DROP TABLE IF EXISTS verse_prompt_response_reactions;
--   DROP TABLE IF EXISTS verse_prompt_responses;
--   DROP TABLE IF EXISTS verse_prompts;
-- =====================================================================

-- ─── verse_prompts ───────────────────────────────────────────────────
-- One row per prompt. Hearth seeds exactly one (status='live', cadence_id
-- NULL, opens_at/closes_at NULL) at instance-creation time.
CREATE TABLE IF NOT EXISTS verse_prompts (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id           bigint      NOT NULL,
  recipe_instance_id uuid        NULL,
  text               text        NOT NULL,
  response_shape     text        NOT NULL DEFAULT 'short_text',
  response_options   jsonb       NOT NULL DEFAULT '[]'::jsonb,
  status             text        NOT NULL DEFAULT 'live',
  opens_at           timestamptz NULL,
  closes_at          timestamptz NULL,
  -- cadence_id: present now (Open Hours uses it later); FK to verse_cadences
  -- DEFERRED until Phase 5 creates that table. Nullable uuid, no constraint.
  cadence_id         uuid        NULL,
  created_by         bigint      NULL,   -- verse_sub_accounts.id of the host
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_prompts_response_shape_chk
    CHECK (response_shape IN ('one_tap','word','short_text','choice','media')),
  CONSTRAINT verse_prompts_status_chk
    CHECK (status IN ('draft','live','closed','archived'))
);

-- Optional FK to the (existing) recipe-instance table. Kept ON DELETE SET
-- NULL so deleting a recipe instance never orphans/destroys prompt history.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_prompts_recipe_instance_fk')
  THEN
    ALTER TABLE verse_prompts
      ADD CONSTRAINT verse_prompts_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS verse_prompts_verse_status_idx
  ON verse_prompts (verse_id, status);
CREATE INDEX IF NOT EXISTS verse_prompts_recipe_status_idx
  ON verse_prompts (recipe_instance_id, status);
CREATE INDEX IF NOT EXISTS verse_prompts_cadence_idx
  ON verse_prompts (cadence_id) WHERE cadence_id IS NOT NULL;

-- ─── verse_prompt_responses ──────────────────────────────────────────
-- One response per member per prompt (editable). verse_id is denormalized
-- for instance-native queries (never reach a response across verses).
CREATE TABLE IF NOT EXISTS verse_prompt_responses (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  prompt_id     uuid        NOT NULL REFERENCES verse_prompts (id) ON DELETE CASCADE,
  verse_id      bigint      NOT NULL,
  subaccount_id bigint      NOT NULL,
  value         jsonb       NOT NULL,
  status        text        NOT NULL DEFAULT 'visible',
  created_at    timestamptz NOT NULL DEFAULT now(),
  edited_at     timestamptz NULL,
  updated_at    timestamptz NOT NULL DEFAULT now(),
  -- one response per member per prompt; the respond op upserts on this key.
  CONSTRAINT verse_prompt_responses_status_chk
    CHECK (status IN ('visible','hidden','deleted')),
  CONSTRAINT verse_prompt_responses_unique UNIQUE (prompt_id, subaccount_id)
);

CREATE INDEX IF NOT EXISTS verse_prompt_responses_prompt_created_idx
  ON verse_prompt_responses (prompt_id, created_at);
CREATE INDEX IF NOT EXISTS verse_prompt_responses_verse_idx
  ON verse_prompt_responses (verse_id);
CREATE INDEX IF NOT EXISTS verse_prompt_responses_verse_status_idx
  ON verse_prompt_responses (verse_id, status);
CREATE INDEX IF NOT EXISTS verse_prompt_responses_subaccount_idx
  ON verse_prompt_responses (subaccount_id);

-- ─── verse_prompt_response_reactions ─────────────────────────────────
-- Narrow, instance-native reaction adapter. The existing reaction storage
-- (`rora_post_likes`) is post_id-keyed and cannot host a prompt_response
-- target without a rewrite (blueprint §5.6 sanctions a narrow adapter when
-- the existing service can't be reused safely). Scoped by verse/prompt/
-- response/subaccount — never by templateKey.
CREATE TABLE IF NOT EXISTS verse_prompt_response_reactions (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  response_id   uuid        NOT NULL REFERENCES verse_prompt_responses (id) ON DELETE CASCADE,
  prompt_id     uuid        NOT NULL,
  verse_id      bigint      NOT NULL,
  subaccount_id bigint      NOT NULL,
  reaction      text        NOT NULL DEFAULT 'like',
  created_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_prompt_response_reactions_unique
    UNIQUE (response_id, subaccount_id, reaction)
);

CREATE INDEX IF NOT EXISTS verse_prompt_response_reactions_response_idx
  ON verse_prompt_response_reactions (response_id);
CREATE INDEX IF NOT EXISTS verse_prompt_response_reactions_verse_idx
  ON verse_prompt_response_reactions (verse_id);
