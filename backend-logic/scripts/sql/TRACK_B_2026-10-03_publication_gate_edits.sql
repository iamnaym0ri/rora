-- THE PUBLICATION GATE, FOR AN EDIT — a held edit is held from the instant it
-- is written (Phase 8B follow-up, 2026-10-03)
--
-- WRITTEN AND REHEARSED, NOT APPLIED TO PRODUCTION. Rehearsed twice-applied,
-- rolled back and re-applied on a fresh clone of the production schema by
-- tests/publicationGateEdits.pgproof.mjs.
--
-- ─── THE GAP THIS CLOSES ────────────────────────────────────────────────────
--
-- The gate (publicationGate.js) runs before a post is created, and
-- rora_post_publication_hold_v1 materialises its hold in the same transaction
-- as the INSERT. Nothing ran on an edit. An approved post could be updated into
-- review-required text, a replacement picture or a link to unscreened bytes and
-- stay public; after a moderator's approval the worker skipped the post
-- entirely, so media added later was never screened.
--
-- The backend now screens an edit before writing it (publicationEditGate.js)
-- and carries the verdict in `metadata.moderationGate`, exactly as a create
-- does. This file makes that block take effect atomically with the UPDATE that
-- carries it, and decides what an edit may do to the state already recorded:
--
--   no state row          → held (soft_hidden + pending_review), as on insert.
--   visible               → held. Whatever approved the previous revision —
--                           the worker, an automated baseline, a moderator's
--                           clear or restore — approved THAT revision, not this
--                           one. The approval is kept in metadata as
--                           `supersededApproval` (and in the audit trail); it
--                           no longer counts as the subject's decision.
--   a pending gate hold   → still held, re-bound to the new revision so the
--                           worker can release it after a clean, complete scan
--                           of the content actually stored. A hold that needs a
--                           person (text hits, a gate error, anything the
--                           worker cannot release) keeps its old binding, so an
--                           edit cannot turn a human review into an automatic
--                           one; the new reason codes are merged in.
--   anything else         → unchanged. Removed, quarantined, a person's hide or
--                           any other hold stays exactly as it is: an edit never
--                           releases hidden content.
--
-- An edit whose block requires media screening also re-arms one existing job
-- for the post when none is pending, because every job scans the current whole
-- post and the unique (subject, url) key would otherwise leave a text-only edit
-- of a picture post with nothing to wake the scan.
--
-- A post whose block did not change (a pin, a visibility change, an edit the
-- gate approved, any write path that never learned about the gate) is
-- untouched, so applying this before the code that writes edit blocks changes
-- nothing. The code requires it: deploy this first.
--
-- `mutate_reader_work_v1` is replaced so a Reader work edit can carry the same
-- block in the same write. Its definition is production's (md5
-- afca3c9dfa3bb0990f7489833596edeb, read-only 2026-10-03) with three additions,
-- marked below; every other byte of behaviour is unchanged and a patch without
-- the new key is processed exactly as before.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_publication_gate_edits.sql
-- Roll back with the matching .rollback.sql.

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- ─── 1. Could the worker release this block after a clean, complete scan? ───
-- Mirrors the preconditions of release_publication_hold() in
-- embed-worker/rora_embed_worker.py, and is stricter where they are loose:
-- reason codes count as present unless absent, null or an empty array.
CREATE OR REPLACE FUNCTION public.rora_publication_gate_auto_releasable_v1(p_gate jsonb)
  RETURNS boolean
  LANGUAGE sql IMMUTABLE
  SET search_path TO 'public'
AS $function$
  SELECT COALESCE(
        jsonb_typeof(p_gate) = 'object'
    AND p_gate->'hold' = 'true'::jsonb
    AND (p_gate->'reasonCodes' IS NULL OR p_gate->'reasonCodes' IN ('null'::jsonb, '[]'::jsonb))
    AND (p_gate->>'operationalError') IS DISTINCT FROM 'gate_error'
    AND p_gate->>'holdReason' IN ('uncertain_result', 'provider_unavailable', 'unsupported_format')
    AND p_gate->'checks'->'policy'->'active' = 'true'::jsonb
    AND p_gate->'checks'->'hardPolicy'->'ran' = 'true'::jsonb
    AND jsonb_typeof(p_gate->'checks'->'text') = 'object'
    AND (p_gate->'checks'->'text') ? 'enabled'
    AND COALESCE(p_gate->'checks'->'text'->'hits', '0'::jsonb) = '0'::jsonb
    AND p_gate->'checks'->'media'->'required' = 'true'::jsonb,
    false)
$function$;

REVOKE ALL ON FUNCTION public.rora_publication_gate_auto_releasable_v1(jsonb) FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.rora_publication_gate_auto_releasable_v1(jsonb) IS
  'True when the embed worker could release this publication-gate block after a clean, complete scan of the bound revision (Phase 8B edit gate).';

-- ─── 2. Materialise an edit's hold in the same transaction as the edit ──────
CREATE OR REPLACE FUNCTION public.rora_post_publication_edit_hold_v1()
  RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_gate jsonb := NEW.metadata->'moderationGate';
  v_state public.moderation_subject_state%ROWTYPE;
  v_codes jsonb;
  v_now timestamptz := clock_timestamp();
BEGIN
  -- The insert trigger's fail-closed reading of `hold`: absent, false or null
  -- is no hold; any other value holds.
  IF NEW.metadata IS NULL
     OR v_gate IS NULL
     OR v_gate->'hold' IS NULL
     OR v_gate->'hold' = 'false'::jsonb
     OR v_gate->'hold' = 'null'::jsonb THEN
    RETURN NULL;
  END IF;
  -- Only a block this write introduced. (The trigger's WHEN clause already
  -- says so; repeated here so the function is safe on its own.)
  IF OLD.metadata->'moderationGate' IS NOT DISTINCT FROM v_gate THEN
    RETURN NULL;
  END IF;

  v_codes := CASE WHEN jsonb_typeof(v_gate->'reasonCodes') = 'array' THEN v_gate->'reasonCodes' ELSE '[]'::jsonb END;

  SELECT * INTO v_state
    FROM public.moderation_subject_state
   WHERE subject_type = 'post' AND subject_id = NEW.id::text
   FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.moderation_subject_state (
      subject_type, subject_id, origin_architecture, verse_type,
      owner_user_id, owner_subaccount_id,
      visibility_state, decision_state, reason_codes, metadata
    ) VALUES (
      'post', NEW.id::text,
      CASE WHEN NEW.verse_type IS NULL THEN 'main' ELSE 'verse' END,
      NEW.verse_type, NEW.user_id, NEW.verse_subaccount_id,
      'soft_hidden', 'pending_review', v_codes,
      jsonb_build_object('publicationGate', v_gate, 'editHeldAt', to_jsonb(v_now))
    )
    ON CONFLICT (subject_type, subject_id) DO NOTHING;
    IF NOT FOUND THEN
      -- A state row appeared between the read and the insert: decide against it.
      SELECT * INTO v_state
        FROM public.moderation_subject_state
       WHERE subject_type = 'post' AND subject_id = NEW.id::text
       FOR UPDATE;
    END IF;
  END IF;

  IF v_state.id IS NOT NULL THEN
    IF v_state.visibility_state = 'visible' THEN
      -- An approval of the previous revision does not approve this one.
      UPDATE public.moderation_subject_state
         SET visibility_state = 'soft_hidden',
             decision_state = 'pending_review',
             reason_codes = v_codes,
             actioned_by = NULL,
             metadata = (COALESCE(metadata, '{}'::jsonb) - 'humanClearedAt' - 'humanClearedBy')
               || jsonb_build_object('publicationGate', v_gate, 'editHeldAt', to_jsonb(v_now))
               || CASE
                    WHEN v_state.actioned_by IS NOT NULL OR COALESCE(v_state.metadata, '{}'::jsonb) ? 'humanClearedAt'
                    THEN jsonb_build_object('supersededApproval', jsonb_strip_nulls(jsonb_build_object(
                      'actionedBy', v_state.actioned_by,
                      'humanClearedAt', v_state.metadata->'humanClearedAt',
                      'humanClearedBy', v_state.metadata->'humanClearedBy',
                      'decisionState', v_state.decision_state,
                      'supersededAt', to_jsonb(v_now))))
                    ELSE '{}'::jsonb
                  END,
             updated_at = now()
       WHERE id = v_state.id;
    ELSIF v_state.visibility_state = 'soft_hidden'
          AND v_state.decision_state = 'pending_review'
          AND v_state.actioned_by IS NULL
          AND jsonb_typeof(v_state.metadata->'publicationGate') = 'object' THEN
      IF public.rora_publication_gate_auto_releasable_v1(v_state.metadata->'publicationGate') THEN
        -- Re-bind the pending hold to the revision actually stored.
        UPDATE public.moderation_subject_state
           SET reason_codes = v_codes,
               metadata = metadata || jsonb_build_object('publicationGate', v_gate, 'editHeldAt', to_jsonb(v_now)),
               updated_at = now()
         WHERE id = v_state.id;
      ELSE
        -- A person must look: keep the binding the worker cannot release.
        UPDATE public.moderation_subject_state
           SET reason_codes = (
                 SELECT COALESCE(jsonb_agg(DISTINCT code), '[]'::jsonb)
                   FROM jsonb_array_elements(
                     CASE WHEN jsonb_typeof(reason_codes) = 'array' THEN reason_codes ELSE '[]'::jsonb END || v_codes
                   ) AS code),
               metadata = metadata || jsonb_build_object('editHeldAt', to_jsonb(v_now)),
               updated_at = now()
         WHERE id = v_state.id;
      END IF;
    END IF;
    -- Anything else is left exactly as it is: an edit never releases.
  END IF;

  -- Wake one whole-post rescan when the block says media must be screened.
  IF v_gate->'checks'->'media'->'required' = 'true'::jsonb THEN
    UPDATE public.moderation_media_jobs
       SET status = 'pending', attempts = 0, claimed_by = NULL, claimed_at = NULL,
           available_at = now(), last_error = NULL, result = NULL, updated_at = now()
     WHERE id = (SELECT j.id FROM public.moderation_media_jobs j
                  WHERE j.subject_type = 'post' AND j.subject_id = NEW.id::text
                  ORDER BY j.id DESC LIMIT 1)
       AND NOT EXISTS (SELECT 1 FROM public.moderation_media_jobs p
                        WHERE p.subject_type = 'post' AND p.subject_id = NEW.id::text AND p.status = 'pending');
  END IF;

  RETURN NULL;
END
$function$;

REVOKE ALL ON FUNCTION public.rora_post_publication_edit_hold_v1() FROM PUBLIC, anon, authenticated;

COMMENT ON FUNCTION public.rora_post_publication_edit_hold_v1() IS
  'Materialises a publication-gate hold written by an edit in the same transaction as the edit; an approval of the previous revision does not carry over, and an edit never releases hidden content (Phase 8B edit gate).';

DROP TRIGGER IF EXISTS rora_posts_publication_edit_hold ON public.rora_posts;
CREATE TRIGGER rora_posts_publication_edit_hold
  AFTER UPDATE ON public.rora_posts
  FOR EACH ROW
  WHEN (NEW.metadata->'moderationGate' IS DISTINCT FROM OLD.metadata->'moderationGate')
  EXECUTE FUNCTION public.rora_post_publication_edit_hold_v1();

-- ─── 3. A Reader work edit carries its gate block in the same write ─────────
-- Production's definition plus: `moderationGate` accepted as an optional edit
-- key; its type checked with the other edit fields; stored (or removed) in the
-- same metadata write as the body.
CREATE OR REPLACE FUNCTION public.mutate_reader_work_v1(p_verse_id bigint, p_work_id bigint, p_actor_user_id bigint, p_expected_updated_at timestamp with time zone, p_idempotency_key text, p_fingerprint text, p_operation text, p_patch jsonb)
 RETURNS TABLE(outcome text, replayed boolean, current_updated_at timestamp with time zone, work jsonb, audit_id bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_verse public.verses%ROWTYPE;
  v_post public.rora_posts%ROWTYPE;
  v_membership public.verse_memberships%ROWTYPE;
  v_instance public.verse_recipe_instances%ROWTYPE;
  v_reader jsonb;
  v_next_reader jsonb;
  v_next_metadata jsonb;
  v_patch_reader jsonb;
  v_next_body text;
  v_next_visibility text;
  v_now timestamptz;
  v_audit_id bigint;
  v_prior_audit public.verse_audit_events%ROWTYPE;
  v_result jsonb;
  v_resource_text text;
  v_resource_id uuid;
  v_keys text[];
BEGIN
  IF p_verse_id IS NULL OR p_verse_id <= 0
     OR p_work_id IS NULL OR p_work_id <= 0
     OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR p_expected_updated_at IS NULL
     OR p_idempotency_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     OR p_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_operation NOT IN ('edit', 'feature', 'archive', 'restore')
     OR jsonb_typeof(COALESCE(p_patch, '{}'::jsonb)) IS DISTINCT FROM 'object'
  THEN
    RETURN QUERY SELECT 'invalid_request', false, NULL::timestamptz, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_verse
    FROM public.verses
   WHERE verse_id = p_verse_id
     AND owner_user_id = p_actor_user_id
     AND COALESCE(is_predefined, false) = false;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_membership
    FROM public.verse_memberships
   WHERE verse_id = p_verse_id
     AND user_id = p_actor_user_id
     AND status = 'active';
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'forbidden', false, NULL::timestamptz, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_instance
    FROM public.verse_recipe_instances
   WHERE verse_id = p_verse_id
     AND status = 'active'
     AND archetype_key = 'editorial_journal'
     AND recipe_key = 'reader';
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  -- The post row is the serialization coordinate. Work and Verse predicates
  -- share the lookup, so a guessed cross-Verse id is indistinguishable from a
  -- missing id.
  SELECT * INTO v_post
    FROM public.rora_posts
   WHERE id = p_work_id
     AND verse_id = p_verse_id::text
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  v_reader := CASE
    WHEN jsonb_typeof(v_post.metadata) = 'object'
      AND jsonb_typeof(v_post.metadata->'reader') = 'object'
    THEN v_post.metadata->'reader'
    ELSE NULL
  END;
  IF v_reader IS NULL OR v_reader->>'kind' IS DISTINCT FROM 'work' THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  -- Replay precedes CAS: a response may have been lost after commit.
  SELECT * INTO v_prior_audit
    FROM public.verse_audit_events
   WHERE verse_id = p_verse_id
     AND actor_user_id = p_actor_user_id
     AND entity_type = 'reader_work'
     AND entity_id = p_work_id::text
     AND metadata->>'idempotencyKey' = p_idempotency_key
   ORDER BY id DESC
   LIMIT 1;
  IF FOUND THEN
    IF v_prior_audit.metadata->>'fingerprint' IS DISTINCT FROM p_fingerprint THEN
      RETURN QUERY SELECT 'idempotency_mismatch', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT 'accepted', true,
      (v_prior_audit.metadata->'result'->>'updatedAt')::timestamptz,
      v_prior_audit.metadata->'result', v_prior_audit.id::bigint;
    RETURN;
  END IF;

  IF v_post.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN QUERY SELECT 'stale_write', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  SELECT COALESCE(array_agg(key ORDER BY key), ARRAY[]::text[]) INTO v_keys
    FROM jsonb_object_keys(COALESCE(p_patch, '{}'::jsonb)) AS key;
  IF p_operation = 'feature' AND v_keys <> ARRAY['featured']::text[] THEN
    RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
    RETURN;
  ELSIF p_operation = 'edit' AND v_keys <> ARRAY['body','reader','visibility']::text[]
        AND v_keys <> ARRAY['body','moderationGate','reader','visibility']::text[] THEN
    RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
    RETURN;
  ELSIF p_operation IN ('archive', 'restore') AND cardinality(v_keys) <> 0 THEN
    RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  v_next_reader := v_reader;
  v_next_metadata := v_post.metadata;
  v_next_body := v_post.text_content;
  v_next_visibility := v_post.visibility;

  IF p_operation = 'feature' THEN
    IF v_reader ? 'archivedAt' THEN
      RETURN QUERY SELECT 'lifecycle_conflict', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    IF jsonb_typeof(p_patch->'featured') <> 'boolean' THEN
      RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    -- Exactly one semantic coordinate changes; all sibling bytes are retained.
    v_next_reader := jsonb_set(v_reader, '{featured}', p_patch->'featured', true);
  ELSIF p_operation = 'edit' THEN
    v_patch_reader := p_patch->'reader';
    IF jsonb_typeof(v_patch_reader) <> 'object'
       OR jsonb_typeof(p_patch->'body') <> 'string'
       OR jsonb_typeof(p_patch->'visibility') <> 'string'
       OR p_patch->>'visibility' NOT IN ('public', 'followers', 'private', 'members', 'owner_only')
       OR v_patch_reader->>'kind' IS DISTINCT FROM 'work'
       OR COALESCE(length(btrim(v_patch_reader->>'title')), 0) = 0
       -- The publication gate's decision about the edited body, from the
       -- backend: an object is the block to store, null removes a stale one.
       OR (p_patch ? 'moderationGate' AND jsonb_typeof(p_patch->'moderationGate') NOT IN ('object', 'null'))
    THEN
      RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    -- Lifecycle and published timestamp are server-owned; an edit cannot
    -- publish, restore, or rewrite history incidentally.
    v_next_reader := (v_patch_reader - 'archivedAt' - 'publishedAt')
      || jsonb_build_object('publishedAt', v_reader->'publishedAt');
    IF v_reader ? 'archivedAt' THEN
      v_next_reader := v_next_reader || jsonb_build_object('archivedAt', v_reader->'archivedAt');
    END IF;
    v_next_body := p_patch->>'body';
    v_next_visibility := p_patch->>'visibility';
  ELSIF p_operation = 'archive' THEN
    IF v_reader ? 'archivedAt' THEN
      RETURN QUERY SELECT 'lifecycle_conflict', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    v_next_reader := jsonb_set(
      jsonb_set(v_reader, '{featured}', 'false'::jsonb, true),
      '{archivedAt}', to_jsonb(clock_timestamp()), true
    );
  ELSE
    IF NOT (v_reader ? 'archivedAt') THEN
      RETURN QUERY SELECT 'lifecycle_conflict', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    IF COALESCE(length(btrim(v_reader->>'title')), 0) = 0
       OR v_post.visibility NOT IN ('public', 'followers', 'private', 'members', 'owner_only')
    THEN
      RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    v_next_reader := (v_reader - 'archivedAt') || jsonb_build_object('featured', false);
  END IF;

  -- Edit and restore both revalidate every attached Resource against current
  -- same-Verse, active, moderation-clean truth inside this transaction.
  IF p_operation IN ('edit', 'restore') THEN
    FOR v_resource_text IN
      SELECT value FROM jsonb_array_elements_text(COALESCE(v_next_reader->'resourceIds', '[]'::jsonb))
    LOOP
      IF v_resource_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
        RETURN;
      END IF;
      v_resource_id := v_resource_text::uuid;
      PERFORM 1 FROM public.verse_resources
       WHERE id = v_resource_id AND verse_id = p_verse_id
         AND status = 'active' AND moderation_status = 'clean';
      IF NOT FOUND THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
        RETURN;
      END IF;
    END LOOP;
    v_resource_text := NULLIF(v_next_reader->>'coverResourceId', '');
    IF v_resource_text IS NOT NULL THEN
      IF v_resource_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
        RETURN;
      END IF;
      v_resource_id := v_resource_text::uuid;
      PERFORM 1 FROM public.verse_resources
       WHERE id = v_resource_id AND verse_id = p_verse_id
         AND status = 'active' AND moderation_status = 'clean';
      IF NOT FOUND THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, NULL::bigint;
        RETURN;
      END IF;
    END IF;
  END IF;

  v_next_metadata := jsonb_set(v_post.metadata, '{reader}', v_next_reader, false);
  -- A screened edit carries the gate's block in the same write as the body it
  -- describes; rora_post_publication_edit_hold_v1 materialises a hold from it
  -- in this transaction. Without the key the stored block is left as it is.
  IF p_operation = 'edit' AND p_patch ? 'moderationGate' THEN
    v_next_metadata := CASE
      WHEN jsonb_typeof(p_patch->'moderationGate') = 'object'
        THEN jsonb_set(v_next_metadata, '{moderationGate}', p_patch->'moderationGate', true)
      ELSE v_next_metadata - 'moderationGate'
    END;
  END IF;
  v_now := clock_timestamp();
  UPDATE public.rora_posts
     SET metadata = v_next_metadata,
         text_content = v_next_body,
         visibility = v_next_visibility,
         updated_at = v_now
   WHERE id = p_work_id AND verse_id = p_verse_id::text;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reader work coordinate disappeared'; END IF;

  v_result := jsonb_build_object(
    'id', p_work_id::text,
    'reader', v_next_reader,
    'body', v_next_body,
    'visibility', v_next_visibility,
    'updatedAt', v_now
  );
  INSERT INTO public.verse_audit_events(
    verse_id, actor_user_id, event_type, entity_type, entity_id, summary, metadata
  ) VALUES (
    p_verse_id, p_actor_user_id, 'reader.work.' || p_operation,
    'reader_work', p_work_id::text, 'Reader work ' || p_operation,
    jsonb_build_object(
      'operation', p_operation,
      'idempotencyKey', p_idempotency_key,
      'fingerprint', p_fingerprint,
      'result', v_result
    )
  ) RETURNING id::bigint INTO v_audit_id;

  RETURN QUERY SELECT 'accepted', false, v_now, v_result, v_audit_id;
END;
$function$;

COMMIT;
