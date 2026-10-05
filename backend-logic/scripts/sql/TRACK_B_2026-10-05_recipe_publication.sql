-- Phase 8B Main S2.B: atomic Showcase metadata publication and facet filtering.
-- Lead applies after clone rehearsal. No row rewrite, grant change or new table.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE definition text; before_text text; after_text text;
BEGIN
  SELECT pg_get_functiondef('public.mutate_showcase_work_v1(bigint,bigint,bigint,timestamp with time zone,text,text,text,jsonb)'::regprocedure) INTO definition;
  before_text := $before$ELSIF p_operation = 'edit' AND v_keys <> ARRAY['showcase','visibility']::text[] THEN$before$;
  after_text := $after$ELSIF p_operation = 'edit' AND v_keys <> ARRAY['showcase','visibility']::text[]
    AND v_keys <> ARRAY['moderationGate','showcase','visibility']::text[] THEN$after$;
  IF strpos(definition, chr(13) || chr(10)) > 0 THEN
    before_text := replace(before_text, chr(10), chr(13) || chr(10));
    after_text := replace(after_text, chr(10), chr(13) || chr(10));
  END IF;
  IF strpos(definition, after_text) > 0 THEN NULL;
  ELSIF strpos(definition, before_text) > 0 THEN
    definition := replace(definition, before_text, after_text);
  ELSE RAISE EXCEPTION 'Unexpected recipe publication function definition'; END IF;
  before_text := $before$  v_next_showcase := v_showcase;$before$;
  after_text := $after$  -- Publication metadata must be committed with the edited prose.
  IF p_patch ? 'moderationGate' AND jsonb_typeof(p_patch->'moderationGate') NOT IN ('object', 'null') THEN
    RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  v_next_showcase := v_showcase;$after$;
  IF strpos(definition, chr(13) || chr(10)) > 0 THEN
    before_text := replace(before_text, chr(10), chr(13) || chr(10));
    after_text := replace(after_text, chr(10), chr(13) || chr(10));
  END IF;
  IF strpos(definition, after_text) > 0 THEN NULL;
  ELSIF strpos(definition, before_text) > 0 THEN
    definition := replace(definition, before_text, after_text);
  ELSE RAISE EXCEPTION 'Unexpected recipe publication function definition'; END IF;
  before_text := $before$  UPDATE public.rora_posts
     SET metadata = v_next_metadata,$before$;
  after_text := $after$  IF p_operation = 'edit' AND p_patch ? 'moderationGate' THEN
    IF p_patch->'moderationGate' = 'null'::jsonb THEN
      v_next_metadata := v_next_metadata - 'moderationGate';
    ELSE
      v_next_metadata := jsonb_set(v_next_metadata, '{moderationGate}', p_patch->'moderationGate', true);
    END IF;
  END IF;
  UPDATE public.rora_posts
     SET metadata = v_next_metadata,$after$;
  IF strpos(definition, chr(13) || chr(10)) > 0 THEN
    before_text := replace(before_text, chr(10), chr(13) || chr(10));
    after_text := replace(after_text, chr(10), chr(13) || chr(10));
  END IF;
  IF strpos(definition, after_text) > 0 THEN NULL;
  ELSIF strpos(definition, before_text) > 0 THEN
    definition := replace(definition, before_text, after_text);
  ELSE RAISE EXCEPTION 'Unexpected recipe publication function definition'; END IF;
  -- rora_posts.updated_at is timestamp without time zone; RPC results are timestamptz.
  definition := replace(definition, 'false, v_post.updated_at, NULL::jsonb', 'false, v_post.updated_at::timestamptz, NULL::jsonb');
  EXECUTE definition;
  SELECT pg_get_functiondef('public.showcase_wall_summary_v1(bigint,text)'::regprocedure) INTO definition;
  before_text := $before$       AND p.visibility = ANY (s.visibilities)$before$;
  after_text := $after$       AND p.visibility = ANY (s.visibilities)
       -- Held metadata must not leak through Series facets or Featured ids.
       AND NOT EXISTS (SELECT 1 FROM public.moderation_subject_state m
         WHERE m.subject_type = 'post' AND m.subject_id = p.id::text
           AND (m.visibility_state <> 'visible' OR m.decision_state = 'pending_review'))$after$;
  IF strpos(definition, chr(13) || chr(10)) > 0 THEN
    before_text := replace(before_text, chr(10), chr(13) || chr(10));
    after_text := replace(after_text, chr(10), chr(13) || chr(10));
  END IF;
  IF strpos(definition, after_text) > 0 THEN NULL;
  ELSIF strpos(definition, before_text) > 0 THEN
    definition := replace(definition, before_text, after_text);
  ELSE RAISE EXCEPTION 'Unexpected recipe publication function definition'; END IF;
  EXECUTE definition;
END;
$migration$;
NOTIFY pgrst, 'reload schema';
COMMIT;
