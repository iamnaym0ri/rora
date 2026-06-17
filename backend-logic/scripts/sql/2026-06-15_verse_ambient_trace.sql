-- =====================================================================
-- 2026-06-15 — Ambient Room State + Presence Trace (Hybrid Club Phase 3)
-- =====================================================================
--
-- Background
-- ----------
-- Phase 3 (Hearth Core) gives the always-on-prompt Hearth recipe its two
-- remaining soft-presence primitives. See:
--   docs/blueprint.md §5.2.2 (Ambient Room State) + §5.2.3 (Presence Trace)
--   docs/parkingLot.md §6 (Phase 3 schema scope)
--
--   * Ambient Room State — a LATEST-WINS room atmosphere. Hearth uses
--     kind='mood' ("slow & golden"); Open Hours may later reuse kind='theme'.
--     Felt on entry; tints the Design-Primitive runtime tokens through a
--     BOUNDED resolver (never raw CSS) — see ambientRoomStatePolicy.js.
--   * Presence Trace — a lightweight mark of presence (check_in / wave /
--     note / reaction) that FADES by recency (expires_at). Distinct from a
--     prompt response, a chat message, and a post.
--
-- This phase adds NO Cadence/Scheduler (Phase 5). No verse_cadences row, no
-- archive/streak table is created here.
--
-- Repo-native types (confirmed live against the production schema, identical
-- to the Phase 2 Prompt Engine migration):
--   verses.verse_id .................. bigint  (the instance coordinate)
--   verse_sub_accounts.id ............ bigint  (subaccount / member seat id)
--   verse_recipe_instances.id ........ uuid    (recipe instance id)
-- So: verse_id / subaccount_id / set_by / featured_by are BIGINT;
-- recipe_instance_id and the trace id are UUID.
--
-- Migration infrastructure note
-- -----------------------------
-- This checkout has NO `backend-logic/migrations/` folder and the backend
-- DB layer disables raw SQL (`shared/db.js#query` throws). The established
-- repo workflow for schema changes is a documented SQL artifact under
-- `backend-logic/scripts/sql/` applied via the Supabase SQL editor (or
-- `psql "$DATABASE_URL"`) — see the sibling Phase 2 migration
-- `2026-06-15_verse_prompt_engine.sql`. This file follows that workflow and
-- is fully idempotent.
--
-- The Ambient/Trace service+model degrade gracefully when these tables are
-- absent (PGRST205 / 42P01 → empty reads, no-op writes, never a 500), so
-- shipping the code before this SQL is applied cannot break verse creation
-- or any existing surface. Live mood/trace behavior turns on the moment the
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
--   DROP TABLE IF EXISTS verse_presence_traces;
--   DROP TABLE IF EXISTS verse_ambient_state;
-- =====================================================================

-- ─── verse_ambient_state ─────────────────────────────────────────────
-- Latest-wins room atmosphere. PRIMARY KEY (verse_id, kind) makes mood and
-- theme each a single current row per verse (set = upsert on that key).
-- Hearth seeds exactly one (kind='mood') at instance-creation time.
CREATE TABLE IF NOT EXISTS verse_ambient_state (
  verse_id           bigint      NOT NULL,
  kind               text        NOT NULL,
  label              text        NOT NULL,
  warmth             smallint    NULL,        -- 0..100, drives the bounded token tint
  accent             text        NULL,        -- optional accent override (hex), validated app-side
  recipe_instance_id uuid        NULL,        -- instance-native parity (nullable; not identity)
  set_by             bigint      NULL,        -- verse_sub_accounts.id of the host who set it
  set_at             timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (verse_id, kind),
  CONSTRAINT verse_ambient_state_kind_chk
    CHECK (kind IN ('mood','theme')),
  CONSTRAINT verse_ambient_state_warmth_chk
    CHECK (warmth IS NULL OR (warmth >= 0 AND warmth <= 100))
);

-- Optional FK to the (existing) recipe-instance table. ON DELETE SET NULL so
-- deleting a recipe instance never destroys ambient history.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_ambient_state_recipe_instance_fk')
  THEN
    ALTER TABLE verse_ambient_state
      ADD CONSTRAINT verse_ambient_state_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Optional secondary index on set_at for any future history/feed read. The
-- PK already covers (verse_id, kind), which is the hot read path.
CREATE INDEX IF NOT EXISTS verse_ambient_state_set_at_idx
  ON verse_ambient_state (verse_id, set_at);

-- ─── verse_presence_traces ───────────────────────────────────────────
-- A lightweight, recency-faded mark of presence. expires_at enforces the
-- recency window (default 48h, recipe-configurable). status='visible' rows
-- with expires_at in the future appear in the recent stream; pruning flips
-- expired rows to status='expired' (non-destructive) — the read path also
-- filters on expires_at so expiry is enforced even before a prune runs.
CREATE TABLE IF NOT EXISTS verse_presence_traces (
  id                 uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id           bigint      NOT NULL,
  subaccount_id      bigint      NOT NULL,
  recipe_instance_id uuid        NULL,
  kind               text        NOT NULL,
  note               text        NULL,
  surface_ref        jsonb       NULL,
  status             text        NOT NULL DEFAULT 'visible',
  featured_at        timestamptz NULL,
  featured_by        bigint      NULL,        -- verse_sub_accounts.id of the host who featured it
  created_at         timestamptz NOT NULL DEFAULT now(),
  expires_at         timestamptz NOT NULL,
  CONSTRAINT verse_presence_traces_kind_chk
    CHECK (kind IN ('check_in','wave','note','reaction')),
  CONSTRAINT verse_presence_traces_status_chk
    CHECK (status IN ('visible','hidden','expired'))
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = 'verse_recipe_instances')
     AND NOT EXISTS (SELECT 1 FROM information_schema.table_constraints
            WHERE constraint_name = 'verse_presence_traces_recipe_instance_fk')
  THEN
    ALTER TABLE verse_presence_traces
      ADD CONSTRAINT verse_presence_traces_recipe_instance_fk
      FOREIGN KEY (recipe_instance_id) REFERENCES verse_recipe_instances (id)
      ON DELETE SET NULL;
  END IF;
END $$;

-- Recent-stream read: newest first, scoped by verse.
CREATE INDEX IF NOT EXISTS verse_presence_traces_verse_created_idx
  ON verse_presence_traces (verse_id, created_at DESC);
-- Recency / prune scan: find expired rows per verse.
CREATE INDEX IF NOT EXISTS verse_presence_traces_verse_expires_idx
  ON verse_presence_traces (verse_id, expires_at);
-- Latest-trace-per-member read.
CREATE INDEX IF NOT EXISTS verse_presence_traces_verse_member_created_idx
  ON verse_presence_traces (verse_id, subaccount_id, created_at DESC);
-- Moderation/visibility filter.
CREATE INDEX IF NOT EXISTS verse_presence_traces_verse_status_idx
  ON verse_presence_traces (verse_id, status);
