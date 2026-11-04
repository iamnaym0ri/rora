-- Roll worker back FIRST. Lock before reverting decision authority; preserve
-- every message, result, outbox and provider proof. No row mutation or DROP.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.media_admissions, public.moderation_media_jobs,
 public.media_upload_stages, public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;
DO $patch$ DECLARE d text:=pg_get_functiondef('public.media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)'::regprocedure); BEGIN
  IF md5(d)='d1dbb3a6b8e85b31aa82f01fb7d25b6b' THEN RETURN; END IF;
  IF md5(d)<>'4ee89f889e6ce5206cb58a08a8a2e3ac' THEN RAISE EXCEPTION 'W10 mixed function drift: media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)'; END IF;
  d:=replace(d,$old$IF cardinality(public.media_safety_provider_required_v1(a,r)) = 0 THEN$old$,$new$IF cardinality(a.required_capabilities) = 0 THEN$new$);
  d:=replace(d,$old$FOREACH cap IN ARRAY public.media_safety_provider_required_v1(a,r) LOOP$old$,$new$FOREACH cap IN ARRAY a.required_capabilities LOOP$new$);
  d:=replace(d,$old$    IF released->>'outcome'='assessment_incomplete'
       AND NOT public.media_safety_provider_result_valid_v1(a,r) THEN
      -- Proof changed during this transaction: roll back the assessment and job,
      -- allowing the existing worker finalizer to retry instead of stranding it.
      RAISE EXCEPTION USING ERRCODE='RMS03', MESSAGE='provider_proof_unavailable';
    END IF;
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),$old$,$new$    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),$new$);
  d:=replace(d,$old$  IF NOT public.media_safety_provider_result_valid_v1(a,r) THEN
    RETURN jsonb_build_object('outcome','stale','reason','provider_proof_unavailable','admissionId',a.id);
  END IF;
  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;$old$,$new$  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;$new$);
  IF md5(d)<>'d1dbb3a6b8e85b31aa82f01fb7d25b6b' THEN RAISE EXCEPTION 'W10 mixed patch mismatch'; END IF;
  EXECUTE d; END $patch$;

DO $patch$ DECLARE d text:=pg_get_functiondef('public.media_safety_assessment_releasable_v1(media_admissions)'::regprocedure); BEGIN
  IF md5(d)='a3b72826c2862708cc4f92c8fd214900' THEN RETURN; END IF;
  IF md5(d)<>'a79a09b50c031d8e403b0bf0fa59e5d9' THEN RAISE EXCEPTION 'W10 mixed function drift: media_safety_assessment_releasable_v1(media_admissions)'; END IF;
  d:=replace(d,$old$unnest(public.media_safety_provider_required_v1(p_admission,p_admission.assessment))$old$,$new$unnest(p_admission.required_capabilities)$new$);
  d:=replace(d,$old$    AND public.media_safety_provider_result_valid_v1(p_admission,p_admission.assessment)
    AND cardinality(public.media_safety_provider_required_v1(p_admission,p_admission.assessment)) > 0$old$,$new$    AND cardinality(p_admission.required_capabilities) > 0$new$);
  IF md5(d)<>'a3b72826c2862708cc4f92c8fd214900' THEN RAISE EXCEPTION 'W10 mixed patch mismatch'; END IF;
  EXECUTE d; END $patch$;

CREATE OR REPLACE FUNCTION public.media_safety_provider_objects_v1(p_id uuid,p_revision text)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$ SELECT '[]'::jsonb $$;
-- Retain unused helper signatures/ACL, so rollback loses no record or dependency.
COMMIT;
