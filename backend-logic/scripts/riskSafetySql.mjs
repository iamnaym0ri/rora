export const safetySql=String.raw`
CREATE TABLE public.safety_media_holds(case_reference text NOT NULL,bucket text NOT NULL,object_key text NOT NULL,assessment_ref text NOT NULL,report_reference text NOT NULL,reported_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,review_at timestamptz NOT NULL,PRIMARY KEY(case_reference,bucket,object_key),CHECK(expires_at>reported_at AND expires_at<=reported_at+interval '1 year'),CHECK(review_at<=expires_at));
ALTER TABLE public.safety_media_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.safety_media_holds FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.safety_media_holds TO service_role;
DO $patch$ DECLARE definition text; marker text:=' IF EXISTS(SELECT 1 FROM copyright_media_holds';
BEGIN
 definition:=pg_get_functiondef('public.begin_media_storage_removal_v1(text,text,text,text,uuid)'::regprocedure);
 IF position(marker IN definition)=0 THEN RAISE EXCEPTION 'media_hold_contract_drift'; END IF;
 definition:=replace(definition,marker,' IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION ''media_safety_evidence_hold''; END IF;'||chr(10)||marker);
 EXECUTE definition;
END $patch$;
CREATE FUNCTION public.preserve_safety_media_v1(p_case text,p_actor uuid,p_object uuid,p_assessment text,p_report text,p_reported timestamptz,p_review timestamptz) RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE o owned_media_objects; expiry timestamptz;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN RAISE EXCEPTION 'safety_operator_required'; END IF;
 IF p_case !~ '^RORA-[0-9a-f-]{36}$' OR length(btrim(p_assessment)) NOT BETWEEN 1 AND 300 OR length(btrim(p_report)) NOT BETWEEN 1 AND 300 OR p_reported IS NULL OR p_reported>clock_timestamp() OR p_review IS NULL OR p_review<=clock_timestamp() OR p_review>clock_timestamp()+interval '30 days' THEN RAISE EXCEPTION 'reviewed_actual_report_required'; END IF;
 expiry:=p_reported+interval '1 year';IF expiry<=clock_timestamp() THEN RAISE EXCEPTION 'report_preservation_period_elapsed'; END IF;
 SELECT * INTO o FROM owned_media_objects WHERE id=p_object AND deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'preservation_object_unavailable'; END IF;
 PERFORM touch_media_fence_v1(o.bucket,o.object_key);
 IF EXISTS(SELECT 1 FROM media_storage_fences WHERE bucket=o.bucket AND object_key=o.object_key AND state<>'live') THEN RAISE EXCEPTION 'preservation_object_removal_started'; END IF;
 INSERT INTO safety_media_holds VALUES(p_case,o.bucket,o.object_key,p_assessment,p_report,p_reported,expiry,least(p_review,expiry)) ON CONFLICT DO NOTHING;
 RETURN expiry;
END $$;
REVOKE ALL ON FUNCTION preserve_safety_media_v1(text,uuid,uuid,text,text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION preserve_safety_media_v1(text,uuid,uuid,text,text,timestamptz,timestamptz) TO service_role;
CREATE FUNCTION prune_safety_media_holds_v1() RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE n integer; BEGIN
 DELETE FROM safety_media_holds h USING(SELECT case_reference,bucket,object_key FROM safety_media_holds WHERE expires_at<=clock_timestamp() LIMIT 50) d WHERE (h.case_reference,h.bucket,h.object_key)=(d.case_reference,d.bucket,d.object_key);GET DIAGNOSTICS n=ROW_COUNT;RETURN n;END $$;
REVOKE ALL ON FUNCTION prune_safety_media_holds_v1() FROM PUBLIC,anon,authenticated;GRANT EXECUTE ON FUNCTION prune_safety_media_holds_v1() TO service_role;
`;
