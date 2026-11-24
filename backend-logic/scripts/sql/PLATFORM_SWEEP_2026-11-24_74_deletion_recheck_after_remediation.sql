-- REFINEMENT 2.2.19z.5 (#2780, owner, 24 Nov 2026: "let's go with the recommendation"): after a copy the automatic
-- deletion check found has been fixed, the system re-checks that item by itself. Account-deletion semantics, approved by
-- the owner through the coordinator ("If copies_found is sticky, add the narrowest system re-check after a recorded fix,
-- with audit. The owner wants exceptions only.").
--
-- Before: record_system_deletion_verification_v1 (73) acts only on an open ('pending') item, so a 'copies_found' item
-- stayed copies_found after the copies were removed, until a person marked it in the portal.
--
-- What this adds (no existing row is rewritten at apply, no RLS or grant on an existing table changes, no existing
-- function changes):
--  * record_deletion_remediation_v1: records that the copies the SYSTEM found were fixed (what was fixed, how many rows,
--    who approved it, a reference), as a system audit entry, and makes the item due for a re-check now. Only for an item
--    whose latest decision is the system's own copies_found finding at the revision read: if a person decided anything
--    after that finding, the system never touches the item again.
--  * record_system_deletion_recheck_v1: the re-check itself, only on an item whose latest decision is a recorded
--    remediation. Its outcome is recorded exactly as the first check's would be: waiting or exception -> the item is
--    open ('pending') again with that outcome (the normal check then verifies it when its windows end; an exception is
--    announced once); verified -> only after the 30-day window with all five categories passed; copies_found again ->
--    it stays copies_found and the owner is alerted once more. The findings that were fixed move into the check
--    record and the audit entry; the open item no longer shows them as current.
-- Counts, booleans, times and short labels only: no deleted person's identifier ever enters an argument or an entry.
-- Rollback (74 rollback) drops the two functions; recorded outcomes and audit entries stay.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
 IF to_regprocedure('public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb)') IS NULL
 THEN RAISE EXCEPTION 'migration_74_requires_73'; END IF;
END $$;

-- The latest DECISION recorded on a completed deletion (person or system; never a deleted person's identifier).
CREATE OR REPLACE FUNCTION public.deletion_verification_last_decision_v1(p_request bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('actor_kind',p.actor_kind,'action',p.payload->>'action','at',p.created_at)
 FROM privilege_audit_log p
 WHERE p.action_type='account_deletion_verification' AND p.target_type='platform' AND p.target_id='deletion-verification:'||p_request
 ORDER BY p.created_at DESC LIMIT 1
$$;
REVOKE ALL ON FUNCTION public.deletion_verification_last_decision_v1(bigint) FROM PUBLIC,anon,authenticated,service_role;

CREATE OR REPLACE FUNCTION public.record_deletion_remediation_v1(p_request bigint,p_revision bigint,p_remediation jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v account_deletion_verifications; last jsonb;
 cats text[]:=ARRAY['managed_media','staff_records','backups','provider_derivatives','historical_copies'];
BEGIN
 IF jsonb_typeof(p_remediation) IS DISTINCT FROM 'object' OR octet_length(p_remediation::text)>2048
  OR (SELECT count(*) FROM jsonb_object_keys(p_remediation) k WHERE k NOT IN ('category','rows','disposition','approved_by','reference'))>0
  OR NOT (p_remediation->>'category' = ANY(cats))
  OR jsonb_typeof(p_remediation->'rows') IS DISTINCT FROM 'number' OR (p_remediation->>'rows')!~'^[1-9][0-9]{0,6}$'
  OR coalesce(p_remediation->>'disposition','')!~'^[a-z_]{3,40}$'
  OR coalesce(p_remediation->>'approved_by','') NOT IN ('owner')
  OR coalesce(p_remediation->>'reference','')!~'^[A-Za-z0-9#._ -]{1,80}$'
 THEN RAISE EXCEPTION 'deletion_remediation_invalid'; END IF;
 SELECT * INTO v FROM account_deletion_verifications WHERE request_id=p_request AND completed_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
 -- Only the system's own copies_found finding, unchanged since (revision), with no later decision by anyone.
 last:=deletion_verification_last_decision_v1(p_request);
 IF v.state<>'copies_found' OR v.system_outcome IS DISTINCT FROM 'copies_found' OR p_revision IS DISTINCT FROM v.revision
  OR last->>'actor_kind' IS DISTINCT FROM 'system' OR last->>'action' IS DISTINCT FROM 'copies_found'
 THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
 IF NOT (v.copy_findings ? (p_remediation->>'category')) THEN RAISE EXCEPTION 'deletion_remediation_invalid'; END IF;
 UPDATE account_deletion_verifications SET system_check_due_at=clock_timestamp() WHERE request_id=p_request RETURNING * INTO v;
 INSERT INTO privilege_audit_log(actor_kind,action_type,target_type,target_id,payload)
 VALUES('system','account_deletion_verification','platform','deletion-verification:'||p_request,
  jsonb_build_object('action','remediated','remediation',p_remediation,'findings',v.copy_findings));
 RETURN to_jsonb(v);
END $$;
REVOKE ALL ON FUNCTION public.record_deletion_remediation_v1(bigint,bigint,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_deletion_remediation_v1(bigint,bigint,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.record_system_deletion_recheck_v1(
 p_request bigint,p_revision bigint,p_outcome text,p_check jsonb,p_due_at timestamptz DEFAULT NULL,p_findings jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v account_deletion_verifications; at timestamptz:=clock_timestamp(); last jsonb; fixed jsonb;
 cats text[]:=ARRAY['managed_media','staff_records','backups','provider_derivatives','historical_copies'];
BEGIN
 IF p_outcome IS NULL OR p_outcome NOT IN ('waiting','exception','copies_found','verified') THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF jsonb_typeof(p_check) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF jsonb_typeof(p_check->'categories') IS DISTINCT FROM 'object' OR octet_length(p_check::text)>16384 THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_check->'categories') k WHERE k=ANY(cats))<>5
  OR (SELECT count(*) FROM jsonb_object_keys(p_check->'categories'))<>5 THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 SELECT * INTO v FROM account_deletion_verifications WHERE request_id=p_request AND completed_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
 -- Only after a recorded remediation (the latest decision), at the revision read, once it is due.
 last:=deletion_verification_last_decision_v1(p_request);
 IF v.state<>'copies_found' OR v.system_outcome IS DISTINCT FROM 'copies_found' OR p_revision IS DISTINCT FROM v.revision
  OR last->>'actor_kind' IS DISTINCT FROM 'system' OR last->>'action' IS DISTINCT FROM 'remediated'
  OR v.system_check_due_at IS NULL OR v.system_check_due_at>at
 THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
 fixed:=v.copy_findings;
 IF p_outcome IN ('waiting','exception') THEN
  IF p_due_at IS NULL OR p_due_at<=at OR p_findings IS NOT NULL THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_check->'categories') c WHERE c.value->>'status'='copies_found') THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  -- Open again with the outcome; an exception is announced once (alerted_at cleared), waiting never alerts.
  UPDATE account_deletion_verifications SET state='pending',revision=revision+1,copy_findings='{}'::jsonb,
   system_outcome=p_outcome,system_check=p_check||jsonb_build_object('remediated',fixed),system_check_due_at=p_due_at,
   alerted_at=CASE WHEN p_outcome='exception' THEN NULL ELSE alerted_at END
   WHERE request_id=p_request RETURNING * INTO v;
 ELSIF p_outcome='verified' THEN
  IF p_due_at IS NOT NULL OR p_findings IS NOT NULL THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  IF v.completed_at>at-interval '30 days' THEN RAISE EXCEPTION 'deletion_verification_window_open'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_check->'categories') c WHERE c.value->>'status' IS DISTINCT FROM 'pass')
  THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  UPDATE account_deletion_verifications SET state='verified',verified_by=NULL,verified_at=at,revision=revision+1,copy_findings='{}'::jsonb,
   system_outcome='verified',system_check=p_check||jsonb_build_object('remediated',fixed),system_check_due_at=NULL
   WHERE request_id=p_request RETURNING * INTO v;
 ELSE
  IF p_due_at IS NOT NULL OR jsonb_typeof(p_findings) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_each(p_findings)) OR EXISTS(SELECT 1 FROM jsonb_each(p_findings) f
   WHERE f.key<>ALL(cats) OR jsonb_typeof(f.value)<>'number' OR f.value::text!~'^[1-9][0-9]{0,6}$')
  THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  -- Still found: stays copies_found with the new counts, not due again until another remediation; alerted once more.
  UPDATE account_deletion_verifications SET revision=revision+1,alerted_at=NULL,copy_findings=p_findings,
   system_check=p_check,system_check_due_at=NULL
   WHERE request_id=p_request RETURNING * INTO v;
 END IF;
 INSERT INTO privilege_audit_log(actor_kind,action_type,target_type,target_id,payload)
 VALUES('system','account_deletion_verification','platform','deletion-verification:'||p_request,
  jsonb_build_object('action',CASE WHEN p_outcome='copies_found' THEN 'copies_found' ELSE 'rechecked' END,'outcome',p_outcome,
   'verifier','system_check','remediated',fixed,'findings',p_findings,'checked_at',p_check->'checked_at','checks',p_check->'categories'));
 RETURN to_jsonb(v);
END $$;
REVOKE ALL ON FUNCTION public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
