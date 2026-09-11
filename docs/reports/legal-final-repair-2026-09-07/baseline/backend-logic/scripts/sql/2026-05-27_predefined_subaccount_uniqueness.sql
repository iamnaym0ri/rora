-- =====================================================================
-- 2026-05-27 — Predefined subaccount uniqueness safeguards
-- =====================================================================
--
-- Background
-- ----------
-- A user can end up with multiple `verse_sub_accounts` rows for the same
-- predefined verse (e.g. two rows where versetype='aesthetics'). The
-- cockpit reader selects all rows by user_id with no grouping, so each
-- duplicate renders as its own "Aesthetics Verse" card.
--
-- Root cause: `subAccCreation` has two paths.
--   - Legacy path: RPC `create_sub_account`, uniqueness on (user_id, versetype),
--     inserts with verse_id = NULL.
--   - Self-verse path: direct INSERT, uniqueness on (user_id, verse_id),
--     inserts with verse_id = <id>.
-- For predefined verses that path branching was inconsistent: some
-- call sites pass verseId, some don't. The result: one row with
-- verse_id NULL and another row with verse_id = predefined verse id
-- can both exist for the same (user_id, versetype). Neither unique
-- constraint catches it.
--
-- What this file does
-- -------------------
-- 1. Adds a partial unique index ensuring at most one "legacy" row
--    (verse_id IS NULL) per (user_id, versetype). Matches the RPC's
--    existing implicit contract; makes it enforced at the DB level.
-- 2. Adds a partial unique index ensuring at most one "self-verse"
--    row per (user_id, verse_id). Already enforced by the application
--    flow but we make it explicit here so the DB is the source of truth.
--
-- The combined "legacy + self-verse for predefined" duplication is
-- prevented at the application layer (see `subAccCreation` in
-- identityModel.js, which now resolves verse predefinedness before
-- choosing a path and forces predefined verses through the legacy path).
--
-- Run order
-- ---------
-- 1. Run `node backend-logic/scripts/dedupePredefinedSubaccounts.js --apply`
--    to clean up existing duplicates and migrate dependent FK rows.
-- 2. Apply this SQL via the Supabase SQL editor (or `psql`).
--
-- Both are idempotent.
-- =====================================================================

-- One legacy/predefined row per (user_id, versetype).
CREATE UNIQUE INDEX IF NOT EXISTS verse_sub_accounts_legacy_unique
  ON verse_sub_accounts (user_id, versetype)
  WHERE verse_id IS NULL;

-- One self-verse row per (user_id, verse_id).
CREATE UNIQUE INDEX IF NOT EXISTS verse_sub_accounts_self_verse_unique
  ON verse_sub_accounts (user_id, verse_id)
  WHERE verse_id IS NOT NULL;
