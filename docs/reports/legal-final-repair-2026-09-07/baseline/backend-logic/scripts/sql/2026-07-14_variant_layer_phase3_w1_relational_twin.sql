-- =====================================================================
-- Variant Layer — Phase 3 CP-B — Gate E: W-1 relational-twin atomicity
-- =====================================================================
--
-- Recon P1 (§8 W-1): the CANONICAL owner-config branch stamps verse_configs +
-- verses.compiled_payload atomically but did NOT mirror a slug/privacy change
-- onto the relational routing/access columns `verses.slug` / `verses.visibility`
-- (the LEGACY branch does). A canonical slug/privacy patch could therefore
-- diverge the compiled/config state from the relational columns.
--
-- This migration closes that gap by evolving ONLY the public wrapper
-- `apply_verse_config_mutation` (LANGUAGE sql -> plpgsql) so it can also carry
-- two OPTIONAL relational-twin parameters. When present (a W-1 owner patch that
-- touched a relational-twin control — slug or privacy), the wrapper delegates to
-- the shared committer `variant_config_apply_core` FIRST (config + effective +
-- projection + revision + events, all atomic) and THEN, in the SAME transaction,
-- mirrors the relational columns. On idempotent replay the relational UPDATE is
-- SKIPPED (the committer returns replayed=true and never re-commits). A slug
-- collision (verses.slug UNIQUE) rolls the ENTIRE mutation back and surfaces a
-- typed VL020 (slug_taken) — never a partial commit.
--
-- Design notes:
--   - The shared core, the init/rollback wrappers, triggers, RLS, and every
--     other privilege are UNCHANGED. Only the mutation wrapper signature grows
--     by two trailing text params (p_relational_slug, p_relational_visibility).
--   - The relational sync is scoped to the mutation (W-1) path on purpose. init
--     (W-2 birth) already writes slug/visibility at creation; rollback (D-024)
--     restores configured intent and is covered separately. The Node service
--     passes the twins ONLY when the owner patch actually changed slug/privacy.
--   - The builder_config freeze trigger (VL018) only rejects builder_config
--     changes on canonical verses; a slug/visibility UPDATE is allowed.
--   - ADDITIVE + evolutionary + idempotent (DROP IF EXISTS + CREATE OR REPLACE).
--
-- Applied to production at Gate O (NOT during Gate G development).

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

-- ── New reserved SQLSTATE: VL020 slug_taken (relational-twin collision) ──
-- (No DDL needed — SQLSTATEs are string literals raised by RAISE. Recorded here
--  and mirrored in configCoreErrors.js.)

-- ── Replace the mutation wrapper with the relational-twin-aware signature ──
-- Old signature (18 args, LANGUAGE sql).
DROP FUNCTION IF EXISTS public.apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer);
-- New signature (20 args), in case of a partial prior run of this migration.
DROP FUNCTION IF EXISTS public.apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer,text,text);

CREATE OR REPLACE FUNCTION apply_verse_config_mutation(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_mutation_class          text,
  p_patch                   jsonb,
  p_after_config            jsonb,
  p_after_config_hash       text,
  p_effective_hash          text,
  p_touched_paths           text[],
  p_impact                  jsonb,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_idempotency_fingerprint text,
  p_rollback_of             bigint,
  p_events                  jsonb,
  p_compiled_payload        jsonb,
  p_payload_version         integer,
  p_relational_slug         text DEFAULT NULL,
  p_relational_visibility   text DEFAULT NULL
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_rev      bigint;
  v_replayed boolean;
BEGIN
  -- (1) Delegate the canonical mutation to the shared committer. This performs
  --     idempotency lookup, lock, authority, CAS, hash verify, atomic config +
  --     effective + projection stamp, the revision row, and events. Its result
  --     (revision, replayed) is authoritative.
  SELECT c.revision, c.replayed
    INTO v_rev, v_replayed
    FROM public.variant_config_apply_core(
      p_verse_id, p_expected_revision, p_actor_type, p_actor_id, p_mutation_class,
      p_patch, p_after_config, p_after_config_hash, p_effective_hash, p_touched_paths,
      p_impact, p_side_effect_class, p_idempotency_key, p_idempotency_fingerprint,
      p_rollback_of, p_events, p_compiled_payload, p_payload_version) AS c;

  -- (2) Relational-twin mirror (Gate E). Only for a NEWLY committed mutation
  --     (never on replay) and only when a twin value was supplied. The columns
  --     are mirrored from server-derived values inside the same transaction, so
  --     routing/access columns can never diverge from the committed canonical
  --     config. A slug collision rolls the WHOLE mutation back as VL020.
  IF v_replayed IS NOT TRUE
     AND (p_relational_slug IS NOT NULL OR p_relational_visibility IS NOT NULL) THEN
    BEGIN
      UPDATE public.verses
         SET slug       = COALESCE(p_relational_slug, slug),
             visibility = COALESCE(p_relational_visibility, visibility)
       WHERE verse_id = p_verse_id;
    EXCEPTION WHEN unique_violation THEN
      RAISE EXCEPTION 'slug already taken' USING ERRCODE = 'VL020';
    END;
  END IF;

  revision := v_rev;
  replayed := v_replayed;
  RETURN NEXT;
END;
$$;

-- ── Grants (D-022/D-033): service_role only; no client/PUBLIC execute ─
DO $$
DECLARE
  mut_sig text := 'apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer,text,text)';
  r       text;
BEGIN
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC', mut_sig);
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', mut_sig, r);
  END LOOP;
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', mut_sig);
END $$;

COMMIT;

-- PostgREST schema cache reload so the evolved RPC signature is visible.
NOTIFY pgrst, 'reload schema';
