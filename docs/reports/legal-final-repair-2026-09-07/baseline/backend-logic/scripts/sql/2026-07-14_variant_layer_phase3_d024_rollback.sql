-- =====================================================================
-- Variant Layer — Phase 3 CP-B — D-024 current-rule rollback wrapper
-- =====================================================================
--
-- Replaces historical-effective-hash rollback (recon: D-024 CONTRADICTED). The
-- Node service now loads the target revision's configured INTENT, re-validates
-- it under CURRENT L0, resolves it under CURRENT L1 (a FRESH effective hash),
-- and compiles a FRESH validated runtime projection with the real numeric Verse
-- ID — then passes those fresh values here. This wrapper verifies target
-- FIDELITY (the config being committed is the target's stored intent, by hash)
-- and delegates to the shared committer `variant_config_apply_core`, which
-- atomically commits a new monotonic `migration` revision with `rollback_of`
-- set, stamps the fresh projection, and preserves append-only history. The
-- historical effective hash is preserved ONLY as audit metadata in impact.
--
-- ADDITIVE + evolutionary: only the `apply_verse_config_rollback` signature
-- changes (adds fresh config/hash/effective + projection params). The shared
-- core, the mutation/init wrappers, triggers, RLS, and privileges are unchanged.
-- Idempotent (DROP IF EXISTS + CREATE OR REPLACE) and re-runnable.
--
-- Errors reuse the existing SQLSTATEs: VL014 invalid rollback target,
-- VL015 hash mismatch (target fidelity), plus every guard already enforced by
-- the shared core (VL001 CAS, VL002 authority, VL003 idempotency, VL009 rate,
-- VL010 not-found, VL016 effective-hash malformed).

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- ── Replace the rollback wrapper with the evolved D-024 signature ────
-- Old signature (pre-D-024): reused the target's stored after_effective_hash and
-- passed NULL projection.
DROP FUNCTION IF EXISTS public.apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb);
-- New signature (in case of a partial prior run of this migration).
DROP FUNCTION IF EXISTS public.apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,jsonb,text,text,text,text,jsonb,text,jsonb,jsonb,integer);

CREATE OR REPLACE FUNCTION apply_verse_config_rollback(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_target_revision         bigint,
  p_after_config            jsonb,
  p_after_config_hash       text,
  p_effective_hash          text,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_impact                  jsonb,
  p_idempotency_fingerprint text,
  p_events                  jsonb,
  p_compiled_payload        jsonb,
  p_payload_version         integer
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_target public.verse_config_revisions%ROWTYPE;
BEGIN
  -- (1) Load the target revision's configured intent (verse-scoped).
  SELECT r.* INTO v_target
    FROM public.verse_config_revisions r
    WHERE r.verse_id = p_verse_id AND r.revision = p_target_revision
    LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid rollback target' USING ERRCODE = 'VL014';
  END IF;

  -- (2) D-024 FIDELITY: the config the service is committing MUST be the target's
  --     stored configured intent (verified by config hash). This prevents a
  --     service/client from committing an arbitrary config under the guise of a
  --     rollback. The shared core independently re-verifies
  --     variant_config_hash(p_after_config) = p_after_config_hash, so together
  --     p_after_config is byte-equivalent (by canonical hash) to the target.
  IF v_target.after_config_hash IS DISTINCT FROM p_after_config_hash THEN
    RAISE EXCEPTION 'rollback target config hash mismatch' USING ERRCODE = 'VL015';
  END IF;

  -- (3) Delegate to the shared committer. mutation_class 'migration' + rollback_of
  --     records a rollback; the FRESH effective hash + projection the service
  --     derived under current rules are what get committed and stamped.
  RETURN QUERY SELECT * FROM public.variant_config_apply_core(
    p_verse_id, p_expected_revision, p_actor_type, p_actor_id, 'migration',
    jsonb_build_object('rollbackTo', p_target_revision),
    p_after_config, p_after_config_hash, p_effective_hash,
    ARRAY['']::text[], p_impact, p_side_effect_class, p_idempotency_key,
    p_idempotency_fingerprint, p_target_revision, p_events,
    p_compiled_payload, p_payload_version);
END;
$$;

-- ── Grants (D-022/D-033): service_role only; no client/PUBLIC execute ─
DO $$
DECLARE
  roll_sig text := 'apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,jsonb,text,text,text,text,jsonb,text,jsonb,jsonb,integer)';
  r        text;
BEGIN
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', roll_sig);
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', roll_sig, r);
  END LOOP;
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', roll_sig);
END $$;

COMMIT;

-- PostgREST schema cache reload so the evolved RPC signature is visible.
NOTIFY pgrst, 'reload schema';
