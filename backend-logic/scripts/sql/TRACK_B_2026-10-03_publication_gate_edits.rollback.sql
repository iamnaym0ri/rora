-- Rollback for TRACK_B_2026-10-03_publication_gate_edits.sql (Phase 8B follow-up).
--
-- Removes the edit-hold trigger and its two functions, and restores
-- public.mutate_reader_work_v1 to production's definition before the
-- migration: md5(pg_get_functiondef) afca3c9dfa3bb0990f7489833596edeb,
-- captured from the current-schema restore brought to production's state and
-- checked md5-identical to production (read-only, catalog only, 2026-10-03).
--
-- Production's function body was stored with CRLF line endings, and this
-- repository stores every text file with LF (.gitattributes). The body below is
-- that text with LF; the DO block restores the CRLF when it executes, so the
-- restored definition is byte-identical to production's (the rehearsal checks
-- the md5). CREATE OR REPLACE keeps the function's grants.
--
-- Holds the trigger already materialised stay: each is a real hold on content
-- the gate held, released by the worker or a person as any other. Roll back the
-- backend code first: the new code sends `moderationGate` in Reader edit
-- patches, which the restored function refuses as an invalid request.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_publication_gate_edits.rollback.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP TRIGGER IF EXISTS rora_posts_publication_edit_hold ON public.rora_posts;
DROP FUNCTION IF EXISTS public.rora_post_publication_edit_hold_v1();
DROP FUNCTION IF EXISTS public.rora_publication_gate_auto_releasable_v1(jsonb);

-- public.mutate_reader_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)
DO $rollback$
BEGIN
  EXECUTE $header$CREATE OR REPLACE FUNCTION public.mutate_reader_work_v1(p_verse_id bigint, p_work_id bigint, p_actor_user_id bigint, p_expected_updated_at timestamp with time zone, p_idempotency_key text, p_fingerprint text, p_operation text, p_patch jsonb)
 RETURNS TABLE(outcome text, replayed boolean, current_updated_at timestamp with time zone, work jsonb, audit_id bigint)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
$header$
    || 'AS ' || quote_literal(replace($body$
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
  ELSIF p_operation = 'edit' AND v_keys <> ARRAY['body','reader','visibility']::text[] THEN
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
$body$, E'\n', E'\r\n'));
END
$rollback$;

COMMIT;
