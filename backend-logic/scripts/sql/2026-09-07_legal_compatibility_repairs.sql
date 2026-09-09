-- Compatible amendment to NEW preparation RPCs; no legacy entry point changed.
BEGIN;
ALTER TABLE public.owned_media_objects ADD COLUMN IF NOT EXISTS legacy_urls text[] NOT NULL DEFAULT '{}';
-- Exact references only. Folder strings are not read/audience authority.
CREATE OR REPLACE FUNCTION public.media_value_references_v1(p_value jsonb,p_object public.owned_media_objects)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE node jsonb; v text;
BEGIN
 IF p_value IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(p_value)='string' THEN
  v:=split_part(p_value#>>'{}','?',1);
  RETURN v=ANY(p_object.legacy_urls) OR v='/media/owned/'||p_object.id::text
   OR v ~ ('^https?://[^/?#]+/media/owned/'||p_object.id::text||'$');
 ELSIF jsonb_typeof(p_value)='array' THEN
  FOR node IN SELECT value FROM jsonb_array_elements(p_value) LOOP
   IF media_value_references_v1(node,p_object) THEN RETURN true; END IF;
  END LOOP;
 ELSIF jsonb_typeof(p_value)='object' THEN
  IF coalesce(p_value->>'storageBucket',p_value->>'storage_bucket','rora-media')=p_object.bucket
   AND p_object.object_key IN (p_value->>'storageObjectKey',p_value->>'storage_object_key',p_value->>'storagePath',p_value->>'objectKey') THEN RETURN true; END IF;
  FOR node IN SELECT value FROM jsonb_each(p_value) LOOP
   IF media_value_references_v1(node,p_object) THEN RETURN true; END IF;
  END LOOP;
 END IF;
 RETURN false;
END $$;
REVOKE ALL ON FUNCTION public.media_value_references_v1(jsonb,public.owned_media_objects) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.media_verse_is_available_v1(p_verse bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM verses v WHERE v.verse_id=p_verse AND v.status='active' AND (v.is_predefined OR NOT account_is_hidden(v.owner_user_id))
  AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='verse' AND st.subject_id=v.verse_id::text AND st.visibility_state<>'visible'));
$$;
REVOKE ALL ON FUNCTION public.media_verse_is_available_v1(bigint) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.list_account_legacy_media_v1(p_request bigint,p_token uuid,p_after text DEFAULT NULL)
RETURNS TABLE(id text,storage_bucket text,storage_object_key text) LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint;
BEGIN
 SELECT cleanup_user_id INTO uid FROM account_deletion_requests WHERE account_deletion_requests.id=p_request AND claim_token=p_token AND status='purging';
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 RETURN QUERY WITH objects AS (
 SELECT 'resource:'||r.id::text cursor,r.storage_bucket bucket,r.storage_object_key object_key FROM verse_resources r
 WHERE r.created_by_user_id=uid OR EXISTS(SELECT 1 FROM verse_sub_accounts a WHERE a.id=r.created_by_subaccount_id AND a.user_id=uid)
 UNION ALL SELECT 'channel_attachment:'||c.id::text,c.storage_bucket,c.storage_object_key FROM channel_hub_attachment_stages c WHERE c.actor_user_id=uid)
 SELECT cursor,bucket,object_key FROM objects WHERE p_after IS NULL OR cursor>p_after ORDER BY cursor LIMIT 500;
END $$;
REVOKE ALL ON FUNCTION public.list_account_legacy_media_v1(bigint,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.list_account_legacy_media_v1(bigint,uuid,text) TO service_role;
CREATE OR REPLACE FUNCTION public.record_removed_media_v1(p_request bigint,p_token uuid,p_bucket text,p_key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint;
BEGIN
 SELECT cleanup_user_id INTO uid FROM account_deletion_requests WHERE id=p_request AND claim_token=p_token AND status='purging' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 IF NOT EXISTS(SELECT 1 FROM owned_media_objects WHERE owner_user_id=uid AND bucket=p_bucket AND object_key=p_key)
 AND NOT EXISTS(SELECT 1 FROM verse_resources r WHERE (r.created_by_user_id=uid OR EXISTS(SELECT 1 FROM verse_sub_accounts a WHERE a.id=r.created_by_subaccount_id AND a.user_id=uid)) AND r.storage_bucket=p_bucket AND r.storage_object_key=p_key)
 AND NOT EXISTS(SELECT 1 FROM channel_hub_attachment_stages WHERE actor_user_id=uid AND storage_bucket=p_bucket AND storage_object_key=p_key)
 THEN RAISE EXCEPTION 'media_outside_cleanup_claim'; END IF;
 INSERT INTO media_erasure_ledger(bucket,object_key,request_id) VALUES(p_bucket,p_key,p_request) ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.record_removed_media_v1(bigint,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_removed_media_v1(bigint,uuid,text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.correct_queued_eligibility_closure_v1(
 p_user_id bigint,p_birth_date date,p_reference uuid,p_case_ref text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r account_deletion_requests%ROWTYPE; a rora%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:'||p_user_id,0));
 SELECT * INTO a FROM rora WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND OR NOT a.eligibility_review_required OR a.eligibility_review_reference IS DISTINCT FROM p_reference THEN RETURN false; END IF;
 SELECT * INTO r FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging') FOR UPDATE;
 IF NOT FOUND OR r.status<>'pending' OR NOT r.forced OR r.reason_code NOT IN ('confirmed_under_13','confirmed_under_16')
  OR p_case_ref IS NULL OR r.plan_snapshot->>'caseReference' IS DISTINCT FROM p_case_ref THEN RETURN false; END IF;
 -- Mark cancelled inside this transaction so the standard, date-validating
 -- correction can run. Any error below rolls the entire operation back.
 UPDATE account_deletion_requests SET status='cancelled',cancelled_at=clock_timestamp(),claim_token=NULL,lease_until=NULL WHERE id=r.id;
 IF NOT review_account_birthday_v1(p_user_id,p_birth_date,p_reference) THEN RAISE EXCEPTION 'correction_not_applied'; END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 WITH restored AS (
  UPDATE verses v SET status=d.prior_status FROM verse_dormancy_records d
  WHERE d.deletion_request_id=r.id AND d.resolved_at IS NULL AND NOT d.independently_changed
   AND v.verse_id=d.verse_id AND v.owner_user_id=p_user_id AND NOT v.is_predefined AND v.status='archived'
   AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='verse' AND s.subject_id=v.verse_id::text AND s.visibility_state<>'visible')
  RETURNING v.verse_id
 ) INSERT INTO account_lifecycle_notices(request_id,verse_id,recipient_id,event)
 SELECT DISTINCT r.id,v.verse_id,m.user_id,'reopened' FROM restored v JOIN verse_memberships m ON m.verse_id=v.verse_id
 WHERE m.user_id<>p_user_id AND m.status<>'inactive' ON CONFLICT DO NOTHING;
 UPDATE verse_dormancy_records SET resolved_at=clock_timestamp(),resolution='deletion_cancelled'
 WHERE deletion_request_id=r.id AND resolved_at IS NULL;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.correct_queued_eligibility_closure_v1(bigint,date,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.correct_queued_eligibility_closure_v1(bigint,date,uuid,text) TO service_role;

COMMIT;
