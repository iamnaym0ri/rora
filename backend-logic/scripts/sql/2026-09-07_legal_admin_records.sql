-- Private rights/retention authority. Additive; no legacy record is erased by
-- this migration, and no optional contact or notes purpose is enabled here.
BEGIN;
CREATE TABLE IF NOT EXISTS public.legal_admin_tasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),case_reference text NOT NULL,
 actor_account_id uuid NOT NULL REFERENCES public.privileged_accounts(id),
 purpose text NOT NULL CHECK(purpose IN ('account_recovery','privacy_request','age_correction','retention_review','safety_case')),
 subject_user_id bigint,lookup_email_hash text CHECK(lookup_email_hash ~ '^[a-f0-9]{64}$'),
 identity_review_reference text NOT NULL CHECK(length(btrim(identity_review_reference))>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),expires_at timestamptz NOT NULL,closed_at timestamptz,
 CHECK(expires_at>created_at),CHECK(subject_user_id IS NOT NULL OR lookup_email_hash IS NOT NULL OR purpose='retention_review')
);
CREATE TABLE IF NOT EXISTS public.admin_record_controls (
 record_kind text NOT NULL CHECK(record_kind IN ('note','audit','audience')),
 record_key text NOT NULL,subject_ids bigint[] NOT NULL DEFAULT '{}',
 state text NOT NULL CHECK(state IN ('restricted','reviewed','held','cleared','removed')),
 purpose text NOT NULL CHECK(purpose IN ('safety_case','security_accountability','rights_compliance','legal_claim','product_measurement')),
 assessment_reference text NOT NULL CHECK(length(btrim(assessment_reference))>0),
 content_hash text CHECK(content_hash ~ '^[a-f0-9]{64}$'),
 erasure_clearances jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(erasure_clearances)='object'),
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),review_due_at timestamptz NOT NULL,expires_at timestamptz NOT NULL,
 hold_reference text,hold_until timestamptz,hold_review_at timestamptz,
 PRIMARY KEY(record_kind,record_key),CHECK(review_due_at>reviewed_at AND expires_at>=review_due_at),
 CHECK(state<>'held' OR (hold_reference IS NOT NULL AND hold_until IS NOT NULL AND hold_review_at IS NOT NULL
   AND hold_review_at>reviewed_at AND hold_review_at<=hold_until)),
 CHECK(state='held' OR (hold_reference IS NULL AND hold_until IS NULL AND hold_review_at IS NULL))
);
ALTER TABLE public.admin_record_controls ADD COLUMN IF NOT EXISTS erasure_clearances jsonb NOT NULL DEFAULT '{}';
CREATE TABLE IF NOT EXISTS public.admin_retention_rules (
 purpose text PRIMARY KEY CHECK(purpose IN ('safety_case','security_accountability','rights_compliance','legal_claim','product_measurement')),
 enabled boolean NOT NULL DEFAULT false,retention_days integer CHECK(retention_days>0),review_days integer CHECK(review_days>0),
 approval_reference text,approved_by text,
 CHECK(NOT enabled OR coalesce(retention_days>=review_days AND length(btrim(approval_reference))>0 AND length(btrim(approved_by))>0,false))
);
INSERT INTO admin_retention_rules(purpose) SELECT unnest(ARRAY['safety_case','security_accountability','rights_compliance','legal_claim','product_measurement']) ON CONFLICT DO NOTHING;
ALTER TABLE legal_admin_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_record_controls ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_retention_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON legal_admin_tasks,admin_record_controls,admin_retention_rules FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON legal_admin_tasks,admin_record_controls,admin_retention_rules TO service_role;
CREATE OR REPLACE FUNCTION public.assert_legal_admin_task_v1(p_task uuid,p_actor uuid,p_user bigint,p_purpose text)
RETURNS void LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM legal_admin_tasks t JOIN privileged_accounts a ON a.id=t.actor_account_id
  WHERE t.id=p_task AND a.id=p_actor AND a.status='active' AND a.tier='root' AND t.purpose=p_purpose
   AND t.subject_user_id IS NOT DISTINCT FROM p_user AND t.closed_at IS NULL AND t.expires_at>statement_timestamp())
 THEN RAISE EXCEPTION 'legal_task_not_authorized'; END IF;
END $$;
-- Candidate discovery can over-include matches for human review. It never
-- treats a numeric occurrence or a name match as a proved allegation or as
-- permission to deliver the containing record to the requester.
CREATE OR REPLACE FUNCTION public.admin_json_mentions_subject_v1(value jsonb,p_user bigint,p_handle text,p_email text,p_name text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE SET search_path=public AS $$
DECLARE piece jsonb; words text;
BEGIN
 IF value IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(value)='object' THEN
  FOR piece IN SELECT v FROM jsonb_each(value) x(k,v) LOOP IF admin_json_mentions_subject_v1(piece,p_user,p_handle,p_email,p_name) THEN RETURN true; END IF; END LOOP;
 ELSIF jsonb_typeof(value)='array' THEN
  FOR piece IN SELECT v FROM jsonb_array_elements(value) x(v) LOOP IF admin_json_mentions_subject_v1(piece,p_user,p_handle,p_email,p_name) THEN RETURN true; END IF; END LOOP;
 ELSE
  words:=lower(value#>>'{}');
  RETURN coalesce(words=p_user::text OR (length(p_handle)>=3 AND strpos(words,lower(p_handle))>0)
   OR (p_email IS NOT NULL AND strpos(words,lower(p_email))>0)
   OR (length(p_name)>=4 AND strpos(words,lower(p_name))>0),false);
 END IF;
 RETURN false;
END $$;
CREATE OR REPLACE FUNCTION public.admin_privacy_candidates_internal_v1(p_user bigint)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE handle text; address text; full_name text;
BEGIN
 SELECT username,email,name INTO handle,address,full_name FROM rora WHERE id=p_user;
 -- These are INTERNAL review candidates, never a user-delivery payload.
 -- Include unlinked notes/text matches and account-linked audit metadata.
 RETURN QUERY SELECT jsonb_build_object('kind','note','key',n.id::text,'record',to_jsonb(n),'hash',encode(extensions.digest(to_jsonb(n)::text,'sha256'),'hex'))
 FROM user_case_notes n WHERE n.user_id=p_user
  OR (length(handle)>=3 AND strpos(lower(n.body),lower(handle))>0)
  OR (address IS NOT NULL AND strpos(lower(n.body),lower(address))>0)
  OR (length(full_name)>=4 AND strpos(lower(n.body),lower(full_name))>0)
  OR n.author_account_id IN (SELECT id FROM privileged_accounts WHERE linked_user_id=p_user)
  OR EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='note' AND c.record_key=n.id::text AND p_user=ANY(c.subject_ids));
 RETURN QUERY SELECT jsonb_build_object('kind','audit','key',a.id::text,'record',to_jsonb(a),'hash',encode(extensions.digest(to_jsonb(a)::text,'sha256'),'hex'))
 FROM privilege_audit_log a WHERE (a.target_type='user' AND a.target_id=p_user::text)
  OR admin_json_mentions_subject_v1(a.payload,p_user,handle,address,full_name)
  OR admin_json_mentions_subject_v1(a.control_plane_actor,p_user,handle,address,full_name)
  OR a.actor_account_id IN (SELECT id FROM privileged_accounts WHERE linked_user_id=p_user)
  OR a.payload @> jsonb_build_object('userId',p_user) OR a.payload @> jsonb_build_object('user_id',p_user)
  OR a.payload @> jsonb_build_object('userId',p_user::text) OR a.payload @> jsonb_build_object('user_id',p_user::text)
  OR (length(handle)>=3 AND strpos(lower(coalesce(a.payload::text,'')||coalesce(a.scope_ref,'')||coalesce(a.control_plane_actor::text,'')),lower(handle))>0)
  OR (address IS NOT NULL AND strpos(lower(coalesce(a.payload::text,'')||coalesce(a.scope_ref,'')||coalesce(a.control_plane_actor::text,'')),lower(address))>0)
  OR EXISTS(SELECT 1 FROM admin_record_controls c WHERE c.record_kind='audit' AND c.record_key=a.id::text AND p_user=ANY(c.subject_ids));
 -- Exact historical aggregate contributions cannot be singled out. The review
 -- receives their scope and retention state, without disclosing other people.
 RETURN QUERY SELECT jsonb_build_object('kind','audience','key',d.day::text,'record',jsonb_build_object('day',d.day,'activity_recorded',d.activity_recorded,'review','restricted historical aggregate; individual contribution not recoverable'),
 'hash',encode(extensions.digest(to_jsonb(d)::text,'sha256'),'hex')) FROM platform_audience_daily d;
END $$;
CREATE OR REPLACE FUNCTION public.admin_privacy_candidates_v1(p_task uuid,p_actor uuid,p_user bigint)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM legal_admin_tasks WHERE id=p_task AND purpose='retention_review') THEN
  PERFORM assert_legal_admin_task_v1(p_task,p_actor,NULL,'retention_review');
 ELSE PERFORM assert_legal_admin_task_v1(p_task,p_actor,p_user,'privacy_request'); END IF;
 RETURN QUERY SELECT * FROM admin_privacy_candidates_internal_v1(p_user);
END $$;
CREATE OR REPLACE FUNCTION public.admin_record_hash_v1(p_kind text,p_key text)
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE value jsonb;
BEGIN
 IF p_kind='note' THEN SELECT to_jsonb(n) INTO value FROM user_case_notes n WHERE id::text=p_key;
 ELSIF p_kind='audit' THEN SELECT to_jsonb(a) INTO value FROM privilege_audit_log a WHERE id::text=p_key;
 ELSIF p_kind='audience' THEN SELECT to_jsonb(d) INTO value FROM platform_audience_daily d WHERE day::text=p_key;
 ELSE RAISE EXCEPTION 'unknown_admin_record_kind'; END IF;
 RETURN CASE WHEN value IS NULL THEN NULL ELSE encode(extensions.digest(value::text,'sha256'),'hex') END;
END $$;
-- CAS prevents an assessment of old text from erasing a newly edited record.
-- Call only after manual assessment, with a task assigned to this operator.
CREATE OR REPLACE FUNCTION public.apply_admin_record_review_v1(p_task uuid,p_actor uuid,p_user bigint,p_kind text,p_key text,p_expected_hash text,p_action text,p_replacement jsonb,p_control jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE current_hash text; replacement_hash text; assessment text:=p_control->>'assessment_reference';
BEGIN
 IF EXISTS(SELECT 1 FROM legal_admin_tasks WHERE id=p_task AND purpose='retention_review') THEN
  PERFORM assert_legal_admin_task_v1(p_task,p_actor,NULL,'retention_review');
 ELSE PERFORM assert_legal_admin_task_v1(p_task,p_actor,p_user,'privacy_request'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('admin-record:'||p_kind||':'||p_key,0));
 IF p_kind='note' THEN PERFORM 1 FROM user_case_notes WHERE id::text=p_key FOR UPDATE;
 ELSIF p_kind='audit' THEN PERFORM 1 FROM privilege_audit_log WHERE id::text=p_key FOR UPDATE;
 ELSIF p_kind='audience' THEN PERFORM 1 FROM platform_audience_daily WHERE day::text=p_key FOR UPDATE;
 ELSE RAISE EXCEPTION 'unknown_admin_record_kind'; END IF;
 current_hash:=admin_record_hash_v1(p_kind,p_key);
 IF current_hash IS NULL OR p_expected_hash IS DISTINCT FROM current_hash THEN RAISE EXCEPTION 'admin_record_changed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM legal_admin_tasks WHERE id=p_task AND purpose='retention_review')
 AND NOT EXISTS(SELECT 1 FROM admin_privacy_candidates_v1(p_task,p_actor,p_user) c WHERE c->>'kind'=p_kind AND c->>'key'=p_key)
 THEN RAISE EXCEPTION 'record_outside_request'; END IF;
 IF assessment IS NULL OR length(btrim(assessment))=0 THEN RAISE EXCEPTION 'assessment_reference_required'; END IF;
 IF p_action NOT IN ('hold','release_hold') AND EXISTS(SELECT 1 FROM admin_record_controls WHERE record_kind=p_kind AND record_key=p_key AND state='held') THEN RAISE EXCEPTION 'active_hold_requires_review'; END IF;
 IF p_action='remove' THEN
  IF EXISTS(SELECT 1 FROM admin_record_controls WHERE record_kind=p_kind AND record_key=p_key AND state='held' AND hold_until>clock_timestamp()) THEN RAISE EXCEPTION 'active_hold_requires_review'; END IF;
  IF p_kind='note' THEN DELETE FROM user_case_notes WHERE id::text=p_key;
  ELSIF p_kind='audit' THEN DELETE FROM privilege_audit_log WHERE id::text=p_key;
  ELSE DELETE FROM platform_audience_daily WHERE day::text=p_key; END IF;
 ELSIF p_action='redact' OR p_action='correct' THEN
  IF p_kind='note' AND jsonb_typeof(p_replacement->'body')='string' AND length(p_replacement->>'body') BETWEEN 1 AND 4000 THEN
   UPDATE user_case_notes SET body=p_replacement->>'body',edited_at=clock_timestamp() WHERE id::text=p_key;
  ELSIF p_kind='audit' AND jsonb_typeof(p_replacement->'payload')='object' THEN
   UPDATE privilege_audit_log SET payload=p_replacement->'payload',target_id=p_replacement->>'target_id',scope_ref=p_replacement->>'scope_ref',control_plane_actor=p_replacement->'control_plane_actor' WHERE id::text=p_key;
  ELSE RAISE EXCEPTION 'invalid_reviewed_replacement'; END IF;
 ELSIF p_action NOT IN ('retain','hold','release_hold') THEN RAISE EXCEPTION 'invalid_review_action'; END IF;
 replacement_hash:=admin_record_hash_v1(p_kind,p_key);
 INSERT INTO admin_record_controls(record_kind,record_key,subject_ids,state,purpose,assessment_reference,content_hash,review_due_at,expires_at,hold_reference,hold_until,hold_review_at)
 VALUES(p_kind,p_key,CASE WHEN p_action='remove' OR p_user IS NULL THEN '{}'::bigint[] ELSE ARRAY[p_user] END,
  CASE WHEN p_action='remove' THEN 'removed' WHEN p_action='hold' THEN 'held' WHEN p_action='redact' THEN 'cleared' ELSE 'reviewed' END,
  p_control->>'purpose',assessment,replacement_hash,(p_control->>'review_due_at')::timestamptz,(p_control->>'expires_at')::timestamptz,
  CASE WHEN p_action='hold' THEN p_control->>'hold_reference' END,
  CASE WHEN p_action='hold' THEN (p_control->>'hold_until')::timestamptz END,
  CASE WHEN p_action='hold' THEN (p_control->>'hold_review_at')::timestamptz END)
 ON CONFLICT(record_kind,record_key) DO UPDATE SET state=excluded.state,purpose=excluded.purpose,assessment_reference=excluded.assessment_reference,
  content_hash=excluded.content_hash,reviewed_at=clock_timestamp(),review_due_at=excluded.review_due_at,expires_at=excluded.expires_at,
  hold_reference=excluded.hold_reference,hold_until=excluded.hold_until,hold_review_at=excluded.hold_review_at,
  erasure_clearances=CASE WHEN p_action='remove' THEN '{}'::jsonb ELSE admin_record_controls.erasure_clearances END,
  subject_ids=CASE WHEN p_action='remove' THEN '{}'::bigint[] ELSE ARRAY(SELECT DISTINCT unnest(admin_record_controls.subject_ids||excluded.subject_ids)) END;
 -- A redaction/correction is NOT automatically a clearance for account
 -- erasure. Clearance is specific to this person, this body hash and a
 -- separately documented erasure assessment. Later edits invalidate it.
 IF p_control->>'erasure_cleared'='true' THEN
  IF p_user IS NULL OR p_action NOT IN ('redact','correct','retain','release_hold') OR replacement_hash IS NULL
   OR coalesce(length(btrim(p_control->>'erasure_review_reference')),0)=0 THEN RAISE EXCEPTION 'erasure_assessment_required'; END IF;
  UPDATE admin_record_controls SET erasure_clearances=erasure_clearances||jsonb_build_object(p_user::text,
   jsonb_build_object('hash',replacement_hash,'reference',p_control->>'erasure_review_reference')) WHERE record_kind=p_kind AND record_key=p_key;
 END IF;
 -- Evidence records the task/action only, never a copy of redacted text.
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT p_actor,tier,'admin_record_review','platform',p_task::text,jsonb_build_object('kind',p_kind,'action',p_action,'assessment',assessment) FROM privileged_accounts WHERE id=p_actor;
END $$;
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
  'overdueReviews',(SELECT count(*) FROM admin_record_controls WHERE state<>'removed' AND review_due_at<=clock_timestamp()));
END $$;
REVOKE ALL ON FUNCTION public.admin_json_mentions_subject_v1(jsonb,bigint,text,text,text),public.admin_privacy_candidates_internal_v1(bigint),public.assert_legal_admin_task_v1(uuid,uuid,bigint,text),public.admin_privacy_candidates_v1(uuid,uuid,bigint),public.admin_record_hash_v1(text,text),public.apply_admin_record_review_v1(uuid,uuid,bigint,text,text,text,text,jsonb,jsonb),public.prune_reviewed_admin_records_v1(integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_privacy_candidates_v1(uuid,uuid,bigint),public.apply_admin_record_review_v1(uuid,uuid,bigint,text,text,text,text,jsonb,jsonb),public.prune_reviewed_admin_records_v1(integer) TO service_role;
-- Operator provisioning uses a database-owner command, never a public endpoint.
-- A task's assignment is not proof of identity: the reference must point to an
-- actual completed assessment in the restricted case register.
CREATE OR REPLACE FUNCTION public.create_legal_admin_task_v1(p_actor uuid,p_purpose text,p_user bigint,p_email_hash text,p_case text,p_identity text,p_expires timestamptz)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE task uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin','mod'))
 OR (p_purpose<>'safety_case' AND NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND tier IN ('root','admin')))
 OR (p_purpose IN ('privacy_request','retention_review') AND NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND tier='root'))
 THEN RAISE EXCEPTION 'task_actor_not_authorized'; END IF;
 IF coalesce(length(btrim(p_case)),0)=0 OR p_expires<=clock_timestamp() OR p_expires>clock_timestamp()+interval '7 days' THEN RAISE EXCEPTION 'bounded_task_required'; END IF;
 INSERT INTO legal_admin_tasks(case_reference,actor_account_id,purpose,subject_user_id,lookup_email_hash,identity_review_reference,expires_at)
 VALUES(p_case,p_actor,p_purpose,p_user,p_email_hash,p_identity,p_expires) RETURNING id INTO task;
 INSERT INTO privilege_audit_log(actor_kind,action_type,target_type,target_id,payload)
 VALUES('system','legal_task_provisioned','platform',task::text,jsonb_build_object('purpose',p_purpose,'authority','restricted_database_operator'));
 RETURN task;
END $$;
-- Global review inventory has stable keyset pagination and contains NO bodies.
CREATE OR REPLACE FUNCTION public.admin_retention_inventory_v1(p_task uuid,p_actor uuid,p_after text DEFAULT '',p_limit integer DEFAULT 100)
RETURNS SETOF jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM assert_legal_admin_task_v1(p_task,p_actor,NULL,'retention_review');
 IF p_limit<1 OR p_limit>500 THEN RAISE EXCEPTION 'invalid_batch_limit'; END IF;
 RETURN QUERY WITH records AS (
 SELECT 'note' kind,id::text key,created_at FROM user_case_notes
 UNION ALL SELECT 'audit',id::text,created_at FROM privilege_audit_log
 UNION ALL SELECT 'audience',day::text,day::timestamptz FROM platform_audience_daily
 ) SELECT jsonb_build_object('kind',r.kind,'key',r.key,'cursor',r.kind||':'||r.key,'createdAt',r.created_at,
 'hash',admin_record_hash_v1(r.kind,r.key),'review',to_jsonb(c)-'subject_ids'-'erasure_clearances')
 FROM records r LEFT JOIN admin_record_controls c ON c.record_kind=r.kind AND c.record_key=r.key
 WHERE r.kind||':'||r.key>p_after ORDER BY r.kind||':'||r.key LIMIT p_limit;
END $$;
CREATE OR REPLACE FUNCTION public.assert_admin_erasure_ready_v1(p_request bigint,p_token uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE request account_deletion_requests; candidate jsonb; c admin_record_controls; exceptions jsonb;
BEGIN
 SELECT * INTO request FROM account_deletion_requests WHERE id=p_request AND claim_token=p_token AND status='purging' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 SELECT r.exceptions INTO exceptions FROM account_copy_reviews r WHERE request_id=p_request AND inventory_complete AND copy_actions_complete AND next_review_at>clock_timestamp();
 -- The caller's purge transaction locks these tables against concurrent new
 -- identifiable writes. This check is also available before external cleanup.
 FOR candidate IN SELECT * FROM admin_privacy_candidates_internal_v1(request.cleanup_user_id) LOOP
  SELECT * INTO c FROM admin_record_controls WHERE record_kind=candidate->>'kind' AND record_key=candidate->>'key';
  IF NOT FOUND OR c.content_hash IS DISTINCT FROM candidate->>'hash' OR c.review_due_at<=clock_timestamp() THEN RAISE EXCEPTION 'admin_records_review_required'; END IF;
  IF c.state NOT IN ('held','removed') AND c.erasure_clearances->request.cleanup_user_id::text->>'hash'=candidate->>'hash' THEN CONTINUE; END IF;
  -- Continued aggregate retention and narrow necessary evidence holds are
  -- exceptions, NOT an assertion that identifiable text was erased.
  IF ((c.state='held' AND c.hold_until>clock_timestamp() AND c.hold_review_at>clock_timestamp())
      OR (c.record_kind='audience' AND c.state='reviewed' AND c.expires_at>clock_timestamp()))
   AND EXISTS(SELECT 1 FROM jsonb_array_elements(coalesce(exceptions,'[]')) x
      WHERE x->>'kind'=c.record_kind AND x->>'key'=c.record_key AND x->>'hash'=c.content_hash
       AND x->>'assessmentReference'=c.assessment_reference AND length(btrim(x->>'reason'))>0)
  THEN CONTINUE; END IF;
  RAISE EXCEPTION 'admin_records_erasure_or_hold_required';
 END LOOP;
END $$;
CREATE OR REPLACE FUNCTION public.case_note_task_v1(p_task uuid,p_actor uuid,p_user bigint,p_action text,p_note bigint DEFAULT NULL,p_body text DEFAULT NULL,p_pinned boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,extensions AS $$
DECLARE a privileged_accounts; t legal_admin_tasks; rule admin_retention_rules; n user_case_notes; c admin_record_controls; answer jsonb;
BEGIN
 SELECT * INTO a FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin','mod');
 IF NOT FOUND THEN RAISE EXCEPTION 'case_capability_required'; END IF;
 SELECT * INTO rule FROM admin_retention_rules WHERE purpose='safety_case' AND enabled;
 IF NOT FOUND THEN RAISE EXCEPTION 'case_notes_not_approved'; END IF;
 SELECT * INTO t FROM legal_admin_tasks WHERE id=p_task AND actor_account_id=p_actor AND purpose='safety_case'
  AND subject_user_id=p_user AND closed_at IS NULL AND expires_at>clock_timestamp();
 IF NOT FOUND THEN RAISE EXCEPTION 'case_task_not_authorized'; END IF;
 PERFORM 1 FROM rora WHERE id=p_user AND NOT account_is_hidden(id) FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'case_subject_unavailable'; END IF;
 IF p_action='list' THEN
  SELECT coalesce(jsonb_agg(to_jsonb(rows)),'[]') INTO answer FROM (
   SELECT note_row.* FROM user_case_notes note_row JOIN admin_record_controls ctrl ON ctrl.record_kind='note' AND ctrl.record_key=note_row.id::text
   WHERE note_row.user_id=p_user AND ctrl.state IN ('reviewed','cleared') AND ctrl.review_due_at>clock_timestamp() AND ctrl.expires_at>clock_timestamp()
    AND ctrl.content_hash=admin_record_hash_v1('note',note_row.id::text) ORDER BY note_row.pinned DESC,note_row.created_at DESC LIMIT 200) rows;
 ELSIF p_action='create' THEN
  IF length(btrim(p_body)) NOT BETWEEN 1 AND 4000 OR p_body IS NULL THEN RAISE EXCEPTION 'invalid_note_body'; END IF;
  INSERT INTO user_case_notes(user_id,author_account_id,author_username,author_tier,body,pinned)
   VALUES(p_user,a.id,a.username,a.tier,btrim(p_body),p_pinned) RETURNING * INTO n;
 ELSE
  IF p_action='remove' AND a.tier NOT IN ('admin','root') THEN RAISE EXCEPTION 'case_capability_required'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('admin-record:note:'||p_note::text,0));
  SELECT * INTO n FROM user_case_notes WHERE id=p_note AND user_id=p_user FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'note_not_found'; END IF;
  SELECT * INTO c FROM admin_record_controls WHERE record_kind='note' AND record_key=p_note::text;
  IF NOT FOUND OR c.state NOT IN ('reviewed','cleared') OR c.content_hash IS DISTINCT FROM admin_record_hash_v1('note',p_note::text)
    OR c.review_due_at<=clock_timestamp() OR c.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'note_review_required'; END IF;
  IF p_action='pin' THEN UPDATE user_case_notes SET pinned=p_pinned WHERE id=p_note RETURNING * INTO n;
  ELSIF p_action='remove' THEN DELETE FROM user_case_notes WHERE id=p_note;
  ELSE RAISE EXCEPTION 'invalid_note_action'; END IF;
 END IF;
 IF p_action='create' THEN
  INSERT INTO admin_record_controls(record_kind,record_key,subject_ids,state,purpose,assessment_reference,content_hash,review_due_at,expires_at)
   VALUES('note',n.id::text,ARRAY[p_user],'reviewed','safety_case',t.case_reference,admin_record_hash_v1('note',n.id::text),
    clock_timestamp()+make_interval(days=>rule.review_days),clock_timestamp()+make_interval(days=>rule.retention_days));
 ELSIF p_action='pin' THEN
  UPDATE admin_record_controls SET content_hash=admin_record_hash_v1('note',n.id::text),erasure_clearances='{}'
   WHERE record_kind='note' AND record_key=n.id::text;
 ELSIF p_action='remove' THEN
  UPDATE admin_record_controls SET state='removed',subject_ids='{}',content_hash=NULL,erasure_clearances='{}' WHERE record_kind='note' AND record_key=n.id::text;
 END IF;
 -- Atomic with mutation and also required before returning a read.
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 VALUES(a.id,a.tier,'case_note_'||p_action,'platform',t.id::text,jsonb_build_object('noteId',n.id,'purpose','safety_case'));
 RETURN CASE WHEN p_action='list' THEN jsonb_build_object('notes',answer) WHEN p_action='remove' THEN '{"deleted":true}'::jsonb ELSE jsonb_build_object('note',to_jsonb(n)) END;
END $$;
-- Only the owner-level operator provisions tasks. Normal service access cannot
-- create its own justification, enable a retention purpose, or read raw review
-- candidates without the separately assigned task authority.
REVOKE ALL ON FUNCTION public.create_legal_admin_task_v1(uuid,text,bigint,text,text,text,timestamptz),public.admin_retention_inventory_v1(uuid,uuid,text,integer),public.assert_admin_erasure_ready_v1(bigint,uuid),public.case_note_task_v1(uuid,uuid,bigint,text,bigint,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.admin_retention_inventory_v1(uuid,uuid,text,integer),public.assert_admin_erasure_ready_v1(bigint,uuid),public.case_note_task_v1(uuid,uuid,bigint,text,bigint,text,boolean) TO service_role;

COMMIT;
