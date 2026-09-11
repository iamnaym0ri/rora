-- =====================================================================
-- 2026-06-23 — Verse Resources: Hybrid Club Adapter Scope Widening
-- =====================================================================
--
-- Background
-- ----------
-- R1 (2026-06-20_verse_resources.sql) shipped the polymorphic association
-- layer `verse_resource_links` with only TWO placement scopes:
--
--     verse    → scope_id IS NULL
--     channel  → scope_id = channel id (non-empty)
--
-- The Hybrid Club Resource Adapter Pack needs Open Hours and Hearth runtime
-- adapters to reuse the certified Resource Core instead of inventing new
-- storage / permission / report systems. Those adapters place resources into
-- three NEW scopes:
--
--     open_hours          → scope_id = "main"        (verse-wide ritual materials)
--     open_hours_cadence  → scope_id = cadence id    (materials tied to a cadence)
--     hearth              → scope_id = "main"        (durable room materials)
--
-- This migration widens the two CHECK constraints on `verse_resource_links`
-- so the database accepts those scopes. The backend zod schema, service link
-- shaping, model scope queries, frontend client allowlists, and moderation
-- report context were widened in the same pass (Resource Core Scope Widening).
--
-- Scope id rule (generalized): `verse` is the ONLY scope with a null scope_id;
-- EVERY other scope requires a non-empty scope_id. This replaces the original
-- "channel is the only non-null scope" assumption with a future-proof rule.
--
-- Safety
-- ------
-- * Additive / non-destructive: it only WIDENS the accepted value sets. Every
--   existing row is `verse` (scope_id NULL) or `channel` (scope_id present),
--   so both already satisfy the new constraints — re-adding them validates the
--   existing data without rewriting a single row.
-- * Idempotent: DROP CONSTRAINT IF EXISTS before each ADD, so re-running is a
--   no-op-equivalent.
--
-- Apply order
-- -----------
-- 1. Apply this SQL via the Supabase SQL editor (or `psql "$DATABASE_URL"`,
--    or the repo apply-sql helper).
-- 2. No backfill required (the value sets only grow).
-- 3. Reload the PostgREST schema cache (included below):
--      NOTIFY pgrst, 'reload schema';
--
-- Rollback
-- --------
-- Re-narrow to the R1 pair (only safe if no Open Hours / Hearth links exist):
--   ALTER TABLE verse_resource_links
--     DROP CONSTRAINT IF EXISTS verse_resource_links_scope_type_chk;
--   ALTER TABLE verse_resource_links
--     ADD CONSTRAINT verse_resource_links_scope_type_chk
--     CHECK (scope_type IN ('verse','channel'));
--   ALTER TABLE verse_resource_links
--     DROP CONSTRAINT IF EXISTS verse_resource_links_scope_id_chk;
--   ALTER TABLE verse_resource_links
--     ADD CONSTRAINT verse_resource_links_scope_id_chk
--     CHECK (
--       (scope_type = 'verse' AND scope_id IS NULL)
--       OR (scope_type = 'channel' AND scope_id IS NOT NULL AND length(trim(scope_id)) > 0)
--     );
-- =====================================================================

-- ─── scope_type set ──────────────────────────────────────────────────
-- verse | channel | open_hours | open_hours_cadence | hearth
ALTER TABLE verse_resource_links
  DROP CONSTRAINT IF EXISTS verse_resource_links_scope_type_chk;

ALTER TABLE verse_resource_links
  ADD CONSTRAINT verse_resource_links_scope_type_chk
  CHECK (scope_type IN ('verse','channel','open_hours','open_hours_cadence','hearth'));

-- ─── scope_id semantics ──────────────────────────────────────────────
-- Generalized rule: only `verse` has a NULL scope_id; every other supported
-- scope requires a non-empty scope_id. (Channel id, cadence id, or "main".)
ALTER TABLE verse_resource_links
  DROP CONSTRAINT IF EXISTS verse_resource_links_scope_id_chk;

ALTER TABLE verse_resource_links
  ADD CONSTRAINT verse_resource_links_scope_id_chk
  CHECK (
    (scope_type = 'verse' AND scope_id IS NULL)
    OR (scope_type <> 'verse' AND scope_id IS NOT NULL AND length(trim(scope_id)) > 0)
  );

-- Reload PostgREST's schema cache so the widened constraints take effect.
NOTIFY pgrst, 'reload schema';
