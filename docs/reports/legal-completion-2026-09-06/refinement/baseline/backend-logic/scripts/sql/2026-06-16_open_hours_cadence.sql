-- =====================================================================
-- 2026-06-16 — Open Hours Cadence / Scheduler (Hybrid Club Phase 5)
-- =====================================================================
--
-- Phase numbering note
-- --------------------
-- This is Phase 5 in the Hybrid Club construction track. It corresponds to
-- blueprint §10 Phase 4 — Cadence / Scheduler. (Older code/comments may use
-- the `8E` label for this same work — do not use Phase 8E naming.)
--
-- Background
-- ----------
-- Open Hours is the second Hybrid Club recipe. Its core truth (blueprint
-- §5.2.4):
--
--     A Ritual is a Prompt with a Cadence.
--
-- The Prompt Engine (Phase 2) already spawns/closes/answers prompts. This
-- phase adds the Cadence primitive that turns a Prompt into a recurring
-- Ritual: a scheduler reads due cadences, writes a NEW verse_prompts row
-- (cadence_id set, status='live', opens_at/closes_at populated), closes the
-- prior live ritual, and exposes a "This Week" read model + a live countdown.
--
-- This phase adds:
--   * verse_cadences      — one recurring ritual definition per Open Hours room
--   * verse_cadence_runs  — scheduler run log; the idempotency backstop
--                           (UNIQUE(cadence_id, scheduled_for))
--   * the DEFERRED FK from verse_prompts.cadence_id → verse_cadences.id
--     (Phase 2 created cadence_id as a bare nullable uuid; this completes it)
--
-- This phase adds NO archive, streak, broadcast-sampling, or Verse Resources
-- tables. Closed prompts (verse_prompts WHERE cadence_id IS NOT NULL AND
-- status IN ('closed','archived')) are raw material enough for Phase 6.
--
-- Repo-native types (confirmed live against the production schema):
--   verses.verse_id .................. bigint   (the instance coordinate)
--   verse_sub_accounts.id ............ bigint   (subaccount / member seat id)
--   verse_recipe_instances.id ........ uuid     (recipe instance id)
--   verse_prompts.id / .cadence_id ... uuid
-- So: verse_id / created_by are BIGINT; cadence/run/prompt ids are UUID.
--
-- Migration infrastructure note
-- -----------------------------
-- This checkout has NO `backend-logic/migrations/` folder and the backend DB
-- layer disables raw SQL. The established repo workflow is a documented SQL
-- artifact under `backend-logic/scripts/sql/` applied via the Supabase SQL
-- editor (or `psql "$DATABASE_URL"`) — see the sibling
-- `2026-06-15_verse_prompt_engine.sql`. This file follows that workflow and
-- is fully idempotent.
--
-- The Cadence service/model degrade gracefully when these tables are absent
-- (PGRST205 / 42P01 → empty reads, no-op writes, never a 500), so shipping
-- the code before this SQL is applied cannot break verse creation or any
-- existing surface. Cadence behavior turns on the moment the tables exist.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`).
-- 2. No backfill required (greenfield — new tables only; the FK is additive).
-- 3. Reload the PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- Rollback
-- --------
-- Brand-new, additive tables + one additive FK. To fully reverse:
--   ALTER TABLE verse_prompts DROP CONSTRAINT IF EXISTS verse_prompts_cadence_fk;
--   DROP TABLE IF EXISTS verse_cadence_runs;
--   DROP TABLE IF EXISTS verse_cadences;
-- =====================================================================

-- ─── verse_cadences ──────────────────────────────────────────────────
-- One recurring ritual definition. Open Hours seeds exactly one active
-- cadence at instance-creation time (daily_ritual default). The scheduler
-- spawns verse_prompts rows from prompt_template_text / response_shape.
CREATE TABLE IF NOT EXISTS verse_cadences (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id             bigint      NOT NULL,
  recipe_instance_id   uuid        NULL,
  name                 text        NOT NULL DEFAULT 'Daily Ritual',
  status               text        NOT NULL DEFAULT 'active',
  timezone             text        NOT NULL DEFAULT 'UTC',
  -- recurrence_kind is the canonical driver. recurrence_rule is a reserved
  -- nullable jsonb for forward-compatible custom specs (blueprint
  -- `recurrence_spec`); Phase 5 runtime only uses daily/weekly.
  recurrence_kind      text        NOT NULL DEFAULT 'daily',
  recurrence_rule      jsonb       NULL,
  -- days_of_week: weekly only — array of integers 0..6 (0 = Sunday).
  days_of_week         jsonb       NOT NULL DEFAULT '[]'::jsonb,
  -- open_time: 24h "HH:MM" wall-clock time in `timezone`.
  open_time            text        NOT NULL DEFAULT '18:00',
  duration_minutes     integer     NOT NULL DEFAULT 240,
  -- prompt template the scheduler spawns verse_prompts rows from.
  prompt_template_text text        NOT NULL,
  response_shape       text        NOT NULL DEFAULT 'word',
  response_options     jsonb       NOT NULL DEFAULT '[]'::jsonb,
  starts_at            timestamptz NULL,
  ends_at              timestamptz NULL,
  next_run_at          timestamptz NULL,
  last_run_at          timestamptz NULL,
  paused_at            timestamptz NULL,
  skipped_until        timestamptz NULL,
  created_by           bigint      NULL,   -- verse_sub_accounts.id of the host
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_cadences_status_chk
    CHECK (status IN ('active','paused','archived')),
  CONSTRAINT verse_cadences_recurrence_kind_chk
    CHECK (recurrence_kind IN ('daily','weekly','custom')),
  CONSTRAINT verse_cadences_response_shape_chk
    CHECK (response_shape IN ('one_tap','word','short_text')),
  CONSTRAINT verse_cadences_duration_chk
    CHECK (duration_minutes > 0 AND duration_minutes <= 10080)  -- max 7 days
);

-- Optional FK to the (existing) recipe-instance table. ON DELETE SET NULL so
-- deleting a recipe instance never orphans/destroys cadence history.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_cadences_recipe_instance_fk')
  THEN
    ALTER TABLE verse_cadences
      ADD CONSTRAINT verse_cadences_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS verse_cadences_verse_status_idx
  ON verse_cadences (verse_id, status);
CREATE INDEX IF NOT EXISTS verse_cadences_verse_next_run_idx
  ON verse_cadences (verse_id, next_run_at);
CREATE INDEX IF NOT EXISTS verse_cadences_recipe_status_idx
  ON verse_cadences (recipe_instance_id, status);
-- The scheduler's hot path: due active cadences, ordered by next_run_at.
CREATE INDEX IF NOT EXISTS verse_cadences_due_idx
  ON verse_cadences (next_run_at) WHERE status = 'active';

-- ─── verse_cadence_runs ──────────────────────────────────────────────
-- Scheduler run log + idempotency backstop. One row per (cadence,
-- scheduled_for) tick. UNIQUE(cadence_id, scheduled_for) guarantees a
-- cadence tick can never spawn two prompt rows even under concurrent runs.
CREATE TABLE IF NOT EXISTS verse_cadence_runs (
  id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  cadence_id    uuid        NOT NULL REFERENCES verse_cadences (id) ON DELETE CASCADE,
  verse_id      bigint      NOT NULL,
  scheduled_for timestamptz NOT NULL,
  prompt_id     uuid        NULL,
  status        text        NOT NULL DEFAULT 'spawned',
  created_at    timestamptz NOT NULL DEFAULT now(),
  completed_at  timestamptz NULL,
  error         text        NULL,
  CONSTRAINT verse_cadence_runs_status_chk
    CHECK (status IN ('spawned','skipped','closed','error')),
  CONSTRAINT verse_cadence_runs_unique UNIQUE (cadence_id, scheduled_for)
);

CREATE INDEX IF NOT EXISTS verse_cadence_runs_verse_idx
  ON verse_cadence_runs (verse_id);
CREATE INDEX IF NOT EXISTS verse_cadence_runs_cadence_idx
  ON verse_cadence_runs (cadence_id, scheduled_for DESC);

-- ─── verse_prompts.cadence_id FK (deferred from Phase 2) ─────────────
-- Phase 2 created cadence_id as a bare nullable uuid because verse_cadences
-- did not exist yet. Now that it does, add the FK. ON DELETE SET NULL so
-- deleting a cadence preserves the closed ritual prompts it spawned (those
-- are Phase 6 archive material; we never destroy response history).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_prompts')
     AND EXISTS (SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public' AND table_name = 'verse_prompts' AND column_name = 'cadence_id')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_prompts_cadence_fk')
  THEN
    ALTER TABLE verse_prompts
      ADD CONSTRAINT verse_prompts_cadence_fk
      FOREIGN KEY (cadence_id) REFERENCES verse_cadences (id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Reload PostgREST's schema cache so the new tables are queryable via the API.
NOTIFY pgrst, 'reload schema';
