-- Read-only capture of the live public.record_deletion_verification_v1, 24 Nov 2026 (md5 of pg_get_functiondef 560ca418ff5e568fad7af78956e5cef0).
CREATE OR REPLACE FUNCTION public.record_deletion_verification_v1(p_actor uuid, p_request bigint, p_revision bigint, p_action text, p_category text DEFAULT NULL::text, p_count integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v account_deletion_verifications; at timestamptz:=clock_timestamp();
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('admin','root'))
 THEN RAISE EXCEPTION 'deletion_verification_not_authorized'; END IF;
 SELECT * INTO v FROM account_deletion_verifications WHERE request_id=p_request AND completed_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN
  -- A legitimate later discovery may reopen a case after its 90-day closed
  -- evidence expired. Serialize on the retained request, never on an account.
  IF p_action IS DISTINCT FROM 'copies_found' OR p_revision IS DISTINCT FROM 0 THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
  PERFORM 1 FROM account_deletion_requests WHERE id=p_request AND status='purged' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
  IF EXISTS(SELECT 1 FROM account_deletion_verifications WHERE request_id=p_request) THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
  INSERT INTO account_deletion_verifications(request_id,completed_at,inventory)
   SELECT id,purged_at,jsonb_build_object('backups','unknown','provider_derivatives','unknown','historical_copies','unknown')
   FROM account_deletion_requests WHERE id=p_request RETURNING * INTO v;
  p_revision:=v.revision;
 END IF;
 IF p_revision IS DISTINCT FROM v.revision THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
 IF p_action='verified' AND p_category IS NULL AND p_count IS NULL AND v.state<>'verified' THEN
  UPDATE account_deletion_verifications SET state='verified',verified_by=p_actor,verified_at=at,revision=revision+1
   WHERE request_id=p_request RETURNING * INTO v;
 ELSIF p_action='copies_found' AND p_category IN ('managed_media','staff_records','backups','provider_derivatives','historical_copies') AND p_count BETWEEN 1 AND 1000000 THEN
  UPDATE account_deletion_verifications SET state='copies_found',revision=revision+1,alerted_at=NULL,
   copy_findings=copy_findings||jsonb_build_object(p_category,p_count)
   WHERE request_id=p_request RETURNING * INTO v;
 ELSE RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 -- No deleted person's identifier or copied content in the audit payload.
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT p_actor,tier,'account_deletion_verification','platform','deletion-verification:'||p_request,
  jsonb_build_object('action',p_action,'category',p_category,'count',p_count) FROM privileged_accounts WHERE id=p_actor;
 RETURN to_jsonb(v);
END $function$

;
