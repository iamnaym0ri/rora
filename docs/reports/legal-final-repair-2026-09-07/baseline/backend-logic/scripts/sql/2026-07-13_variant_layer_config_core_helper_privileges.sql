-- =====================================================================
-- 2026-07-13 — Variant Layer Phase 2C: Config Core Helper Privileges
-- =====================================================================
-- doc_key: variant_layer_phase_02_helper_privilege_closure_report
-- Decisions: docs/variant-layer/DECISIONS.md D-022
--
-- Corrective production migration for an already-installed Config Core.
-- The Phase 2 base migration is updated separately so clean installs converge
-- here without this corrective file; production must apply ONLY this file.
--
-- Goal:
--   * internal helper functions are not API computation endpoints;
--   * PUBLIC, anon, authenticated, and service_role cannot EXECUTE helpers;
--   * service_role retains EXECUTE on exactly the three SECURITY DEFINER RPCs;
--   * variant_config_apply_core remains inaccessible to all API roles.
--
-- This migration is idempotent and contains only grants/revokes plus the
-- PostgREST schema reload notification.
-- =====================================================================

-- Public pseudo-role first. These exact signatures are intentionally listed
-- one-by-one so future signature drift fails visibly during verification.
REVOKE ALL ON FUNCTION variant_config_escape_string(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_canonical_json(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_hash(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_rate_backstop_per_minute() FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_reject_mutation() FROM PUBLIC;

-- Keep the existing wrapper/core boundary explicit while this corrective file
-- is in flight.
REVOKE ALL ON FUNCTION variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) FROM PUBLIC;

DO $$
DECLARE
  helper_sigs text[] := ARRAY[
    'variant_config_escape_string(text)',
    'variant_config_canonical_json(jsonb)',
    'variant_config_hash(jsonb)',
    'variant_config_rate_backstop_per_minute()',
    'variant_config_reject_mutation()'
  ];
  helper_sig text;
  core_sig text := 'variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb)';
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    FOREACH helper_sig IN ARRAY helper_sigs LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || helper_sig || ' FROM anon';
    END LOOP;
    EXECUTE 'REVOKE ALL ON FUNCTION ' || core_sig || ' FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) FROM anon';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    FOREACH helper_sig IN ARRAY helper_sigs LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || helper_sig || ' FROM authenticated';
    END LOOP;
    EXECUTE 'REVOKE ALL ON FUNCTION ' || core_sig || ' FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) FROM authenticated';
    EXECUTE 'REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) FROM authenticated';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    FOREACH helper_sig IN ARRAY helper_sigs LOOP
      EXECUTE 'REVOKE ALL ON FUNCTION ' || helper_sig || ' FROM service_role';
    END LOOP;
    EXECUTE 'REVOKE ALL ON FUNCTION ' || core_sig || ' FROM service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb) TO service_role';
    EXECUTE 'GRANT EXECUTE ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb) TO service_role';
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';
