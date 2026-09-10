BEGIN;
CREATE FUNCTION public.prune_media_support_records_v1() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 DELETE FROM copyright_media_holds h USING (SELECT case_reference,bucket,object_key FROM copyright_media_holds WHERE expires_at<=clock_timestamp() ORDER BY expires_at LIMIT 50) due
 WHERE h.case_reference=due.case_reference AND h.bucket=due.bucket AND h.object_key=due.object_key;
 -- Never expire an active delivery restriction: that would silently restore it.
 DELETE FROM copyright_use_restrictions c USING (SELECT case_reference,source_table,source_id,object_scope FROM copyright_use_restrictions WHERE NOT active AND updated_at<clock_timestamp()-interval '90 days' ORDER BY updated_at LIMIT 50) due
 WHERE c.case_reference=due.case_reference AND c.source_table=due.source_table AND c.source_id=due.source_id AND c.object_scope=due.object_scope;
 DELETE FROM media_upload_stages s USING (SELECT id FROM media_upload_stages st WHERE created_at<clock_timestamp()-interval '30 days'
  AND NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=st.bucket AND name=st.object_key)
  AND NOT EXISTS(SELECT 1 FROM media_storage_references WHERE bucket=st.bucket AND object_key=st.object_key AND active)
  ORDER BY created_at LIMIT 50) due WHERE s.id=due.id;
END $$;
CREATE FUNCTION public.review_copyright_evidence_v1(p_case text,p_actor uuid,p_assessment text,p_review_at timestamptz,p_until timestamptz) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE count integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN RAISE EXCEPTION 'copyright_operator_required'; END IF;
 IF length(btrim(p_assessment)) NOT BETWEEN 1 AND 300 OR p_assessment ~ E'[\\n\\r]' OR p_until IS NULL OR p_review_at IS NULL
 OR p_until>clock_timestamp()+interval '90 days' OR p_review_at>p_until
 OR (p_until>clock_timestamp() AND p_review_at<=clock_timestamp()) THEN RAISE EXCEPTION 'bounded_evidence_review_required'; END IF;
 UPDATE copyright_media_holds SET assessment_ref=p_assessment,review_at=p_review_at,expires_at=p_until WHERE case_reference=p_case;
 GET DIAGNOSTICS count=ROW_COUNT;
 IF count=0 THEN RAISE EXCEPTION 'copyright_evidence_hold_not_found'; END IF;
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT id,tier,'copyright_evidence_review','platform',p_case,jsonb_build_object('assessmentRef',p_assessment,'reviewAt',p_review_at,'expiresAt',p_until,'objects',count) FROM privileged_accounts WHERE id=p_actor;
 RETURN count;
END $$;
REVOKE ALL ON FUNCTION prune_media_support_records_v1(),review_copyright_evidence_v1(text,uuid,text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION prune_media_support_records_v1(),review_copyright_evidence_v1(text,uuid,text,timestamptz,timestamptz) TO service_role;
COMMIT;
