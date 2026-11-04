-- W-10 mixed DM attachments: the verified provider object skips classification;
-- every ordinary attachment retains its assessment. Sensitive decision authority.
-- Requires31/32. Owner combined grant only, before updated worker. No row rewrite.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.media_admissions, public.moderation_media_jobs,
 public.media_upload_stages, public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;

DO $$ BEGIN
 IF to_regprocedure('public.media_safety_provider_gif_only_v1(public.media_admissions)') IS NULL THEN
  RAISE EXCEPTION 'W10 migration32 prerequisite missing'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_provider_object_v1(p_owner bigint,o jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT EXISTS(SELECT 1 FROM public.provider_gif_clearances c
 JOIN public.media_upload_stages s ON s.id=c.stage_id
 JOIN public.owned_media_objects m ON m.id=s.object_id
 WHERE c.owner_user_id=p_owner AND s.owner_user_id=p_owner AND m.owner_user_id=p_owner
 AND m.deleted_at IS NULL AND s.object_id::text=o->>'objectId'
 AND s.bucket=o->>'bucket' AND s.object_key=o->>'objectKey'
 AND m.bucket=s.bucket AND m.object_key=s.object_key
 AND c.sha256=o->>'sha256' AND c.mime_type=o->>'mime' AND to_jsonb(c.size_bytes)=o->'bytes'
 AND o->>'class'='image' AND NOT(o ?| ARRAY['partOf','coveredByParts','partBucket','partKey'])
 AND public.provider_gif_clearance_v1(s.id,p_owner,c.sha256,c.matchers))
$$;

-- No URLs/flags supplied by the worker are authoritative: return canonical objects.
CREATE OR REPLACE FUNCTION public.media_safety_provider_objects_v1(p_id uuid,p_revision text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(jsonb_agg(o),'[]'::jsonb) FROM public.media_admissions a
 CROSS JOIN LATERAL jsonb_array_elements(a.objects) o
 WHERE a.id=p_id AND a.revision=p_revision AND a.subject_type IN ('main_dm_message','verse_dm_message')
 AND a.origin='api' AND a.state='checking' AND a.pending_target IS NULL
 AND a.hold_reason IS NULL AND a.human_decision IS NULL
 AND public.media_safety_provider_object_v1(a.owner_user_id,o)
$$;

CREATE OR REPLACE FUNCTION public.media_safety_object_identity_v1(o jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('objectId',o->'objectId','sha256',o->'sha256',
  'partOf',o->'partOf','coveredByParts',o->'coveredByParts')
$$;

-- Independently verify every claimed exemption and one-to-one object coverage.
-- No fabricated capability is accepted for a provider object. Rechecked at release.
CREATE OR REPLACE FUNCTION public.media_safety_provider_result_valid_v1(a public.media_admissions,r jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 WITH reported AS (SELECT o,public.media_safety_object_identity_v1(o) ident FROM jsonb_array_elements(
  CASE WHEN jsonb_typeof(r->'objects')='array' THEN r->'objects' ELSE '[]'::jsonb END) o),
 expected AS (SELECT o,public.media_safety_object_identity_v1(o) ident FROM jsonb_array_elements(a.objects) o)
 SELECT NOT EXISTS(SELECT 1 FROM reported WHERE o ? 'providerGifL1') OR coalesce(
  a.subject_type IN ('main_dm_message','verse_dm_message') AND a.origin='api'
  AND a.state IN ('checking','released') AND a.pending_target IS NULL
  AND a.hold_reason IS NULL AND a.human_decision IS NULL
  AND (SELECT count(*) FROM expected)=(SELECT count(*) FROM reported)
  AND NOT EXISTS(SELECT 1 FROM expected e WHERE (SELECT count(*) FROM reported q WHERE q.ident=e.ident)<>1)
  AND NOT EXISTS(SELECT 1 FROM reported q WHERE (SELECT count(*) FROM expected e WHERE e.ident=q.ident)<>1)
  AND NOT EXISTS(SELECT 1 FROM reported q WHERE q.o ? 'providerGifL1' AND (
    q.o->'providerGifL1' IS DISTINCT FROM 'true'::jsonb OR q.o->'capabilities' IS DISTINCT FROM '{}'::jsonb
    OR q.o->>'class' IS DISTINCT FROM 'image'
    OR NOT EXISTS(SELECT 1 FROM expected e WHERE e.ident=q.ident
       AND e.o->'mime'=q.o->'mime' AND e.o->'bytes'=q.o->'bytes'
       AND public.media_safety_provider_object_v1(a.owner_user_id,e.o)))),false)
$$;

-- Only the image requirements belonging exclusively to exempt images disappear.
-- Video, ordinary image/part and all other requirements remain unchanged.
CREATE OR REPLACE FUNCTION public.media_safety_provider_required_v1(a public.media_admissions,r jsonb)
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT ARRAY(SELECT cap FROM unnest(a.required_capabilities) cap WHERE NOT(
  cap IN ('suitability.image','child_safety.known_image')
  AND public.media_safety_provider_result_valid_v1(a,r)
  AND EXISTS(SELECT 1 FROM jsonb_array_elements(r->'objects') o WHERE o->'providerGifL1'='true'::jsonb)
  AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(a.objects) e
    WHERE e->>'class' IN ('image','animated_image') AND NOT EXISTS(
     SELECT 1 FROM jsonb_array_elements(r->'objects') o WHERE o->'providerGifL1'='true'::jsonb
     AND public.media_safety_object_identity_v1(e)=public.media_safety_object_identity_v1(o)))))
$$;
REVOKE ALL ON FUNCTION public.media_safety_provider_object_v1(bigint,jsonb),
 public.media_safety_provider_objects_v1(uuid,text),public.media_safety_object_identity_v1(jsonb),
 public.media_safety_provider_result_valid_v1(public.media_admissions,jsonb),
 public.media_safety_provider_required_v1(public.media_admissions,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_provider_objects_v1(uuid,text),
 public.media_safety_provider_result_valid_v1(public.media_admissions,jsonb),
 public.media_safety_provider_required_v1(public.media_admissions,jsonb) TO service_role,rora_media_worker;
-- BEGIN GENERATED PATCHES
DO $patch$ DECLARE d text:=pg_get_functiondef('public.media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)'::regprocedure); BEGIN
  IF md5(d)='4ee89f889e6ce5206cb58a08a8a2e3ac' THEN RETURN; END IF;
  IF md5(d)<>'d1dbb3a6b8e85b31aa82f01fb7d25b6b' THEN RAISE EXCEPTION 'W10 mixed function drift: media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)'; END IF;
  d:=replace(d,$old$  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;$old$,$new$  IF NOT public.media_safety_provider_result_valid_v1(a,r) THEN
    RETURN jsonb_build_object('outcome','stale','reason','provider_proof_unavailable','admissionId',a.id);
  END IF;
  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;$new$);
  d:=replace(d,$old$    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),$old$,$new$    IF released->>'outcome'='assessment_incomplete'
       AND NOT public.media_safety_provider_result_valid_v1(a,r) THEN
      -- Proof changed during this transaction: roll back the assessment and job,
      -- allowing the existing worker finalizer to retry instead of stranding it.
      RAISE EXCEPTION USING ERRCODE='RMS03', MESSAGE='provider_proof_unavailable';
    END IF;
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),$new$);
  d:=replace(d,$old$FOREACH cap IN ARRAY a.required_capabilities LOOP$old$,$new$FOREACH cap IN ARRAY public.media_safety_provider_required_v1(a,r) LOOP$new$);
  d:=replace(d,$old$IF cardinality(a.required_capabilities) = 0 THEN$old$,$new$IF cardinality(public.media_safety_provider_required_v1(a,r)) = 0 THEN$new$);
  IF md5(d)<>'4ee89f889e6ce5206cb58a08a8a2e3ac' THEN RAISE EXCEPTION 'W10 mixed patch mismatch'; END IF;
  EXECUTE d; END $patch$;

DO $patch$ DECLARE d text:=pg_get_functiondef('public.media_safety_assessment_releasable_v1(media_admissions)'::regprocedure); BEGIN
  IF md5(d)='a79a09b50c031d8e403b0bf0fa59e5d9' THEN RETURN; END IF;
  IF md5(d)<>'a3b72826c2862708cc4f92c8fd214900' THEN RAISE EXCEPTION 'W10 mixed function drift: media_safety_assessment_releasable_v1(media_admissions)'; END IF;
  d:=replace(d,$old$    AND cardinality(p_admission.required_capabilities) > 0$old$,$new$    AND public.media_safety_provider_result_valid_v1(p_admission,p_admission.assessment)
    AND cardinality(public.media_safety_provider_required_v1(p_admission,p_admission.assessment)) > 0$new$);
  d:=replace(d,$old$unnest(p_admission.required_capabilities)$old$,$new$unnest(public.media_safety_provider_required_v1(p_admission,p_admission.assessment))$new$);
  IF md5(d)<>'a79a09b50c031d8e403b0bf0fa59e5d9' THEN RAISE EXCEPTION 'W10 mixed patch mismatch'; END IF;
  EXECUTE d; END $patch$;
COMMIT;
