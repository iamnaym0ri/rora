-- Owner decision 2026-09-08. Compatible preparation only: no historic purge,
-- audit-writer trigger installation, policy selection or optional-purpose grant.
BEGIN;
UPDATE public.admin_retention_rules SET enabled=true,retention_days=30,review_days=14,
 approval_reference='owner:2026-09-08:essential-audit',approved_by='Joshua Nyamori'
 WHERE purpose='security_accountability';
UPDATE public.admin_retention_rules SET enabled=true,retention_days=90,review_days=30,
 approval_reference='owner:2026-09-08:closed-rights-record',approved_by='Joshua Nyamori'
 WHERE purpose='rights_compliance';
ALTER TABLE public.admin_record_controls ADD COLUMN IF NOT EXISTS retention_origin_at timestamptz;
-- A late review must remain visibly overdue. Do not move the deadline forward
-- merely to satisfy the former future-review constraint.
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='public.admin_record_controls'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%review_due_at > reviewed_at%' LOOP
 EXECUTE format('ALTER TABLE public.admin_record_controls DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE public.admin_record_controls ADD CONSTRAINT admin_review_before_expiry CHECK(expires_at>=review_due_at);
CREATE OR REPLACE FUNCTION public.preserve_admin_retention_clock_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE recorded timestamptz;
BEGIN
 IF TG_OP='UPDATE' THEN
  IF NEW.record_kind IS DISTINCT FROM OLD.record_kind OR NEW.record_key IS DISTINCT FROM OLD.record_key THEN RAISE EXCEPTION 'retention_identity_immutable'; END IF;
  NEW.retention_origin_at:=OLD.retention_origin_at;
  IF NEW.purpose IS DISTINCT FROM OLD.purpose AND NEW.assessment_reference IS NOT DISTINCT FROM OLD.assessment_reference THEN
   RAISE EXCEPTION 'purpose_change_requires_new_reason_reference';
  END IF;
 END IF;
 IF NEW.record_kind='audit' THEN
  SELECT created_at INTO recorded FROM privilege_audit_log WHERE id::text=NEW.record_key;
  NEW.retention_origin_at:=coalesce(NEW.retention_origin_at,recorded);
  IF NEW.purpose='security_accountability' AND NEW.state<>'removed' THEN
   IF NEW.retention_origin_at IS NULL THEN RAISE EXCEPTION 'audit_recording_time_required'; END IF;
   NEW.expires_at:=least(NEW.expires_at,NEW.retention_origin_at+interval '30 days');
   NEW.review_due_at:=least(NEW.review_due_at,NEW.retention_origin_at+interval '14 days');
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER preserve_admin_retention_clock BEFORE INSERT OR UPDATE ON public.admin_record_controls
 FOR EACH ROW EXECUTE FUNCTION public.preserve_admin_retention_clock_v1();
REVOKE ALL ON FUNCTION public.preserve_admin_retention_clock_v1() FROM PUBLIC,anon,authenticated,service_role;
-- Minimal accountability index: no names, email, birthday, correspondence,
-- evidence body, subject ID, IP or message text. References point to separately
-- assessed restricted evidence, never extend its lifetime by implication.
CREATE TABLE public.legal_closed_rights_records (
 case_id uuid PRIMARY KEY,received_at timestamptz NOT NULL,closed_at timestamptz NOT NULL,
 outcome text NOT NULL CHECK(outcome IN ('fulfilled','partly_fulfilled','denied','withdrawn','corrected')),
 basis_reference text NOT NULL CHECK(length(btrim(basis_reference)) BETWEEN 1 AND 300),
 preservation_review_reference text NOT NULL CHECK(length(btrim(preservation_review_reference)) BETWEEN 1 AND 300),
 response_reference text NOT NULL CHECK(length(btrim(response_reference)) BETWEEN 1 AND 300),
 minimized_reference text NOT NULL CHECK(length(btrim(minimized_reference)) BETWEEN 1 AND 300),
 review_due_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,
 hold_reference text,hold_until timestamptz,hold_review_at timestamptz,
 necessity_reviewed_at timestamptz,revision integer NOT NULL DEFAULT 1,reopened_at timestamptz,reopen_reason_reference text,
 CHECK(closed_at>=received_at),CHECK(review_due_at<=closed_at+interval '30 days'),
 CHECK(expires_at<=closed_at+interval '90 days' AND expires_at>=review_due_at),
 CHECK((hold_reference IS NULL AND hold_until IS NULL AND hold_review_at IS NULL)
 OR (length(btrim(hold_reference))>0 AND hold_until IS NOT NULL AND hold_review_at IS NOT NULL AND hold_review_at<=hold_until)),
 CHECK((reopened_at IS NULL AND reopen_reason_reference IS NULL) OR
 (reopened_at IS NOT NULL AND length(btrim(reopen_reason_reference))>0))
);
ALTER TABLE public.legal_closed_rights_records ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legal_closed_rights_records FROM PUBLIC,anon,authenticated,service_role;
-- The existing assigned root retention/privacy task authorizes each operation.
-- CAS and the row lock serialize review/hold/expiry/reopening.
CREATE OR REPLACE FUNCTION public.manage_closed_rights_record_v1(p_task uuid,p_actor uuid,p_case uuid,p_action text,p_revision integer,p_data jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE t legal_admin_tasks; r legal_closed_rights_records; at_time timestamptz:=clock_timestamp();
BEGIN
 SELECT * INTO t FROM legal_admin_tasks WHERE id=p_task;
 IF t.purpose NOT IN ('privacy_request','retention_review') OR t.purpose IS NULL THEN RAISE EXCEPTION 'rights_task_required'; END IF;
 PERFORM assert_legal_admin_task_v1(p_task,p_actor,t.subject_user_id,t.purpose);
 IF t.purpose='privacy_request' AND t.case_reference IS DISTINCT FROM 'RORA-'||p_case::text THEN RAISE EXCEPTION 'case_outside_task'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('closed-rights:'||p_case::text,0));
 SELECT * INTO r FROM legal_closed_rights_records WHERE case_id=p_case FOR UPDATE;
 IF p_action='close' THEN
  IF coalesce(length(btrim(p_data->>'preservation_review_reference')),0)=0 THEN RAISE EXCEPTION 'record_specific_preservation_review_required'; END IF;
  IF FOUND THEN RAISE EXCEPTION 'case_already_recorded'; END IF;
  IF (p_data->>'closed_at')::timestamptz>at_time OR (p_data->>'closed_at')::timestamptz IS NULL THEN RAISE EXCEPTION 'actual_closure_required'; END IF;
  INSERT INTO legal_closed_rights_records(case_id,received_at,closed_at,outcome,basis_reference,preservation_review_reference,response_reference,minimized_reference,review_due_at,expires_at)
  VALUES(p_case,(p_data->>'received_at')::timestamptz,(p_data->>'closed_at')::timestamptz,p_data->>'outcome',p_data->>'basis_reference',p_data->>'preservation_review_reference',p_data->>'response_reference',p_data->>'minimized_reference',
   (p_data->>'closed_at')::timestamptz+interval '30 days',(p_data->>'closed_at')::timestamptz+interval '90 days');
  IF p_data ? 'hold_reference' THEN
   IF (p_data->>'hold_review_at')::timestamptz<=at_time OR (p_data->>'hold_until')::timestamptz<=at_time OR coalesce(length(btrim(p_data->>'hold_reference')),0)=0 THEN RAISE EXCEPTION 'bounded_scoped_hold_required'; END IF;
   UPDATE legal_closed_rights_records SET hold_reference=p_data->>'hold_reference',hold_until=(p_data->>'hold_until')::timestamptz,hold_review_at=(p_data->>'hold_review_at')::timestamptz WHERE case_id=p_case;
  END IF;
 ELSE
  IF r.case_id IS NULL OR p_revision IS DISTINCT FROM r.revision THEN RAISE EXCEPTION 'closed_record_changed'; END IF;
  IF p_action='remove' THEN
   IF r.hold_reference IS NOT NULL OR r.reopened_at IS NOT NULL THEN RAISE EXCEPTION 'active_hold_or_reopening_requires_review'; END IF;
   IF coalesce(length(btrim(p_data->>'reason_reference')),0)=0 THEN RAISE EXCEPTION 'removal_reason_required'; END IF;
   DELETE FROM legal_closed_rights_records WHERE case_id=p_case;
  ELSIF p_action='hold' THEN
   IF (p_data->>'hold_review_at')::timestamptz<=at_time OR (p_data->>'hold_until')::timestamptz<=at_time
    OR coalesce(length(btrim(p_data->>'hold_reference')),0)=0 THEN RAISE EXCEPTION 'bounded_scoped_hold_required'; END IF;
   UPDATE legal_closed_rights_records SET hold_reference=p_data->>'hold_reference',hold_review_at=(p_data->>'hold_review_at')::timestamptz,hold_until=(p_data->>'hold_until')::timestamptz,revision=revision+1 WHERE case_id=p_case;
  ELSIF p_action='release_hold' THEN
   IF coalesce(length(btrim(p_data->>'reason_reference')),0)=0 THEN RAISE EXCEPTION 'hold_release_reason_required'; END IF;
   UPDATE legal_closed_rights_records SET hold_reference=NULL,hold_until=NULL,hold_review_at=NULL,basis_reference=p_data->>'reason_reference',revision=revision+1 WHERE case_id=p_case;
  ELSIF p_action='reopen' THEN
   IF r.reopened_at IS NOT NULL OR coalesce(length(btrim(p_data->>'reason_reference')),0)=0 THEN RAISE EXCEPTION 'new_reopening_reason_required'; END IF;
   UPDATE legal_closed_rights_records SET reopened_at=at_time,reopen_reason_reference=p_data->>'reason_reference',revision=revision+1 WHERE case_id=p_case;
  ELSIF p_action='reclose' THEN
   IF r.reopened_at IS NULL OR coalesce(length(btrim(p_data->>'minimized_reference')),0)=0 THEN RAISE EXCEPTION 'reviewed_reclosure_required'; END IF;
   UPDATE legal_closed_rights_records SET necessity_reviewed_at=NULL,closed_at=at_time,review_due_at=at_time+interval '30 days',expires_at=at_time+interval '90 days',
    reopened_at=NULL,reopen_reason_reference=NULL,basis_reference=p_data->>'reason_reference',minimized_reference=p_data->>'minimized_reference',response_reference=p_data->>'response_reference',outcome=p_data->>'outcome',revision=revision+1 WHERE case_id=p_case;
  ELSIF p_action='review' THEN
   IF coalesce(length(btrim(p_data->>'reason_reference')),0)=0 THEN RAISE EXCEPTION 'review_reason_required'; END IF;
   -- Correction/review records a reference; viewing never calls this routine.
   -- Neither operation silently resets the original closure clock.
   UPDATE legal_closed_rights_records SET necessity_reviewed_at=at_time,basis_reference=p_data->>'reason_reference',outcome=coalesce(p_data->>'outcome',outcome),revision=revision+1 WHERE case_id=p_case;
  ELSE RAISE EXCEPTION 'unknown_closed_record_action'; END IF;
 END IF;
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT p_actor,tier,'closed_rights_record_'||p_action,'platform',p_task::text,jsonb_build_object('action',p_action,'reasonReference',coalesce(p_data->>'reason_reference',p_data->>'basis_reference',p_data->>'hold_reference')) FROM privileged_accounts WHERE id=p_actor;
 SELECT * INTO r FROM legal_closed_rights_records WHERE case_id=p_case;
 RETURN CASE WHEN r.case_id IS NULL THEN '{"state":"removed"}'::jsonb ELSE to_jsonb(r) END;
END $$;
CREATE OR REPLACE FUNCTION public.prune_closed_rights_records_v1(p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
 IF p_limit<1 OR p_limit>500 THEN RAISE EXCEPTION 'invalid_batch_limit'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('closed-rights-retention-v1',0)) THEN RETURN '{"skipped":true}'; END IF;
 WITH due AS (SELECT case_id FROM legal_closed_rights_records WHERE expires_at<=clock_timestamp() AND hold_reference IS NULL AND reopened_at IS NULL ORDER BY expires_at LIMIT p_limit FOR UPDATE SKIP LOCKED)
 DELETE FROM legal_closed_rights_records WHERE case_id IN (SELECT case_id FROM due);
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN jsonb_build_object('removed',n,'reviewsDue',(SELECT count(*) FROM legal_closed_rights_records WHERE review_due_at<=clock_timestamp() AND (necessity_reviewed_at IS NULL OR necessity_reviewed_at<review_due_at)),
 'holdsDue',(SELECT count(*) FROM legal_closed_rights_records WHERE hold_review_at<=clock_timestamp()),
 'reopenedDue',(SELECT count(*) FROM legal_closed_rights_records WHERE reopened_at IS NOT NULL AND expires_at<=clock_timestamp()));
END $$;
REVOKE ALL ON FUNCTION public.manage_closed_rights_record_v1(uuid,uuid,uuid,text,integer,jsonb),public.prune_closed_rights_records_v1(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.manage_closed_rights_record_v1(uuid,uuid,uuid,text,integer,jsonb),public.prune_closed_rights_records_v1(integer) TO service_role;
CREATE OR REPLACE FUNCTION public.prune_reviewed_admin_records_v1(p_limit integer DEFAULT 100)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r admin_record_controls; n integer:=0; changed integer:=0; held integer:=0;
BEGIN
 IF p_limit<1 OR p_limit>500 THEN RAISE EXCEPTION 'invalid_batch_limit'; END IF;
 IF NOT pg_try_advisory_xact_lock(hashtextextended('admin-retention-v1',0)) THEN RETURN '{"skipped":true}'; END IF;
 FOR r IN SELECT * FROM admin_record_controls WHERE state<>'removed' AND expires_at<=clock_timestamp() ORDER BY expires_at LIMIT p_limit LOOP
  -- Same lock order as review: per-record advisory, record, then control.
  -- Do not wait behind a reviewer or renew a stale assessment.
  IF NOT pg_try_advisory_xact_lock(hashtextextended('admin-record:'||r.record_kind||':'||r.record_key,0)) THEN CONTINUE; END IF;
  SELECT * INTO r FROM admin_record_controls WHERE record_kind=r.record_kind AND record_key=r.record_key;
  IF r.state='removed' OR r.expires_at>clock_timestamp() THEN CONTINUE; END IF;
  -- Expired review/hold does not silently renew. Keep restricted and raise a
  -- named review item; active justified holds prevent scheduled deletion.
  IF r.state='held' THEN held:=held+1;CONTINUE; END IF;
  IF r.record_kind='note' THEN PERFORM 1 FROM user_case_notes WHERE id::text=r.record_key FOR UPDATE;
  ELSIF r.record_kind='audit' THEN PERFORM 1 FROM privilege_audit_log WHERE id::text=r.record_key FOR UPDATE;
  ELSE PERFORM 1 FROM platform_audience_daily WHERE day::text=r.record_key FOR UPDATE; END IF;
  IF admin_record_hash_v1(r.record_kind,r.record_key) IS DISTINCT FROM r.content_hash THEN changed:=changed+1;CONTINUE; END IF;
  IF r.record_kind='note' THEN DELETE FROM user_case_notes WHERE id::text=r.record_key;
  ELSIF r.record_kind='audit' THEN DELETE FROM privilege_audit_log WHERE id::text=r.record_key;
  ELSE DELETE FROM platform_audience_daily WHERE day::text=r.record_key; END IF;
  UPDATE admin_record_controls SET state='removed',subject_ids='{}',content_hash=NULL,erasure_clearances='{}' WHERE record_kind=r.record_kind AND record_key=r.record_key;
  n:=n+1;
 END LOOP;
 RETURN jsonb_build_object('removed',n,'changedRequireReview',changed,'holdsRequireReview',held,
  'overdueReviews',(SELECT count(*) FROM admin_record_controls WHERE state<>'removed' AND review_due_at<=clock_timestamp() AND (state='restricted' OR reviewed_at<review_due_at)));
END $$;
COMMIT;
