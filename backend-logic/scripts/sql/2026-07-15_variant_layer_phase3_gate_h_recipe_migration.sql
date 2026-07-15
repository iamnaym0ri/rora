-- =====================================================================
-- Variant Layer — Phase 3 CP-B — Gate H: atomic W-3 recipe migration (D-029)
-- =====================================================================
--
-- Recon P1 (§8 W-3 / D-029): the recipe-migration handler committed the Config
-- Core migration revision FIRST (apply_verse_config_mutation) and THEN archived
-- the previous recipe instance and inserted the new one as SEPARATE, non-atomic
-- statements. A crash or error between those steps could leave a committed
-- canonical migration revision + stamped projection with NO matching active
-- recipe instance (or, worse, two — the old still active and a partial new).
--
-- D-029 requires: canonical config identity, compiled projection, revision/event
-- state, OLD recipe-instance archival, and NEW recipe-instance activation must
-- transition ATOMICALLY (one DB transaction under row locks). A failure at any
-- point leaves the previous canonical configuration AND the previous active
-- recipe instance fully authoritative.
--
-- This migration adds ONE new SECURITY DEFINER transactional wrapper
-- `apply_verse_config_recipe_migration` that:
--   1. delegates the canonical migration to the shared committer
--      `variant_config_apply_core` (mutation_class hard-fixed to 'migration' —
--      a recipe migration is an identity change, which the core requires to be
--      migration-class): idempotency lookup -> lock verse_configs FOR UPDATE ->
--      authority -> CAS -> after-config-hash verify -> atomic config + effective
--      + projection stamp -> immutable revision row -> events;
--   2. THEN, in the SAME transaction and ONLY for a NEWLY committed migration
--      (never on idempotent replay): archives the current active recipe
--      instance (status 'active' -> 'archived', which frees the partial-unique
--      `verse_recipe_instances_one_active` slot) and inserts the target
--      instance as the new active row from server-derived fields.
--
-- Because both halves run inside the single RPC invocation's transaction, ANY
-- failure in the recipe-instance archive/insert rolls back the config commit
-- too — there is no window where a committed migration revision lacks its
-- matching active recipe instance. The FOR UPDATE lock on verse_configs (held
-- by the shared core until commit) serializes concurrent migrations of the same
-- Verse, so the archive-then-insert cannot race the active-slot unique index.
--
-- D-033 registry: `apply_verse_config_recipe_migration` is the FIFTH approved
-- service-role-executable wrapper (after apply_verse_config_mutation,
-- apply_verse_config_rollback, apply_verse_config_init, advance_event_consumer_cursor).
-- PUBLIC/anon/authenticated get no execute; the private core stays inaccessible
-- to service_role. search_path is pinned.
--
-- ADDITIVE + evolutionary + idempotent (DROP IF EXISTS + CREATE OR REPLACE). The
-- shared core, the mutation/init/rollback wrappers, triggers, RLS, and every
-- other privilege are UNCHANGED. No new columns, no data change. Applied to
-- production at Gate O (NOT during Gate H development).
--
-- Reuses existing SQLSTATEs raised by the shared core (VL001 CAS, VL002
-- authority, VL003 idempotency, VL004 mutation-class/actor, VL009 rate, VL010
-- not-found, VL015 hash mismatch, VL016 effective-hash malformed). A recipe-key
-- CHECK violation on insert surfaces as the native 23514 and rolls the whole
-- migration back (fail-closed; the Node service validates identity upstream).

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- ── Replace the recipe-migration wrapper (idempotent) ────────────────
DROP FUNCTION IF EXISTS public.apply_verse_config_recipe_migration(bigint,bigint,text,bigint,jsonb,jsonb,text,text,text[],jsonb,text,text,text,jsonb,jsonb,integer,jsonb);

CREATE OR REPLACE FUNCTION apply_verse_config_recipe_migration(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_patch                   jsonb,
  p_after_config            jsonb,
  p_after_config_hash       text,
  p_effective_hash          text,
  p_touched_paths           text[],
  p_impact                  jsonb,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_idempotency_fingerprint text,
  p_events                  jsonb,
  p_compiled_payload        jsonb,
  p_payload_version         integer,
  p_recipe_instance         jsonb
)
RETURNS TABLE (
  revision             bigint,
  replayed             boolean,
  recipe_instance_id   uuid,
  archived_instance_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_rev      bigint;
  v_replayed boolean;
  v_new_id   uuid;
  v_old_id   uuid;
BEGIN
  -- (1) Delegate the canonical migration to the shared committer. mutation_class
  --     is hard-fixed to 'migration' (identity change) and rollback_of is NULL.
  --     The committer takes FOR UPDATE on verse_configs and commits config +
  --     effective + projection + revision + events atomically, or raises a typed
  --     VLxxx that aborts this whole transaction. Its (revision, replayed) is
  --     authoritative and gates the recipe-instance transition below.
  SELECT c.revision, c.replayed
    INTO v_rev, v_replayed
    FROM public.variant_config_apply_core(
      p_verse_id, p_expected_revision, p_actor_type, p_actor_id, 'migration',
      p_patch, p_after_config, p_after_config_hash, p_effective_hash, p_touched_paths,
      p_impact, p_side_effect_class, p_idempotency_key, p_idempotency_fingerprint,
      NULL::bigint, p_events, p_compiled_payload, p_payload_version) AS c;

  -- (2) Recipe-instance transition — SAME transaction, ONLY for a NEWLY committed
  --     migration (never on replay: the first, non-replayed call already archived
  --     the old instance and inserted the new one; re-running would double-archive
  --     or violate the active-slot unique index). A failure here (bad insert,
  --     CHECK violation, unique conflict) propagates and rolls the ENTIRE
  --     migration back, so the previous canonical config AND the previous active
  --     recipe instance both remain authoritative.
  IF v_replayed IS NOT TRUE AND p_recipe_instance IS NOT NULL THEN
    -- (2a) Archive the current active instance (frees the partial-unique
    --      `verse_recipe_instances_one_active` slot so the new row can activate).
    UPDATE public.verse_recipe_instances
       SET status = 'archived', updated_at = now()
     WHERE verse_id = p_verse_id AND status = 'active'
     RETURNING id INTO v_old_id;

    -- (2b) Activate the target recipe instance from server-derived fields.
    INSERT INTO public.verse_recipe_instances (
      verse_id, archetype_key, recipe_key, variant_key, mode_key, starter_key,
      recipe_version, catalog_version, compiled_recipe_hash, status, created_by,
      source_builder_config, compiled_recipe_snapshot, design_profile, runtime_flags
    ) VALUES (
      p_verse_id,
      p_recipe_instance ->> 'archetype_key',
      p_recipe_instance ->> 'recipe_key',
      p_recipe_instance ->> 'variant_key',
      p_recipe_instance ->> 'mode_key',
      p_recipe_instance ->> 'starter_key',
      COALESCE(p_recipe_instance ->> 'recipe_version', '1'),
      p_recipe_instance ->> 'catalog_version',
      p_recipe_instance ->> 'compiled_recipe_hash',
      'active',
      NULLIF(p_recipe_instance ->> 'created_by', '')::bigint,
      COALESCE(p_recipe_instance -> 'source_builder_config',    '{}'::jsonb),
      COALESCE(p_recipe_instance -> 'compiled_recipe_snapshot', '{}'::jsonb),
      COALESCE(p_recipe_instance -> 'design_profile',           '{}'::jsonb),
      COALESCE(p_recipe_instance -> 'runtime_flags',            '{}'::jsonb)
    )
    RETURNING id INTO v_new_id;
  END IF;

  revision             := v_rev;
  replayed             := v_replayed;
  recipe_instance_id   := v_new_id;
  archived_instance_id := v_old_id;
  RETURN NEXT;
END;
$$;

-- ── Grants (D-022/D-033): service_role only; no client/PUBLIC execute ─
DO $$
DECLARE
  mig_sig text := 'apply_verse_config_recipe_migration(bigint,bigint,text,bigint,jsonb,jsonb,text,text,text[],jsonb,text,text,text,jsonb,jsonb,integer,jsonb)';
  r       text;
BEGIN
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', mig_sig);
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', mig_sig, r);
  END LOOP;
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', mig_sig);
END $$;

COMMIT;

-- PostgREST schema cache reload so the new RPC signature is visible.
NOTIFY pgrst, 'reload schema';
