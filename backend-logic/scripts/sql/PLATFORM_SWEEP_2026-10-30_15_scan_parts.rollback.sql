-- Rollback of PLATFORM-SWEEP 15 (scan parts): restores MEDIA_SAFETY 04's reviewed builder text exactly and
-- removes the part registry. Data: the registry holds transient scan metadata only (which stored part image
-- belongs to which upload); the part stages themselves stay and are removed by the normal 24-hour cleaner.
-- Admissions already built with parts keep their objects; their part images expire as usual, so an
-- unfinished one ends in human review (the worker cannot read an expired part: never a pass).
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
CREATE OR REPLACE FUNCTION public.media_safety_build_admission_v1(p_subject_type text, p_subject_id text, p_owner bigint,
  p_objects jsonb, p_unresolved integer, p_api jsonb, p_text_digest text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE api jsonb := CASE WHEN jsonb_typeof(p_api) = 'object' THEN p_api END;
  objects jsonb := '[]'::jsonb; o jsonb; a jsonb; classes text[]; required text[]; api_required text[];
  state text := 'checking'; reason text; revision text; policy uuid; mapping text;
BEGIN
  -- Database values are authoritative; the API fills only what the database lacks.
  FOR o IN SELECT e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_objects) = 'array' THEN p_objects ELSE '[]'::jsonb END) e LOOP
    SELECT x INTO a FROM jsonb_array_elements(CASE WHEN jsonb_typeof(api -> 'objects') = 'array' THEN api -> 'objects' ELSE '[]'::jsonb END) x
     WHERE (o ->> 'objectId' IS NOT NULL AND x ->> 'objectId' = o ->> 'objectId')
        OR (x ->> 'objectKey' IS NOT NULL AND x ->> 'objectKey' = o ->> 'objectKey')
     LIMIT 1;
    IF o ->> 'sha256' IS NULL AND a ->> 'sha256' ~ '^[0-9a-f]{64}$' THEN o := o || jsonb_build_object('sha256', a ->> 'sha256'); END IF;
    IF o ->> 'mime' IS NULL AND a ->> 'mime' IS NOT NULL THEN
      o := o || jsonb_build_object('mime', lower(a ->> 'mime'), 'class', public.media_safety_media_class_v1(a ->> 'mime'));
    END IF;
    IF o -> 'bytes' IS NULL OR o -> 'bytes' = 'null'::jsonb THEN
      IF jsonb_typeof(a -> 'bytes') = 'number' THEN o := o || jsonb_build_object('bytes', a -> 'bytes'); END IF;
    END IF;
    objects := objects || jsonb_build_array(o);
  END LOOP;
  SELECT coalesce(array_agg(DISTINCT e ->> 'class'), '{}') INTO classes FROM jsonb_array_elements(objects) e;
  required := public.media_safety_required_capabilities_v1(classes);
  SELECT coalesce(array_agg(DISTINCT c), '{}') INTO api_required
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(api -> 'requiredCapabilities') = 'array' THEN api -> 'requiredCapabilities' ELSE '[]'::jsonb END) c
   WHERE c IN ('suitability.image','suitability.video','child_safety.known_image','child_safety.known_video','child_safety.priority');
  SELECT coalesce(array_agg(DISTINCT c ORDER BY c), '{}') INTO required FROM unnest(required || api_required) c;

  IF coalesce(p_unresolved, 0) > 0 OR jsonb_array_length(objects) = 0 THEN
    state := 'awaiting_review'; reason := 'external_media_unverified';
  ELSIF EXISTS (SELECT 1 FROM unnest(classes) c WHERE c NOT IN ('image','video')) THEN
    state := 'awaiting_review'; reason := 'unsupported_media_class';
  ELSIF api ->> 'state' = 'awaiting_review' OR jsonb_typeof(api -> 'hold') = 'object' THEN
    state := 'awaiting_review';
    reason := left(coalesce(nullif(api ->> 'holdReason', ''), nullif(api -> 'hold' ->> 'reason', ''), 'awaiting_human_review'), 80);
  END IF;

  revision := CASE WHEN api ->> 'revision' ~ '^[0-9a-f]{64}$' THEN api ->> 'revision'
                   ELSE public.media_safety_revision_v1(objects, p_text_digest) END;
  IF api ->> 'policyVersionId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT p.id INTO policy FROM public.moderation_policy_versions p WHERE p.id = (api ->> 'policyVersionId')::uuid;
  END IF;
  mapping := left(coalesce(api ->> 'mappingVersion', api -> 'policy' ->> 'mappingVersion'), 80);

  RETURN jsonb_build_object('id', gen_random_uuid(), 'subject_type', p_subject_type, 'subject_id', p_subject_id,
    'revision', revision, 'owner_user_id', p_owner, 'state', state,
    'origin', CASE WHEN api IS NULL THEN 'db_default' ELSE 'api' END,
    'required_capabilities', to_jsonb(required), 'objects', objects, 'policy_version_id', policy,
    'mapping_version', mapping, 'hold_reason', reason);
END $$;

REVOKE ALL ON FUNCTION public.media_safety_build_admission_v1(text, text, bigint, jsonb, integer, jsonb, text) FROM PUBLIC, anon, authenticated;
DROP FUNCTION IF EXISTS public.media_safety_expand_parts_v1(jsonb, bigint);
DROP FUNCTION IF EXISTS public.register_media_scan_parts_v1(bigint, text, text, text, text, text, jsonb);
DROP TABLE IF EXISTS public.media_scan_parts;
DROP TABLE IF EXISTS public.media_scan_part_sets;
COMMIT;
