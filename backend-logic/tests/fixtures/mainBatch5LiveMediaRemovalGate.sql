-- Live definitions read 2026-10-18 (READ ONLY transaction, pg_get_functiondef) for the MAIN-B5 D6 disposable proof:
-- the byte-removal gate D6 patches, and the storage fence it calls.
CREATE OR REPLACE FUNCTION public.touch_media_fence_v1(p_bucket text, p_key text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE result text;
BEGIN
 INSERT INTO media_storage_fences(bucket,object_key) VALUES(p_bucket,p_key)
 ON CONFLICT(bucket,object_key) DO UPDATE SET epoch=media_storage_fences.epoch+1,updated_at=clock_timestamp()
 RETURNING state INTO result;
 RETURN result;
END $function$
;
CREATE OR REPLACE FUNCTION public.begin_media_storage_removal_v1(p_bucket text, p_key text, p_kind text DEFAULT NULL::text, p_id text DEFAULT NULL::text, p_token uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid bigint;
BEGIN
 IF p_bucket IS NULL OR p_key IS NULL OR p_key='' THEN RAISE EXCEPTION 'invalid_media_object'; END IF;
 IF p_kind='account' THEN
  SELECT cleanup_user_id INTO uid FROM account_deletion_requests WHERE id=p_id::bigint AND claim_token=p_token AND status='purging' AND purge_after<=clock_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 ELSIF p_kind='main_thread' THEN
  IF EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=p_id::bigint AND closed_at IS NULL)
   OR NOT EXISTS(SELECT 1 FROM media_removal_steps WHERE kind='main_thread' AND entity_id=p_id AND completed_at IS NULL)
  THEN RAISE EXCEPTION 'thread_still_available'; END IF;
 ELSIF p_kind IS NOT NULL THEN RAISE EXCEPTION 'unsupported_media_removal_context';
 END IF;
 IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'media_safety_evidence_hold'; END IF;
 IF EXISTS(SELECT 1 FROM copyright_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'media_evidence_hold'; END IF;
 PERFORM touch_media_fence_v1(p_bucket,p_key);
 -- Recheck after the storage lock: a hold may have committed while waiting.
 IF EXISTS(SELECT 1 FROM safety_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'media_safety_evidence_hold'; END IF;
 IF EXISTS(SELECT 1 FROM copyright_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'media_evidence_hold'; END IF;
 IF EXISTS(SELECT 1 FROM media_storage_references r WHERE r.bucket=p_bucket AND r.object_key=p_key AND r.active
  AND NOT(coalesce(p_kind='account' AND r.owner_user_id=uid,false) OR coalesce(p_kind='main_thread' AND r.source_table='main_messages' AND r.scope_id=p_id,false)))
 THEN RETURN 'retained_current_reference'; END IF;
 UPDATE media_storage_fences SET state='removing',started_at=coalesce(started_at,clock_timestamp()),updated_at=clock_timestamp()
  WHERE bucket=p_bucket AND object_key=p_key AND state<>'removed';
 UPDATE owned_media_objects SET deleted_at=coalesce(deleted_at,clock_timestamp()) WHERE bucket=p_bucket AND object_key=p_key;
 RETURN 'removing';
END $function$
;
-- and the existing child-safety case writers (open, record the NCMEC reference).
CREATE OR REPLACE FUNCTION public.open_child_safety_case_v1(p_actor uuid, p_subject_type text, p_subject_id text, p_assessment text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE existing text; new_ref text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_subject_id IS NULL OR btrim(p_subject_id) = '' THEN RAISE EXCEPTION 'subject_required'; END IF;
  IF p_assessment IS NULL OR length(btrim(p_assessment)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'assessment_reference_required';
  END IF;

  SELECT case_reference INTO existing FROM child_safety_cases
   WHERE subject_type=p_subject_type AND subject_id=p_subject_id
     AND state NOT IN ('resolved','closed_no_escalation')
   LIMIT 1;
  IF FOUND THEN RETURN existing; END IF;

  new_ref := 'RORA-' || gen_random_uuid()::text;
  INSERT INTO child_safety_cases(case_reference, subject_type, subject_id, opened_by, assessment_ref, state)
  VALUES (new_ref, p_subject_type, p_subject_id, p_actor, btrim(p_assessment), 'open');
  RETURN new_ref;
END $function$
;
CREATE OR REPLACE FUNCTION public.record_child_safety_report_v1(p_case text, p_actor uuid, p_reference text, p_reported timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE c child_safety_cases;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_reference IS NULL OR length(btrim(p_reference)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'external_reference_required';
  END IF;
  IF p_reported IS NULL OR p_reported > clock_timestamp() THEN
    RAISE EXCEPTION 'report_time_must_be_actual';
  END IF;

  SELECT * INTO c FROM child_safety_cases WHERE case_reference=p_case FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'case_not_found'; END IF;
  -- Recording the same submission twice is a no-op, not a second report.
  IF c.external_report_status <> 'not_reported' THEN RETURN c.external_reported_at; END IF;

  UPDATE child_safety_cases
     SET external_report_status='reported',
         external_report_reference=btrim(p_reference),
         external_reported_at=p_reported,
         reported_by=p_actor,
         state=CASE WHEN state IN ('resolved','closed_no_escalation') THEN state ELSE 'awaiting_external_report' END,
         updated_at=now()
   WHERE case_reference=p_case;
  RETURN p_reported;
END $function$
;
