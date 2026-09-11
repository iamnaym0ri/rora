-- =====================================================================
-- Variant Layer — Phase 3 CP-B — Gate L (§17) authority fallback wrappers (D-032)
-- =====================================================================
--
-- D-032: an authority fallback is a controlled STATE TRANSITION of exactly ONE
-- authority lane, NOT a flag flip. Two SECURITY DEFINER wrappers implement the
-- operator tool's apply()/returnToCanonical() steps atomically:
--
--   apply_verse_authority_fallback   — canonical -> legacy. Flips
--     verse_configs.config_authority to 'legacy' (which lifts the VL018
--     builder_config freeze for this verse, because the freeze trigger keys on a
--     canonical row existing), THEN writes the server-derived legacy builder_config
--     + validated projection in the SAME txn (so there is never a dual-writable
--     interval), appends an audit event, and preserves ALL revision history
--     (verse_config_revisions is untouched — nothing is deleted).
--
--   apply_verse_return_to_canonical  — legacy -> canonical (the tested reverse
--     path). Flips config_authority back to 'canonical' (re-freezing
--     builder_config), re-stamps the recompiled canonical projection, appends an
--     audit event, preserves history.
--
-- The Node service (configAuthorityFallbackService) has ALREADY verified
-- protected-lane classification, baseline/representability, and compiled a valid
-- real-ID projection through the D-026 boundary before calling either wrapper.
--
-- ADDITIVE + evolutionary: only ADDS two new functions. No change to the shared
-- core, mutation/init/rollback/recipe-migration wrappers, triggers, RLS, or any
-- existing grant. Idempotent (CREATE OR REPLACE + guarded grants) and re-runnable.
-- Applies at Gate O; PG-proven via the ephemeral harness (Gate M/N). Service-role
-- only (D-033): PUBLIC / anon / authenticated receive no execute; the private core
-- + helpers remain inaccessible to service_role.
--
-- New SQLSTATEs reuse the existing space: VL001 CAS, VL002 authority violation,
-- VL010 config not found, plus VL021 (predefined/pinned protected-lane refusal)
-- and VL022 (return requires a preserved effective hash).

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- ─────────────────────────────────────────────────────────────────────
-- 1. apply_verse_authority_fallback (canonical -> legacy)
-- ─────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.apply_verse_authority_fallback(bigint,bigint,bigint,jsonb,jsonb,integer,text,jsonb);

CREATE OR REPLACE FUNCTION apply_verse_authority_fallback(
  p_verse_id          bigint,
  p_expected_revision bigint,
  p_actor_id          bigint,
  p_builder_config    jsonb,
  p_compiled_payload  jsonb,
  p_payload_version   integer,
  p_idempotency_key   text,
  p_audit             jsonb
)
RETURNS TABLE (from_authority text, to_authority text, revision bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cfg        public.verse_configs%ROWTYPE;
  v_verse      public.verses%ROWTYPE;
  v_recipe_key text;
BEGIN
  -- (1) Lock the config row + read the verse (protected-lane check).
  SELECT * INTO v_cfg FROM public.verse_configs WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse config not found' USING ERRCODE = 'VL010';
  END IF;
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse not found' USING ERRCODE = 'VL010';
  END IF;

  -- (2) Protected lanes never fall back (predefined has null owner).
  IF v_verse.is_predefined IS TRUE OR v_verse.owner_user_id IS NULL THEN
    RAISE EXCEPTION 'predefined verse cannot transition authority' USING ERRCODE = 'VL021';
  END IF;

  -- (3) Only a canonical row can fall back to legacy (already-legacy => VL002).
  IF v_cfg.config_authority <> 'canonical' THEN
    RAISE EXCEPTION 'authority violation (not canonical)' USING ERRCODE = 'VL002';
  END IF;

  -- (4) CAS against the expected current revision.
  IF p_expected_revision <> v_cfg.config_revision THEN
    RAISE EXCEPTION 'stale revision' USING ERRCODE = 'VL001';
  END IF;

  v_recipe_key := v_cfg.config #>> '{identity,recipeKey}';

  -- (5) Flip authority to 'legacy' FIRST so the VL018 builder_config freeze no
  --     longer applies to this verse in this same txn. History is preserved
  --     (verse_config_revisions untouched); effective_hash is kept for a later
  --     return-to-canonical.
  UPDATE public.verse_configs
    SET config_authority = 'legacy',
        updated_by       = p_actor_id,
        updated_at       = now()
    WHERE verse_id = p_verse_id;

  -- (6) Write the derived legacy builder_config + validated projection (now that
  --     the row is legacy, VL018 permits the builder_config write). Exactly one
  --     lane is writable at any instant — never dual-writable.
  UPDATE public.verses
    SET builder_config  = COALESCE(p_builder_config, builder_config),
        compiled_payload = COALESCE(p_compiled_payload, compiled_payload),
        payload_version  = COALESCE(p_payload_version, payload_version)
    WHERE verse_id = p_verse_id;

  -- (7) Audit event (append-only; aggregate-safe payload — no config content).
  INSERT INTO public.verse_events (
    event_version, verse_id, recipe_key, actor_type, actor_id,
    event_type, subject_type, subject_id, privacy_class, config_revision, payload
  ) VALUES (
    1, p_verse_id, v_recipe_key, 'administrator', p_actor_id,
    'config.authority_fallback', 'verse_config', p_verse_id::text,
    'internal', v_cfg.config_revision, COALESCE(p_audit, '{}'::jsonb)
  );

  from_authority := 'canonical';
  to_authority   := 'legacy';
  revision       := v_cfg.config_revision;
  RETURN NEXT;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 2. apply_verse_return_to_canonical (legacy -> canonical)
-- ─────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.apply_verse_return_to_canonical(bigint,bigint,bigint,jsonb,integer,text,jsonb);

CREATE OR REPLACE FUNCTION apply_verse_return_to_canonical(
  p_verse_id          bigint,
  p_expected_revision bigint,
  p_actor_id          bigint,
  p_compiled_payload  jsonb,
  p_payload_version   integer,
  p_idempotency_key   text,
  p_audit             jsonb
)
RETURNS TABLE (from_authority text, to_authority text, revision bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cfg        public.verse_configs%ROWTYPE;
  v_verse      public.verses%ROWTYPE;
  v_recipe_key text;
BEGIN
  SELECT * INTO v_cfg FROM public.verse_configs WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse config not found' USING ERRCODE = 'VL010';
  END IF;
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse not found' USING ERRCODE = 'VL010';
  END IF;

  IF v_verse.is_predefined IS TRUE OR v_verse.owner_user_id IS NULL THEN
    RAISE EXCEPTION 'predefined verse cannot transition authority' USING ERRCODE = 'VL021';
  END IF;

  -- Only a legacy row (a prior fallback) may return to canonical.
  IF v_cfg.config_authority <> 'legacy' THEN
    RAISE EXCEPTION 'authority violation (not legacy)' USING ERRCODE = 'VL002';
  END IF;

  IF p_expected_revision <> v_cfg.config_revision THEN
    RAISE EXCEPTION 'stale revision' USING ERRCODE = 'VL001';
  END IF;

  -- Re-freezing to canonical requires a preserved effective hash (DB CHECK
  -- verse_configs_canonical_requires_effective).
  IF v_cfg.effective_hash IS NULL THEN
    RAISE EXCEPTION 'return-to-canonical requires a preserved effective hash' USING ERRCODE = 'VL022';
  END IF;

  v_recipe_key := v_cfg.config #>> '{identity,recipeKey}';

  -- Flip authority back to 'canonical' (re-freezes builder_config) and re-stamp
  -- the recompiled canonical projection. builder_config is NOT touched (the freeze
  -- only guards builder_config changes, so stamping compiled_payload is allowed).
  UPDATE public.verse_configs
    SET config_authority         = 'canonical',
        compiled_config_revision = CASE WHEN p_compiled_payload IS NOT NULL THEN v_cfg.config_revision ELSE compiled_config_revision END,
        compiled_payload_version = CASE WHEN p_compiled_payload IS NOT NULL THEN p_payload_version ELSE compiled_payload_version END,
        updated_by               = p_actor_id,
        updated_at               = now()
    WHERE verse_id = p_verse_id;

  IF p_compiled_payload IS NOT NULL THEN
    UPDATE public.verses
      SET compiled_payload = p_compiled_payload,
          payload_version  = COALESCE(p_payload_version, payload_version)
      WHERE verse_id = p_verse_id;
  END IF;

  INSERT INTO public.verse_events (
    event_version, verse_id, recipe_key, actor_type, actor_id,
    event_type, subject_type, subject_id, privacy_class, config_revision, payload
  ) VALUES (
    1, p_verse_id, v_recipe_key, 'administrator', p_actor_id,
    'config.authority_return', 'verse_config', p_verse_id::text,
    'internal', v_cfg.config_revision, COALESCE(p_audit, '{}'::jsonb)
  );

  from_authority := 'legacy';
  to_authority   := 'canonical';
  revision       := v_cfg.config_revision;
  RETURN NEXT;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 3. Grants (D-022/D-033): service_role only; no PUBLIC/anon/authenticated execute
-- ─────────────────────────────────────────────────────────────────────
DO $$
DECLARE
  sigs text[] := ARRAY[
    'apply_verse_authority_fallback(bigint,bigint,bigint,jsonb,jsonb,integer,text,jsonb)',
    'apply_verse_return_to_canonical(bigint,bigint,bigint,jsonb,integer,text,jsonb)'
  ];
  s text;
  r text;
BEGIN
  FOREACH s IN ARRAY sigs LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM PUBLIC', s);
    FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
      EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM %I', s, r);
    END LOOP;
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role', s);
  END LOOP;
END $$;

COMMIT;

-- PostgREST schema cache reload so the new RPC signatures are visible.
NOTIFY pgrst, 'reload schema';
