-- REFINEMENT #2752 (owner, 24 Nov 2026): automatic deletion verification. "Please let the system do that check and
-- flag explicit ones." Account-deletion semantics, approved by the owner through the coordinator.
--
-- A completed erasure (finish_account_purge_v2) used to wait in account_deletion_verifications for a person to verify
-- that no copies remain elsewhere. The system now checks each category itself and records the outcome as a SYSTEM
-- actor (privilege_audit_log.actor_kind='system'); only an exception reaches the owner.
--
-- What this adds (no existing row is rewritten, no RLS or grant on an existing table changes):
--  * three nullable columns on account_deletion_verifications: the system's latest outcome, its evidence and when it
--    checks next (adding a nullable column without a default rewrites nothing);
--  * deletion_system_evidence_v1: read-only counts for one completed deletion. The erased account's id is read from
--    the erasure ledger INSIDE the function and never leaves it; only counts and booleans come out;
--  * record_system_deletion_verification_v1: the narrowest system path beside record_deletion_verification_v1 (which
--    still needs an active admin/root). The system may act only on an open ('pending') item at its current revision,
--    may verify only after the longest documented copy window (30 days) and only when all five categories passed;
--    a person's decision always wins;
--  * recovery_point_listing: one row the data VPS recovery job publishes after each run (point times only), so the
--    backups check reads the actual backup listing.
-- Rollback (73 rollback) drops the functions, the index and the listing; the columns stay so evidence is preserved.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
 IF md5(pg_get_functiondef('public.record_deletion_verification_v1(uuid,bigint,bigint,text,text,integer)'::regprocedure))<>'560ca418ff5e568fad7af78956e5cef0'
 THEN RAISE EXCEPTION 'migration_73_record_deletion_verification_v1_drift'; END IF;
END $$;

ALTER TABLE public.account_deletion_verifications
 ADD COLUMN system_outcome text CHECK(system_outcome IN ('waiting','exception','copies_found','verified')),
 ADD COLUMN system_check jsonb CHECK(system_check IS NULL OR jsonb_typeof(system_check)='object'),
 ADD COLUMN system_check_due_at timestamptz;
COMMENT ON COLUMN public.account_deletion_verifications.system_outcome IS
 'The automatic check''s latest outcome (REFINEMENT #2752). waiting = a copy window has not passed yet (normal, no alert); exception = a check failed or could not be read (pending for a person, the owner is alerted once).';
COMMENT ON COLUMN public.account_deletion_verifications.system_check IS
 'Per-category status and evidence of the automatic check: counts, booleans and times only, never subject data.';
CREATE INDEX account_deletion_verifications_system_due ON public.account_deletion_verifications(system_check_due_at NULLS FIRST)
 WHERE completed_at IS NOT NULL AND state='pending';

CREATE TABLE public.recovery_point_listing (
 id smallint PRIMARY KEY DEFAULT 1 CHECK(id=1),
 reported_at timestamptz NOT NULL,
 local_points integer NOT NULL CHECK(local_points>=0),
 local_oldest_at timestamptz,
 local_newest_at timestamptz,
 offhost_state text NOT NULL CHECK(offhost_state IN ('listed','unreadable','not_configured')),
 offhost_objects integer CHECK(offhost_objects IS NULL OR offhost_objects>=0),
 offhost_oldest_at timestamptz,
 review_required boolean NOT NULL,
 CHECK((offhost_state='listed' AND offhost_objects IS NOT NULL) OR (offhost_state<>'listed' AND offhost_objects IS NULL AND offhost_oldest_at IS NULL))
);
COMMENT ON TABLE public.recovery_point_listing IS
 'Published by the data VPS recovery job after each run (infra/vps/recovery-backup.py): how many recovery points exist and when the oldest was made, locally and off-host. No file names, no contents. Read by the automatic deletion verification.';
ALTER TABLE public.recovery_point_listing ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recovery_point_listing FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.recovery_point_listing TO service_role;

CREATE OR REPLACE FUNCTION public.deletion_system_evidence_v1(p_request bigint,p_manifest jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE uid bigint; e jsonb; typ text; n bigint; checked integer:=0; remaining bigint:=0; incomparable integer:=0;
 unknown integer:=0; media jsonb; staff jsonb; child boolean:=false;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM account_deletion_verifications WHERE request_id=p_request AND completed_at IS NOT NULL)
 THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
 IF jsonb_typeof(p_manifest) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'deletion_manifest_required'; END IF;
 IF jsonb_array_length(p_manifest)=0 THEN RAISE EXCEPTION 'deletion_manifest_required'; END IF;
 -- Managed media: the purge inventory (media_erasure_ledger) against live Storage metadata, and the CDN purge
 -- generation the account's media removal waited for.
 SELECT jsonb_build_object(
  'step',coalesce((SELECT CASE WHEN s.completed_at IS NOT NULL THEN 'completed' ELSE 'incomplete' END
   FROM media_removal_steps s WHERE s.kind='account' AND s.entity_id=p_request::text),'missing'),
  'cdn_purged',coalesce((SELECT s.purge_generation IS NOT NULL AND EXISTS(SELECT 1 FROM media_cache_invalidation c
   WHERE c.scope='media' AND c.processed_generation>=s.purge_generation)
   FROM media_removal_steps s WHERE s.kind='account' AND s.entity_id=p_request::text),false),
  'objects',(SELECT count(*) FROM media_erasure_ledger l WHERE l.request_id=p_request),
  'still_stored',(SELECT count(*) FROM media_erasure_ledger l WHERE l.request_id=p_request
   AND EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id=l.bucket AND o.name=l.object_key)))
 INTO media;
 SELECT user_id INTO uid FROM account_erasure_ledger WHERE request_id=p_request;
 IF uid IS NULL THEN RETURN jsonb_build_object('subject',false,'media',media); END IF;
 -- Nothing in the deletion manifest may still point to the account. The erasure ledger itself is the retained
 -- proof of erasure (a restore re-applies it), so it is the one manifest entry not counted.
 FOR e IN SELECT value FROM jsonb_array_elements(p_manifest) LOOP
  IF e->>'table'='account_erasure_ledger' THEN CONTINUE; END IF;
  typ:=NULL;
  SELECT format_type(a.atttypid,a.atttypmod) INTO typ FROM pg_attribute a
   WHERE a.attrelid=to_regclass('public.'||quote_ident(e->>'table')) AND a.attname=e->>'column' AND a.attnum>0 AND NOT a.attisdropped;
  IF typ IS NULL THEN unknown:=unknown+1; CONTINUE; END IF;
  -- A uuid or json column cannot hold the numeric account id.
  IF typ NOT IN ('bigint','integer','smallint','numeric','text') THEN incomparable:=incomparable+1; CONTINUE; END IF;
  BEGIN
   EXECUTE format('SELECT count(*) FROM public.%I WHERE %I=$1::%s',e->>'table',e->>'column',typ) USING uid::text INTO n;
   checked:=checked+1; remaining:=remaining+n;
  EXCEPTION WHEN OTHERS THEN unknown:=unknown+1;
  END;
 END LOOP;
 -- The two non-column references the purge also removes.
 IF to_regclass('public.session') IS NOT NULL THEN
  SELECT count(*) INTO n FROM session WHERE sess::jsonb->'user'->>'id'=uid::text; remaining:=remaining+n; checked:=checked+1;
 END IF;
 IF to_regclass('public.verse_audit_events') IS NOT NULL THEN
  SELECT count(*) INTO n FROM verse_audit_events WHERE metadata->>'target_user_id'=uid::text; remaining:=remaining+n; checked:=checked+1;
 END IF;
 -- Staff records still about the account. Allowed: a legal hold, and audit/rights records inside their policy
 -- retention (security_accountability 30 days, rights_compliance 90 days) as dispose_account_admin_records_v1 kept
 -- them. Anything else, including an audit row or note about the account with no retained control, is not allowed.
 SELECT jsonb_build_object(
  'legal_hold',count(*) FILTER (WHERE c.state='held'),
  'security_30_days',count(*) FILTER (WHERE c.state<>'held' AND c.purpose='security_accountability' AND c.expires_at>clock_timestamp()),
  'rights_90_days',count(*) FILTER (WHERE c.state<>'held' AND c.purpose='rights_compliance' AND c.expires_at>clock_timestamp()),
  'not_allowed',count(*) FILTER (WHERE c.state<>'held' AND NOT coalesce(c.purpose IN ('security_accountability','rights_compliance') AND c.expires_at>clock_timestamp(),false)))
 INTO staff FROM admin_record_controls c WHERE uid=ANY(c.subject_ids) AND c.state<>'removed';
 SELECT (staff->>'not_allowed')::bigint
  +(SELECT count(*) FROM privilege_audit_log p WHERE p.target_type='user' AND p.target_id=uid::text
    AND NOT EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='audit' AND c.record_key=p.id::text AND c.state<>'removed' AND uid=ANY(c.subject_ids)))
  +(SELECT count(*) FROM user_case_notes u WHERE u.user_id=uid
    AND NOT EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='note' AND c.record_key=u.id::text AND c.state<>'removed' AND uid=ANY(c.subject_ids)))
 INTO n;
 staff:=staff||jsonb_build_object('not_allowed',n);
 -- Child-safety records (NCMEC evidence, preserved conversations, cases) are lawful retention, but each one is an
 -- explicit case for the owner. Present/absent only: no child-safety counts leave the database.
 child:=EXISTS(SELECT 1 FROM child_safety_known_content_evidence WHERE uploader_user_id=uid AND NOT vendor_test)
  OR EXISTS(SELECT 1 FROM child_safety_known_content_pending WHERE uploader_user_id=uid AND NOT vendor_test)
  OR EXISTS(SELECT 1 FROM child_safety_preserved_messages WHERE sender_user_id=uid)
  OR EXISTS(SELECT 1 FROM child_safety_cases WHERE subject_type IN ('user','account') AND subject_id=uid::text)
  OR EXISTS(SELECT 1 FROM child_safety_preservations WHERE subject_type IN ('user','account') AND subject_id=uid::text);
 RETURN jsonb_build_object('subject',true,'media',media,
  'references',jsonb_build_object('checked',checked,'remaining',remaining,'incomparable',incomparable,'unknown',unknown),
  'staff',staff,'historical',jsonb_build_object('legal_hold',(staff->>'legal_hold')::int,'child_safety',child));
END $$;
REVOKE ALL ON FUNCTION public.deletion_system_evidence_v1(bigint,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.deletion_system_evidence_v1(bigint,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.record_system_deletion_verification_v1(
 p_request bigint,p_revision bigint,p_outcome text,p_check jsonb,p_due_at timestamptz DEFAULT NULL,p_findings jsonb DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v account_deletion_verifications; at timestamptz:=clock_timestamp();
 cats text[]:=ARRAY['managed_media','staff_records','backups','provider_derivatives','historical_copies'];
BEGIN
 IF p_outcome IS NULL OR p_outcome NOT IN ('waiting','exception','copies_found','verified') THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF jsonb_typeof(p_check) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF jsonb_typeof(p_check->'categories') IS DISTINCT FROM 'object' OR octet_length(p_check::text)>16384 THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF (SELECT count(*) FROM jsonb_object_keys(p_check->'categories') k WHERE k=ANY(cats))<>5
  OR (SELECT count(*) FROM jsonb_object_keys(p_check->'categories'))<>5 THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 SELECT * INTO v FROM account_deletion_verifications WHERE request_id=p_request AND completed_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'deletion_verification_not_found'; END IF;
 -- The system acts only on an open item nobody has decided, at the revision it read: a person's decision wins.
 IF v.state<>'pending' OR p_revision IS DISTINCT FROM v.revision THEN RAISE EXCEPTION 'deletion_verification_changed'; END IF;
 IF p_outcome IN ('waiting','exception') THEN
  IF p_due_at IS NULL OR p_due_at<=at OR p_findings IS NOT NULL THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  -- An item that newly becomes an exception is announced once (alerted_at cleared); waiting never alerts.
  UPDATE account_deletion_verifications SET system_outcome=p_outcome,system_check=p_check,system_check_due_at=p_due_at,
   alerted_at=CASE WHEN p_outcome='exception' AND v.system_outcome IS DISTINCT FROM 'exception' THEN NULL ELSE alerted_at END
   WHERE request_id=p_request RETURNING * INTO v;
  RETURN to_jsonb(v);
 END IF;
 IF p_due_at IS NOT NULL THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
 IF p_outcome='verified' THEN
  IF p_findings IS NOT NULL THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  -- Never before the longest documented copy window has passed (provider records: 30 days).
  IF v.completed_at>at-interval '30 days' THEN RAISE EXCEPTION 'deletion_verification_window_open'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_check->'categories') c WHERE c.value->>'status' IS DISTINCT FROM 'pass')
  THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  UPDATE account_deletion_verifications SET state='verified',verified_by=NULL,verified_at=at,revision=revision+1,
   system_outcome='verified',system_check=p_check,system_check_due_at=NULL
   WHERE request_id=p_request RETURNING * INTO v;
 ELSE
  IF jsonb_typeof(p_findings) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_each(p_findings)) OR EXISTS(SELECT 1 FROM jsonb_each(p_findings) f
   WHERE f.key<>ALL(cats) OR jsonb_typeof(f.value)<>'number' OR f.value::text!~'^[1-9][0-9]{0,6}$')
  THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each_text(p_findings) f WHERE f.value::bigint>1000000) THEN RAISE EXCEPTION 'deletion_verification_invalid'; END IF;
  UPDATE account_deletion_verifications SET state='copies_found',revision=revision+1,alerted_at=NULL,
   copy_findings=copy_findings||p_findings,system_outcome='copies_found',system_check=p_check,system_check_due_at=NULL
   WHERE request_id=p_request RETURNING * INTO v;
 END IF;
 -- A system actor (no privileged account). Counts, booleans and times only: no deleted person's identifier.
 INSERT INTO privilege_audit_log(actor_kind,action_type,target_type,target_id,payload)
 VALUES('system','account_deletion_verification','platform','deletion-verification:'||p_request,
  jsonb_build_object('action',p_outcome,'verifier','system_check','findings',p_findings,
   'checked_at',p_check->'checked_at','checks',p_check->'categories'));
 RETURN to_jsonb(v);
END $$;
REVOKE ALL ON FUNCTION public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
