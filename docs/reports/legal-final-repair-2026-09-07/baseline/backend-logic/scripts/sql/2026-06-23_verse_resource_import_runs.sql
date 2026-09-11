-- =====================================================================
-- 2026-06-23 — Cross-Verse Resource Packs XR-R1 (Import Run Tracking)
-- =====================================================================
--
-- Background
-- ----------
-- The local Verse Resource Core (verse_resources + verse_resource_links) is
-- complete and certified. XR-R1 adds the first cross-Verse Resource Pack layer:
-- official static starter packs (link/text only) that IMPORT into a target Verse
-- as normal local verse_resources rows + verse_resource_links placements.
--
-- The pack SOURCE definitions live in backend code
-- (backend-logic/verseArch/resourcePacks/resourcePackRegistry.js) — there are NO
-- resource_packs / resource_pack_items source tables in this phase (Option C in
-- the XR-R0 inspection report). The ONLY new table is this lightweight import
-- run ledger, which exists to:
--
--   * give every import an auditable lifecycle row (pending → completed/failed),
--   * enforce one-completed-import-per (Verse + pack slug + pack version)
--     idempotency, and
--   * record inserted resource/link ids for a failed import's compensating
--     cleanup / admin debugging.
--
-- Imported resources also carry durable provenance in verse_resources.metadata
-- under a `provenance` key (source_type / source_pack_slug / source_pack_version
-- / source_pack_item_key / import_run_id / imported_at / imported_by_user_id),
-- so an imported resource stays self-describing even after normal editing.
--
-- Repo-native types (matching the Resource Core R1 precedent):
--   verses.verse_id .................. bigint  (the instance coordinate)
--   verse_memberships.user_id ........ bigint  (importing user id)
-- So: target_verse_id / imported_by_user_id are BIGINT; the run id is UUID
-- (matching verse_resources.id), and source_pack_* are text/code-defined.
--
-- Migration infrastructure note
-- -----------------------------
-- This checkout has NO `backend-logic/migrations/` folder and the backend DB
-- layer disables raw SQL. The established repo workflow is a documented SQL
-- artifact under `backend-logic/scripts/sql/` applied via the Supabase SQL
-- editor (or `psql "$DATABASE_URL"`) — see the sibling
-- `2026-06-20_verse_resources.sql`. This file follows that workflow and is
-- fully idempotent.
--
-- The resource-pack model degrades gracefully when this table is absent
-- (PGRST205 / 42P01 → honest "import ledger absent" responses, never a 500), so
-- shipping the code before this SQL is applied cannot break any existing
-- surface. Pack import turns on the moment the table exists.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`).
-- 2. No backfill required (greenfield — one new table only).
-- 3. Reload the PostgREST schema cache if needed:
--      NOTIFY pgrst, 'reload schema';
--
-- If applying to a live/prod DB, require explicit operator authorization.
--
-- Rollback
-- --------
-- Brand-new, additive table. To fully reverse:
--   DROP TABLE IF EXISTS verse_resource_import_runs;
-- =====================================================================

-- ─── verse_resource_import_runs ──────────────────────────────────────
-- One row per pack import attempt against a target Verse. `summary` carries the
-- result counts + created resource/link ids; `error` carries a sanitized error
-- (with inserted ids for cleanup) when a run fails. source_type is fixed to
-- 'official_resource_pack' in XR-R1 (DB-backed/community pack sources deferred).
CREATE TABLE IF NOT EXISTS verse_resource_import_runs (
  id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  target_verse_id      bigint      NOT NULL,

  source_type          text        NOT NULL,
  source_pack_slug     text        NOT NULL,
  source_pack_version  text        NOT NULL,

  status               text        NOT NULL,

  imported_by_user_id  bigint      NULL,   -- verse_memberships.user_id

  summary              jsonb       NOT NULL DEFAULT '{}'::jsonb,
  error                jsonb       NULL,

  created_at           timestamptz NOT NULL DEFAULT now(),
  completed_at         timestamptz NULL,

  CONSTRAINT verse_resource_import_runs_source_type_chk
    CHECK (source_type IN ('official_resource_pack')),
  CONSTRAINT verse_resource_import_runs_status_chk
    CHECK (status IN ('pending','completed','failed','rolled_back')),
  CONSTRAINT verse_resource_import_runs_slug_chk
    CHECK (length(trim(source_pack_slug)) > 0),
  CONSTRAINT verse_resource_import_runs_version_chk
    CHECK (length(trim(source_pack_version)) > 0)
);

-- Idempotency: a target Verse may COMPLETE only one import of a given pack
-- slug + version. Failed / pending / rolled_back runs are NOT counted, so a
-- failed import can be retried freely. (Partial unique index — Postgres native.)
CREATE UNIQUE INDEX IF NOT EXISTS verse_resource_import_runs_completed_uq
  ON verse_resource_import_runs (
    target_verse_id,
    source_type,
    source_pack_slug,
    source_pack_version
  )
  WHERE status = 'completed';

-- Import-history read for the Command Panel (most recent first).
CREATE INDEX IF NOT EXISTS verse_resource_import_runs_target_idx
  ON verse_resource_import_runs (target_verse_id, created_at DESC);

-- Optional FK to the Verse table only if the existing schema FK-references
-- verses(verse_id) with a stable convention. The Resource Core R1 migration did
-- NOT FK verse_resources.verse_id → verses, so we MATCH that precedent and keep
-- target_verse_id un-FK'd (the service enforces verse scoping). Left here as a
-- documented, deliberate no-op rather than inventing a new FK style.

-- Reload PostgREST's schema cache so the new table is queryable via the API.
NOTIFY pgrst, 'reload schema';
