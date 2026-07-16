-- =====================================================================
-- Variant Layer — Phase 3 CP-B — Gate H PREREQUISITE: verse_recipe_instances
-- repository-backed schema source (Gate M requirement 14)
-- =====================================================================
--
-- `verse_recipe_instances` was originally created DIRECTLY in Supabase during
-- earlier recipe-instance work (it long predates Config Core), so the repository
-- had no reproducible schema source for it. The atomic W-3 recipe-migration
-- wrapper (2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql) UPDATEs
-- and INSERTs this table inside its body; with check_function_bodies ON (the
-- default) that wrapper's CREATE FUNCTION cannot even parse unless the table
-- already exists. A clean install therefore needs an authoritative, idempotent
-- schema source for this table APPLIED BEFORE the Gate H wrapper migration.
--
-- This file is that source. It reproduces the EXACT live production schema,
-- captured 2026-07-15 via read-only introspection
-- (scripts/phase3MigrationStateIntrospect.mjs): 19 columns, the uuid PK, the two
-- CHECK constraints (status enum + non-empty recipe_key), the FK to
-- verses(verse_id) ON DELETE CASCADE, the partial-unique one-active slot, and the
-- two lookup indexes.
--
-- SAFEST / NON-ALTERING BY CONSTRUCTION (Gate M req 14 "without altering current
-- production behavior"):
--   - every object uses IF NOT EXISTS, so in production (where the table + every
--     index already exist) this migration is a verifying NO-OP — it creates
--     nothing and changes no row, column, constraint, or grant;
--   - it adds NO grants (production's existing grants + Supabase default
--     privileges are untouched; the SECURITY DEFINER Gate H wrapper writes to
--     this table as its owner, not as service_role);
--   - it drops nothing.
-- In a clean ephemeral install it creates the table faithfully so the Gate H
-- wrapper's body validates and the combined chain is reproducible end to end.
--
-- Gate O obligation (recorded in the closure/handoff): before relying on the
-- Gate H wrapper in production, assert the LIVE table still matches this source
-- (columns, the status CHECK, the non-empty recipe_key CHECK, and the
-- one-active partial-unique index) — the wrapper's INSERT/UPDATE depend on them.
--
-- ADDITIVE + idempotent + re-runnable. Applied to production at Gate O (a no-op
-- there), immediately BEFORE the Gate H wrapper migration in the canonical order.

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE TABLE IF NOT EXISTS public.verse_recipe_instances (
  id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  verse_id                  bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  archetype_key             text NOT NULL,
  recipe_key                text NOT NULL,
  variant_key               text,
  mode_key                  text,
  starter_key               text,
  recipe_version            text NOT NULL DEFAULT '1',
  catalog_version           text,
  compiled_recipe_hash      text,
  status                    text NOT NULL DEFAULT 'active',
  created_by                bigint,
  created_at                timestamptz NOT NULL DEFAULT now(),
  updated_at                timestamptz NOT NULL DEFAULT now(),
  source_builder_config     jsonb NOT NULL DEFAULT '{}'::jsonb,
  compiled_recipe_snapshot  jsonb NOT NULL DEFAULT '{}'::jsonb,
  design_profile            jsonb NOT NULL DEFAULT '{}'::jsonb,
  runtime_flags             jsonb NOT NULL DEFAULT '{}'::jsonb,
  drift_state               jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT verse_recipe_instances_recipe_key_nonempty CHECK (char_length(recipe_key) > 0),
  CONSTRAINT verse_recipe_instances_status_chk CHECK (status = ANY (ARRAY['active','archived','migrating','failed']))
);

-- The partial-unique "one active instance per verse" slot the Gate H wrapper
-- relies on (archive-then-insert frees this slot before activating the target).
CREATE UNIQUE INDEX IF NOT EXISTS verse_recipe_instances_one_active
  ON public.verse_recipe_instances (verse_id) WHERE status = 'active';
-- Lookup indexes present in production.
CREATE INDEX IF NOT EXISTS verse_recipe_instances_recipe_idx
  ON public.verse_recipe_instances (archetype_key, recipe_key);
CREATE INDEX IF NOT EXISTS verse_recipe_instances_verse_id_idx
  ON public.verse_recipe_instances (verse_id);

COMMIT;
