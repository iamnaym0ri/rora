-- =====================================================================
-- Variant Layer — Phase 3 delta: Resolver effective_hash, projection
-- coherence, builder_config write-guard, and event cursor-advance RPC
-- =====================================================================
--
-- Applies ON TOP of 2026-07-12_variant_layer_config_core.sql (+ the 2026-07-13
-- helper-privilege corrective). This is the Phase 3 delta ONLY — it must not be
-- folded back into the Phase 2 history. It is additive, idempotent, and
-- dormant: no verse is canonicalized here, and the write-guard only bites once
-- a verse_configs row with config_authority='canonical' exists (none at apply).
--
-- Phase 3 responsibilities delivered here (brief §12/§13/§20.1/§22.1):
--   1. effective_hash threaded through init + mutation + rollback, written
--      ATOMICALLY with the accepted config (D-018 rule 4; brief §7.3). Distinct
--      from config_hash; never client-overridable (service passes resolver output).
--   2. Co-transactional compiled-projection stamping (brief §7.5 form A): the
--      Node service compiles the candidate; the RPC persists verses.compiled_payload
--      + payload_version + a revision association in the SAME transaction, so a
--      canonical mutation never leaves a stale runtime projection. Because the
--      projection is written with the config's own new revision, a stale compile
--      cannot overwrite a newer one.
--   3. builder_config write-guard trigger: a raw UPDATE of verses.builder_config
--      is rejected when a canonical config row exists (typed error). Legacy /
--      pinned-legacy / predefined verses and compiled_payload updates are
--      unaffected. This is the final safety net (brief §15/§20.1).
--   4. advance_event_consumer_cursor RPC: the ONLY writer of event_consumer_cursors
--      (service_role has no DML). Monotonic, CAS/lease, rejects regression (§22.1).
--   5. D-022 isolation for every new/replaced internal function; exact-signature
--      grants recreated; Supabase default privileges modeled (DEV-5).
--
-- New typed error codes: VL016 effective_hash invalid/missing, VL017 stale
-- projection, VL018 builder_config frozen (canonical), VL019 cursor regression.

-- ─────────────────────────────────────────────────────────────────────
-- 0. Additive columns (idempotent)
-- ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.verse_configs
  ADD COLUMN IF NOT EXISTS compiled_config_revision bigint  NULL,
  ADD COLUMN IF NOT EXISTS compiled_payload_version integer NULL;

ALTER TABLE public.verse_config_revisions
  ADD COLUMN IF NOT EXISTS after_effective_hash text NULL;

-- effective_hash format + canonical-requires-effective enforcement. 0 rows now,
-- so this is safe to add without a repair pass (brief §12).
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'verse_configs_effective_hash_fmt'
  ) THEN
    ALTER TABLE public.verse_configs
      ADD CONSTRAINT verse_configs_effective_hash_fmt
      CHECK (effective_hash IS NULL OR length(effective_hash) = 64);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'verse_configs_canonical_requires_effective'
  ) THEN
    ALTER TABLE public.verse_configs
      ADD CONSTRAINT verse_configs_canonical_requires_effective
      CHECK (config_authority <> 'canonical' OR effective_hash IS NOT NULL);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'verse_config_revisions_eff_hash_fmt'
  ) THEN
    ALTER TABLE public.verse_config_revisions
      ADD CONSTRAINT verse_config_revisions_eff_hash_fmt
      CHECK (after_effective_hash IS NULL OR length(after_effective_hash) = 64);
  END IF;
END $$;

-- Index that the drift/poller consumers use (config_authority scan, cursor lookup
-- is already the PK). Idempotent.
CREATE INDEX IF NOT EXISTS verse_configs_authority_idx
  ON public.verse_configs (config_authority);

-- ─────────────────────────────────────────────────────────────────────
-- 1. Replace the internal core with the effective_hash + projection signature
-- ─────────────────────────────────────────────────────────────────────
-- Drop the Phase-2 signatures first (arity changes -> new overloads otherwise).
DROP FUNCTION IF EXISTS public.variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb);

CREATE OR REPLACE FUNCTION variant_config_apply_core(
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
  p_payload_version         integer
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_existing      public.verse_config_revisions%ROWTYPE;
  v_cfg           public.verse_configs%ROWTYPE;
  v_recent        integer;
  v_new_rev       bigint;
  v_computed_hash text;
  v_recipe_key    text;
  ev              jsonb;
BEGIN
  IF p_actor_type NOT IN ('owner','administrator','moderator','system') THEN
    RAISE EXCEPTION 'invalid actor_type' USING ERRCODE = 'VL004';
  END IF;
  IF p_mutation_class NOT IN ('instant','previewed','transactional','approval_required','migration') THEN
    RAISE EXCEPTION 'invalid mutation_class' USING ERRCODE = 'VL007';
  END IF;
  IF p_side_effect_class NOT IN ('none','compensable','irreversible') THEN
    RAISE EXCEPTION 'invalid side_effect_class' USING ERRCODE = 'VL008';
  END IF;
  -- effective_hash is REQUIRED and must be a 64-hex sha256 (server-derived from
  -- Resolver v1; never client-overridable — the wrapper is the only caller).
  IF p_effective_hash IS NULL OR length(p_effective_hash) <> 64 THEN
    RAISE EXCEPTION 'effective_hash missing or malformed' USING ERRCODE = 'VL016';
  END IF;

  -- (1) IDEMPOTENCY LOOKUP FIRST (D-019 rule 5).
  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing
      FROM public.verse_config_revisions
      WHERE verse_id = p_verse_id AND idempotency_key = p_idempotency_key
      LIMIT 1;
    IF FOUND THEN
      IF v_existing.idempotency_fingerprint IS DISTINCT FROM p_idempotency_fingerprint
         OR v_existing.actor_type IS DISTINCT FROM p_actor_type
         OR v_existing.actor_id  IS DISTINCT FROM p_actor_id THEN
        RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = 'VL003';
      END IF;
      revision := v_existing.revision;
      replayed := true;
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  -- (2) Lock + read.
  SELECT * INTO v_cfg FROM public.verse_configs WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse config not found' USING ERRCODE = 'VL010';
  END IF;

  -- (3) Authority.
  IF v_cfg.config_authority <> 'canonical' THEN
    RAISE EXCEPTION 'authority violation' USING ERRCODE = 'VL002';
  END IF;

  -- (4) Rate backstop.
  SELECT count(*) INTO v_recent
    FROM public.verse_config_revisions
    WHERE verse_id = p_verse_id AND created_at > now() - interval '1 minute';
  IF v_recent >= public.variant_config_rate_backstop_per_minute() THEN
    RAISE EXCEPTION 'rate limited' USING ERRCODE = 'VL009';
  END IF;

  -- (5) CAS.
  IF p_expected_revision <> v_cfg.config_revision THEN
    RAISE EXCEPTION 'stale revision' USING ERRCODE = 'VL001';
  END IF;

  -- (6) Verify after-config hash in DB.
  v_computed_hash := public.variant_config_hash(p_after_config);
  IF v_computed_hash <> p_after_config_hash THEN
    RAISE EXCEPTION 'after_config_hash mismatch' USING ERRCODE = 'VL015';
  END IF;

  -- (7) Identity immutability outside migration.
  IF p_mutation_class <> 'migration'
     AND (p_after_config -> 'identity') IS DISTINCT FROM (v_cfg.config -> 'identity') THEN
    RAISE EXCEPTION 'identity change requires migration class' USING ERRCODE = 'VL004';
  END IF;

  -- (8) rollback_of validity.
  IF p_rollback_of IS NOT NULL THEN
    PERFORM 1 FROM public.verse_config_revisions r
      WHERE r.verse_id = p_verse_id AND r.revision = p_rollback_of;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'invalid rollback target' USING ERRCODE = 'VL014';
    END IF;
  END IF;

  v_new_rev    := v_cfg.config_revision + 1;
  v_recipe_key := p_after_config #>> '{identity,recipeKey}';

  -- (9) Update canonical config + effective_hash ATOMICALLY. Optionally stamp the
  --     compiled projection association (the projection itself is written to
  --     verses below in the same transaction).
  UPDATE public.verse_configs
    SET config                   = p_after_config,
        config_hash              = p_after_config_hash,
        effective_hash           = p_effective_hash,
        config_revision          = v_new_rev,
        schema_version           = (p_after_config ->> 'schemaVersion')::int,
        compiled_config_revision = CASE WHEN p_compiled_payload IS NOT NULL THEN v_new_rev ELSE compiled_config_revision END,
        compiled_payload_version = CASE WHEN p_compiled_payload IS NOT NULL THEN p_payload_version ELSE compiled_payload_version END,
        updated_by               = p_actor_id,
        updated_at               = now()
    WHERE verse_id = p_verse_id;

  -- (9b) Co-transactional runtime projection (brief §7.5/§13). Writing here with
  --      the config's own new revision means a stale compile cannot land.
  IF p_compiled_payload IS NOT NULL THEN
    UPDATE public.verses
      SET compiled_payload = p_compiled_payload,
          payload_version  = COALESCE(p_payload_version, payload_version)
      WHERE verse_id = p_verse_id;
  END IF;

  -- (10) Immutable revision row (records after_effective_hash too).
  INSERT INTO public.verse_config_revisions (
    verse_id, revision, parent_revision, actor_type, actor_id, mutation_class,
    touched_paths, patch, before_config, after_config, before_config_hash,
    after_config_hash, after_effective_hash, impact, side_effect_class, rollback_of,
    idempotency_key, idempotency_fingerprint
  ) VALUES (
    p_verse_id, v_new_rev, v_cfg.config_revision, p_actor_type, p_actor_id, p_mutation_class,
    COALESCE(p_touched_paths, '{}'), COALESCE(p_patch, '{}'::jsonb),
    v_cfg.config, p_after_config, v_cfg.config_hash,
    p_after_config_hash, p_effective_hash, p_impact, p_side_effect_class, p_rollback_of,
    p_idempotency_key, p_idempotency_fingerprint
  );

  -- (11) Events — verse_id + config_revision transaction-assigned (D-019 rule 14).
  IF p_events IS NOT NULL AND jsonb_typeof(p_events) = 'array' THEN
    FOR ev IN SELECT * FROM jsonb_array_elements(p_events) LOOP
      INSERT INTO public.verse_events (
        event_version, verse_id, recipe_key, actor_type, actor_id,
        event_type, subject_type, subject_id, privacy_class, config_revision, payload
      ) VALUES (
        1, p_verse_id, v_recipe_key, p_actor_type, p_actor_id,
        ev ->> 'eventType', ev ->> 'subjectType', ev ->> 'subjectId',
        COALESCE(ev ->> 'privacyClass', 'internal'), v_new_rev,
        COALESCE(ev -> 'payload', '{}'::jsonb)
      );
    END LOOP;
  END IF;

  revision := v_new_rev;
  replayed := false;
  RETURN NEXT;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 2. Public wrapper: apply_verse_config_mutation (evolved signature)
-- ─────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text[],jsonb,text,text,text,bigint,jsonb);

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
  p_payload_version         integer
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
  SELECT * FROM public.variant_config_apply_core(
    p_verse_id, p_expected_revision, p_actor_type, p_actor_id, p_mutation_class,
    p_patch, p_after_config, p_after_config_hash, p_effective_hash, p_touched_paths,
    p_impact, p_side_effect_class, p_idempotency_key, p_idempotency_fingerprint,
    p_rollback_of, p_events, p_compiled_payload, p_payload_version);
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 3. Public wrapper: apply_verse_config_rollback (signature UNCHANGED)
--    Reuses the target revision's stored after_effective_hash (the restored
--    effective state); projection is refreshed by recompute-on-read / a later
--    stamp, so no new params are needed.
-- ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION apply_verse_config_rollback(
  p_verse_id                bigint,
  p_expected_revision       bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_target_revision         bigint,
  p_side_effect_class       text,
  p_idempotency_key         text,
  p_impact                  jsonb,
  p_idempotency_fingerprint text,
  p_events                  jsonb
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_target public.verse_config_revisions%ROWTYPE;
  v_eff    text;
BEGIN
  SELECT r.* INTO v_target
    FROM public.verse_config_revisions r
    WHERE r.verse_id = p_verse_id AND r.revision = p_target_revision
    LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid rollback target' USING ERRCODE = 'VL014';
  END IF;

  -- The restored effective state == the target's effective state. Genesis rows
  -- may predate after_effective_hash; recompute is unnecessary because such a
  -- row can only exist if effective_hash was written (Phase 3 canonical rows).
  v_eff := v_target.after_effective_hash;
  IF v_eff IS NULL THEN
    RAISE EXCEPTION 'rollback target has no effective hash' USING ERRCODE = 'VL016';
  END IF;

  RETURN QUERY SELECT * FROM public.variant_config_apply_core(
    p_verse_id, p_expected_revision, p_actor_type, p_actor_id, 'transactional',
    jsonb_build_object('rollbackTo', p_target_revision),
    v_target.after_config, v_target.after_config_hash, v_eff,
    ARRAY['']::text[], p_impact, p_side_effect_class, p_idempotency_key,
    p_idempotency_fingerprint, p_target_revision, p_events, NULL::jsonb, NULL::integer);
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 4. Public: apply_verse_config_init (evolved signature)
-- ─────────────────────────────────────────────────────────────────────
DROP FUNCTION IF EXISTS public.apply_verse_config_init(bigint,text,bigint,jsonb,text,jsonb,text,text,jsonb);

CREATE OR REPLACE FUNCTION apply_verse_config_init(
  p_verse_id                bigint,
  p_actor_type              text,
  p_actor_id                bigint,
  p_config                  jsonb,
  p_config_hash             text,
  p_effective_hash          text,
  p_impact                  jsonb,
  p_idempotency_key         text,
  p_idempotency_fingerprint text,
  p_events                  jsonb,
  p_expected_builder_config jsonb,
  p_compiled_payload        jsonb,
  p_payload_version         integer
)
RETURNS TABLE (revision bigint, replayed boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_verse         public.verses%ROWTYPE;
  v_existing_rev  public.verse_config_revisions%ROWTYPE;
  v_computed_hash text;
  v_recipe_key    text;
  ev              jsonb;
BEGIN
  v_recipe_key := p_config #>> '{identity,recipeKey}';
  IF v_recipe_key IS NULL OR length(trim(v_recipe_key)) = 0 THEN
    RAISE EXCEPTION 'missing recipe identity' USING ERRCODE = 'VL013';
  END IF;
  IF p_effective_hash IS NULL OR length(p_effective_hash) <> 64 THEN
    RAISE EXCEPTION 'effective_hash missing or malformed' USING ERRCODE = 'VL016';
  END IF;

  -- Verse must exist + not predefined (locked so the stale-source check + freeze
  -- are race-safe against a concurrent W-1 legacy write, brief §19.2).
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'verse not found' USING ERRCODE = 'VL010';
  END IF;
  IF v_verse.is_predefined IS TRUE OR v_verse.owner_user_id IS NULL THEN
    RAISE EXCEPTION 'predefined verses are not allowed' USING ERRCODE = 'VL012';
  END IF;

  -- Expected-legacy-source guard (brief §19.2): the builder_config must still be
  -- EXACTLY the source that shadow parity translated. Exact jsonb equality under
  -- the FOR UPDATE lock makes this race-safe against a concurrent legacy write.
  IF p_expected_builder_config IS NOT NULL
     AND v_verse.builder_config IS DISTINCT FROM p_expected_builder_config THEN
    RAISE EXCEPTION 'legacy source changed since shadow parity (stale_legacy_source)'
      USING ERRCODE = 'VL017';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT * INTO v_existing_rev
      FROM public.verse_config_revisions
      WHERE verse_id = p_verse_id AND idempotency_key = p_idempotency_key
      LIMIT 1;
    IF FOUND THEN
      IF v_existing_rev.idempotency_fingerprint IS DISTINCT FROM p_idempotency_fingerprint
         OR v_existing_rev.actor_type IS DISTINCT FROM p_actor_type
         OR v_existing_rev.actor_id  IS DISTINCT FROM p_actor_id THEN
        RAISE EXCEPTION 'idempotency conflict' USING ERRCODE = 'VL003';
      END IF;
      revision := v_existing_rev.revision;
      replayed := true;
      RETURN NEXT;
      RETURN;
    END IF;
  END IF;

  PERFORM 1 FROM public.verse_configs WHERE verse_id = p_verse_id;
  IF FOUND THEN
    RAISE EXCEPTION 'verse already initialized' USING ERRCODE = 'VL011';
  END IF;

  v_computed_hash := public.variant_config_hash(p_config);
  IF v_computed_hash <> p_config_hash THEN
    RAISE EXCEPTION 'config_hash mismatch' USING ERRCODE = 'VL015';
  END IF;

  INSERT INTO public.verse_configs (
    verse_id, schema_version, config, config_revision, config_hash,
    effective_hash, config_authority, compiled_config_revision, compiled_payload_version,
    updated_by, updated_at
  ) VALUES (
    p_verse_id, (p_config ->> 'schemaVersion')::int, p_config, 1, p_config_hash,
    p_effective_hash, 'canonical',
    CASE WHEN p_compiled_payload IS NOT NULL THEN 1 ELSE NULL END,
    CASE WHEN p_compiled_payload IS NOT NULL THEN p_payload_version ELSE NULL END,
    p_actor_id, now()
  );

  IF p_compiled_payload IS NOT NULL THEN
    UPDATE public.verses
      SET compiled_payload = p_compiled_payload,
          payload_version  = COALESCE(p_payload_version, payload_version)
      WHERE verse_id = p_verse_id;
  END IF;

  INSERT INTO public.verse_config_revisions (
    verse_id, revision, parent_revision, actor_type, actor_id, mutation_class,
    touched_paths, patch, before_config, after_config, before_config_hash,
    after_config_hash, after_effective_hash, impact, side_effect_class, rollback_of,
    idempotency_key, idempotency_fingerprint
  ) VALUES (
    p_verse_id, 1, NULL, p_actor_type, p_actor_id, 'migration',
    ARRAY['']::text[], p_config, NULL, p_config, NULL,
    p_config_hash, p_effective_hash, p_impact, 'none', NULL,
    p_idempotency_key, p_idempotency_fingerprint
  );

  IF p_events IS NOT NULL AND jsonb_typeof(p_events) = 'array' THEN
    FOR ev IN SELECT * FROM jsonb_array_elements(p_events) LOOP
      INSERT INTO public.verse_events (
        event_version, verse_id, recipe_key, actor_type, actor_id,
        event_type, subject_type, subject_id, privacy_class, config_revision, payload
      ) VALUES (
        1, p_verse_id, v_recipe_key, p_actor_type, p_actor_id,
        ev ->> 'eventType', ev ->> 'subjectType', ev ->> 'subjectId',
        COALESCE(ev ->> 'privacyClass', 'internal'), 1,
        COALESCE(ev -> 'payload', '{}'::jsonb)
      );
    END LOOP;
  END IF;

  revision := 1;
  replayed := false;
  RETURN NEXT;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 5. builder_config write-guard trigger (brief §20.1)
-- ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION variant_config_guard_builder_config()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  -- Only a real change to builder_config on a CANONICAL verse is rejected.
  IF NEW.builder_config IS DISTINCT FROM OLD.builder_config THEN
    IF EXISTS (
      SELECT 1 FROM public.verse_configs
       WHERE verse_id = NEW.verse_id AND config_authority = 'canonical'
    ) THEN
      RAISE EXCEPTION 'builder_config is frozen for canonical verses (config authority = canonical)'
        USING ERRCODE = 'VL018';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS verses_builder_config_freeze ON public.verses;
CREATE TRIGGER verses_builder_config_freeze
  BEFORE UPDATE ON public.verses
  FOR EACH ROW
  EXECUTE FUNCTION variant_config_guard_builder_config();

-- ─────────────────────────────────────────────────────────────────────
-- 6. Event cursor-advance RPC (brief §22.1) — the ONLY writer of the cursor
--    table (service_role has SELECT-only). Monotonic; CAS/lease; rejects
--    regression.
-- ─────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION advance_event_consumer_cursor(
  p_consumer_name          text,
  p_expected_last_event_id bigint,
  p_new_last_event_id      bigint
)
RETURNS TABLE (last_event_id bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_cur public.event_consumer_cursors%ROWTYPE;
BEGIN
  IF p_consumer_name IS NULL OR length(trim(p_consumer_name)) = 0 THEN
    RAISE EXCEPTION 'consumer_name required' USING ERRCODE = 'VL019';
  END IF;
  IF p_new_last_event_id IS NULL OR p_new_last_event_id < 0 THEN
    RAISE EXCEPTION 'new_last_event_id invalid' USING ERRCODE = 'VL019';
  END IF;

  SELECT * INTO v_cur FROM public.event_consumer_cursors
    WHERE consumer_name = p_consumer_name FOR UPDATE;

  IF NOT FOUND THEN
    -- First advance: expected must be 0/NULL. Insert.
    IF p_expected_last_event_id IS NOT NULL AND p_expected_last_event_id <> 0 THEN
      RAISE EXCEPTION 'cursor CAS mismatch (no existing cursor)' USING ERRCODE = 'VL019';
    END IF;
    INSERT INTO public.event_consumer_cursors (consumer_name, last_event_id, updated_at)
      VALUES (p_consumer_name, p_new_last_event_id, now());
    last_event_id := p_new_last_event_id;
    RETURN NEXT;
    RETURN;
  END IF;

  -- CAS: expected must equal current.
  IF p_expected_last_event_id IS DISTINCT FROM v_cur.last_event_id THEN
    RAISE EXCEPTION 'cursor CAS mismatch' USING ERRCODE = 'VL019';
  END IF;
  -- Monotonic: cannot regress.
  IF p_new_last_event_id < v_cur.last_event_id THEN
    RAISE EXCEPTION 'cursor cannot regress' USING ERRCODE = 'VL019';
  END IF;

  UPDATE public.event_consumer_cursors
    SET last_event_id = p_new_last_event_id, updated_at = now()
    WHERE consumer_name = p_consumer_name;
  last_event_id := p_new_last_event_id;
  RETURN NEXT;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────
-- 7. Grants / revocations (D-022) — recreate exact-signature grants for the new
--    signatures; new internal fns granted to nobody; Supabase default privileges
--    modeled (DEV-5): strip the auto-granted per-role EXECUTE.
-- ─────────────────────────────────────────────────────────────────────
REVOKE ALL ON FUNCTION variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION variant_config_guard_builder_config() FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION apply_verse_config_init(bigint,text,bigint,jsonb,text,text,jsonb,text,text,jsonb,jsonb,jsonb,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION advance_event_consumer_cursor(text,bigint,bigint) FROM PUBLIC;

DO $$
DECLARE
  core_sig    text := 'variant_config_apply_core(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer)';
  mut_sig     text := 'apply_verse_config_mutation(bigint,bigint,text,bigint,text,jsonb,jsonb,text,text,text[],jsonb,text,text,text,bigint,jsonb,jsonb,integer)';
  init_sig    text := 'apply_verse_config_init(bigint,text,bigint,jsonb,text,text,jsonb,text,text,jsonb,jsonb,jsonb,integer)';
  roll_sig    text := 'apply_verse_config_rollback(bigint,bigint,text,bigint,bigint,text,text,jsonb,text,jsonb)';
  cursor_sig  text := 'advance_event_consumer_cursor(text,bigint,bigint)';
  guard_sig   text := 'variant_config_guard_builder_config()';
  r           text;
BEGIN
  FOREACH r IN ARRAY ARRAY['anon','authenticated'] LOOP
    -- Public wrappers: no client role may execute.
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', mut_sig, r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', init_sig, r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', roll_sig, r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', cursor_sig, r);
    -- Internal fns: nobody.
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', core_sig, r);
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM %I', guard_sig, r);
  END LOOP;

  -- service_role: the four approved wrappers (3 config RPCs + cursor RPC) only.
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', mut_sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', init_sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', roll_sig);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', cursor_sig);
  -- Internal core + guard trigger fn: not even service_role (D-022).
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM service_role', core_sig);
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM service_role', guard_sig);
END $$;

-- PostgREST schema cache reload so the evolved RPC signatures are visible.
NOTIFY pgrst, 'reload schema';
