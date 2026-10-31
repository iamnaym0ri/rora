-- PLATFORM-SWEEP 20 (CS-6 item 2 gap G2, PS-SAFE-API-912, P2; contract cs6-send-2026-10-31.3): a MESSAGE whose
-- media check could not be completed after the automatic retries ends terminally as admission state 'failed'.
-- It is never delivered, gets no bytes, no push, no inbox event and no human-queue entry, and the sender sees
-- "Couldn't be sent" (owner decision 31 Oct: "a scanner error is retried automatically, fails closed, then
-- shows Couldn't be sent"). Posts and slot subjects keep today's hold for a person.
--
-- TODAY. Both writers end an exhausted scan in a hold for a person (admission awaiting_review):
--   * media_safety_fail_job_v1: a job that fails (exception, malformed apply) its last attempt;
--   * media_safety_apply_automated_decision_v1: the worker's hold_review after its last attempt of a
--     provider or configuration failure (media_assessment.decide_subject's exhausted_failure).
-- The message then waits for a person who has nothing to look at, and the sender sees a normal sent message
-- forever.
--
-- WHAT THIS CHANGES:
--   1. media_admissions_state_check gains 'failed' (a superset: added NOT VALID, then validated; live 31 Oct:
--      38 rows, every one already valid).
--   2. media_safety_fail_message_admission_v1(admission, job, worker, attempt, failure), the one writer of
--      'failed': only a MESSAGE admission that is still checking and NOT child-safety restricted
--      (media_safety_admission_restricted_v1; a restricted one raises: a child-safety signal always goes to a
--      person). It sets state failed + hold_reason screening_unavailable; when the subject's state is exactly
--      the admission hold (soft_hidden + pending_review, no person's action) it becomes soft_hidden + CLEAN with
--      reason ['screening_unavailable']: still hidden from everyone, out of every queue (queues read
--      pending_review/flagged), and NOT a moderation outcome (removed/actioned are what count against an
--      account). Any other state stands untouched except its admission marker. It syncs the message envelope
--      and appends one moderation_events row (auto_flagged, admissionState failed, the job and attempt).
--   2b. media_safety_pure_operational_hold_v1(admission) (review R4): 'failed' only for a PURE operational hold;
--      a subject with a text escalation, a person's action or a policy code keeps the hold for a person.
--   3. media_safety_fail_job_v1: on the last attempt, a checking MESSAGE admission that is not restricted
--      and is a pure operational hold
--      goes to (2) instead of the hold for a person. Everything else is unchanged.
--   4. media_safety_apply_automated_decision_v1: a hold_review whose result says decision.exhausted = true
--      (the worker sets it only when every hold reason came from exhausted retries), with only operational
--      codes (screening_unavailable / required_capability_unavailable) in decision and suitability, no
--      child-safety match, suspicion or restricted review, no anomaly, and not restricted, on a MESSAGE subject,
--      goes to (2). An older worker never sends the flag (unchanged behaviour); an older database ignores it.
--   5. 'failed' joins the states that keep a message hidden: media_safety_release_guard_v1 (no visible
--      state while failed), media_safety_held_target_v1 (no inbox event), get_channel_hub_attachment_access_target
--      (no bytes; its v2 from 19 lists it already).
--   6. media_safety_human_decision_v1: a failed admission is final (review_conflict, like cancelled and
--      superseded). media_safety_release_v1 already refuses it (not_releasable), so nothing can deliver it.
--   The sender's Retry is a NEW operation (the client deletes the failed copy through the ordinary
--   owned-message delete): it is admitted and checked from the start.
--   Patches 3-6 are in place: each definition is read from the catalog, must have the md5 read on 31 Oct and
--   its one anchor exactly once, else the migration refuses and changes nothing; a second run finds the
--   marker and changes nothing. Owner, SECURITY DEFINER, search_path and grants are kept.
--
-- AFFECTED RECORDS: none rewritten (live 31 Oct: no admission is checking; 38 rows, states awaiting_review 3,
-- released 35). LOCKS: ALTER TABLE ... ADD CONSTRAINT NOT VALID takes a brief ACCESS EXCLUSIVE lock on
-- media_admissions, VALIDATE a SHARE UPDATE EXCLUSIVE scan of 38 rows; function replacements are catalog-only.
-- SENSITIVITY: SENSITIVE (a constraint on an existing table; moderation and media-safety writers; it changes
-- what a scanner failure does to a message). Pre-approved (owner A3). It only ever withholds: nothing it adds
-- can deliver or reveal anything.
-- COMPATIBILITY: the API's owner view gains admission.state 'failed' (shared/mediaAdmission.js, the read
-- filter); the worker (embed-worker) gains decision.exhausted and the outcome screening_failed. Both sides
-- tolerate the other being older.
-- VERIFY (live, after apply): the constraint lists 'failed'; the six md5s equal the patched md5s the proof
-- prints; the new function is SECURITY DEFINER with EXECUTE for service_role and rora_media_worker only.
-- D-066: no table is created; the worker role's existing EXECUTE on the two writers is unchanged.
-- ROLLBACK: PLATFORM_SWEEP_2026-10-31_20_screening_failed.rollback.sql restores every live md5 exactly and
-- drops the new function. A 'failed' row that exists by then keeps its state: the rollback then keeps the
-- constraint's 'failed' value (it never deletes or rewrites a row) and says so.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.media_admissions'::regclass
                  AND conname = 'media_admissions_state_check' AND pg_get_constraintdef(oid) LIKE '%''failed''%') THEN
    ALTER TABLE public.media_admissions DROP CONSTRAINT IF EXISTS media_admissions_state_check;
    ALTER TABLE public.media_admissions ADD CONSTRAINT media_admissions_state_check
      CHECK (state IN ('checking','awaiting_review','refused','released','cancelled','superseded','failed')) NOT VALID;
    ALTER TABLE public.media_admissions VALIDATE CONSTRAINT media_admissions_state_check;
  END IF;
END
$migration$;

-- PS-SWEEP review R4 (iMac #1500): 'failed' is only for a PURE operational hold. The subject's state must still be
-- exactly the admission's own hold: soft_hidden + pending_review, no person's action or clear, no text
-- escalation (decisionService marks it admissionTextEscalatedAt and quarantines or removes), and only
-- operational codes or the admission's own hold reason. Anything else is a separate review and keeps today's
-- hold for a person (awaiting_review), where the held-media queue and human decisions still reach it.
-- NULL-safe: an undecidable state counts as not pure (the person's queue), never as pure.
CREATE OR REPLACE FUNCTION public.media_safety_pure_operational_hold_v1(p_admission_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT coalesce((
    SELECT NOT EXISTS (
      SELECT 1 FROM public.moderation_subject_state st
       WHERE st.subject_type = a.subject_type AND st.subject_id = a.subject_id
         AND NOT coalesce(
               st.visibility_state = 'soft_hidden' AND st.decision_state = 'pending_review' AND st.actioned_by IS NULL
           AND NOT (coalesce(st.metadata, '{}'::jsonb) ?| ARRAY['admissionTextEscalatedAt','humanClearedAt'])
           AND jsonb_typeof(coalesce(st.reason_codes, '[]'::jsonb)) = 'array'
           AND coalesce(st.reason_codes, '[]'::jsonb) <@ ('["screening_unavailable","required_capability_unavailable","coverage_incomplete","unsupported_media_class","external_media_unverified"]'::jsonb
                 || CASE WHEN a.hold_reason IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(a.hold_reason) END), false))
      FROM public.media_admissions a WHERE a.id = p_admission_id), false)
$function$;
REVOKE ALL ON FUNCTION public.media_safety_pure_operational_hold_v1(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_pure_operational_hold_v1(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.media_safety_fail_message_admission_v1(p_admission_id uuid, p_job_id bigint,
  p_worker_id text, p_attempt integer, p_failure text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE a public.media_admissions; mss public.moderation_subject_state; has_mss boolean;
  writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  SELECT * INTO a FROM public.media_admissions WHERE id = p_admission_id FOR UPDATE;
  IF NOT FOUND OR a.state IS DISTINCT FROM 'checking'
     OR a.subject_type NOT IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'admission_not_checking', 'admissionId', p_admission_id);
  END IF;
  IF public.media_safety_admission_restricted_v1(a.id) IS NOT FALSE THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS04', MESSAGE = 'screening_failure_restricted',
      DETAIL = 'a child-safety restricted admission is never ended as a scanner failure; a person reviews it';
  END IF;
  IF public.media_safety_pure_operational_hold_v1(a.id) IS NOT TRUE THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS04', MESSAGE = 'screening_failure_policy_hold',
      DETAIL = 'the subject carries a separate review (text escalation, a person''s action, a policy code); a person decides it';
  END IF;
  PERFORM set_config('rora.media_safety_writer', 'decision', true);
  UPDATE public.media_admissions SET state = 'failed', hold_reason = 'screening_unavailable', decided_at = clock_timestamp()
   WHERE id = a.id RETURNING * INTO a;
  SELECT * INTO mss FROM public.moderation_subject_state WHERE subject_type = a.subject_type AND subject_id = a.subject_id FOR UPDATE;
  has_mss := FOUND;
  IF has_mss THEN
    UPDATE public.moderation_subject_state SET
           decision_state = CASE WHEN mss.visibility_state = 'soft_hidden' AND mss.decision_state = 'pending_review' AND mss.actioned_by IS NULL
                                 THEN 'clean' ELSE decision_state END,
           reason_codes = CASE WHEN mss.visibility_state = 'soft_hidden' AND mss.decision_state = 'pending_review' AND mss.actioned_by IS NULL
                               THEN '["screening_unavailable"]'::jsonb ELSE reason_codes END,
           metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('admission', coalesce(metadata -> 'admission', '{}'::jsonb)
             || jsonb_build_object('admissionId', a.id, 'state', 'failed', 'revision', a.revision)),
           updated_at = clock_timestamp()
     WHERE id = mss.id;
  END IF;
  PERFORM set_config('rora.media_safety_writer', writer, true);
  PERFORM public.media_safety_sync_envelope_v1(a.id);
  INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes)
  VALUES (a.subject_type, a.subject_id, 'auto_flagged', 'system', left(coalesce(p_worker_id, ''), 120),
    jsonb_build_object('visibility', mss.visibility_state, 'decision', mss.decision_state, 'admissionState', 'checking'),
    jsonb_build_object('admissionState', 'failed', 'admissionId', a.id, 'revision', a.revision,
      'automation', jsonb_build_object('jobId', p_job_id, 'workerId', p_worker_id, 'attempt', p_attempt, 'failure', left(coalesce(p_failure, ''), 120))),
    '["screening_unavailable"]'::jsonb);
  RETURN jsonb_build_object('outcome', 'screening_failed', 'admissionId', a.id, 'reason', 'screening_unavailable');
END
$function$;
REVOKE ALL ON FUNCTION public.media_safety_fail_message_admission_v1(uuid, bigint, text, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_fail_message_admission_v1(uuid, bigint, text, integer, text) TO service_role;
DO $grant$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_media_worker') THEN
    GRANT EXECUTE ON FUNCTION public.media_safety_fail_message_admission_v1(uuid, bigint, text, integer, text) TO rora_media_worker;
  END IF;
END
$grant$;

-- One anchored, md5-guarded in-place patch per function (refuses on drift; a re-run is a no-op).
CREATE FUNCTION pg_temp.ps20_patch(p_sig text, p_live_md5 text, p_anchors text[], p_replacements text[], p_counts int[])
 RETURNS text LANGUAGE plpgsql AS $patch$
DECLARE def text := pg_get_functiondef(p_sig::regprocedure); patched text; hits int;
BEGIN
  IF position('PS-SWEEP 20 CS-6 G2' IN def) > 0 THEN RETURN 'already applied'; END IF;
  IF md5(def) IS DISTINCT FROM p_live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 20 refused: % md5 is % (expected %); the live function drifted', p_sig, md5(def), p_live_md5;
  END IF;
  patched := def;
  FOR i IN 1 .. array_length(p_anchors, 1) LOOP
    hits := (length(def) - length(replace(def, p_anchors[i], ''))) / length(p_anchors[i]);
    IF hits IS DISTINCT FROM p_counts[i] THEN
      RAISE EXCEPTION 'PS-SWEEP 20 refused: % anchor % occurs % times (expected %)', p_sig, i, hits, p_counts[i];
    END IF;
    patched := replace(patched, p_anchors[i], p_replacements[i]);
  END LOOP;
  EXECUTE patched;
  RETURN 'patched';
END
$patch$;

-- 3. The job writer's last attempt.
SELECT pg_temp.ps20_patch('public.media_safety_fail_job_v1(bigint,text,integer,text,integer,integer)', '9d26afac03429da9431b0f73ada1ba70',
ARRAY[$a$    IF a.id IS NOT NULL AND a.state = 'checking' THEN
$a$],
ARRAY[$r$    IF a.id IS NOT NULL AND a.state = 'checking' AND a.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message')
       AND public.media_safety_admission_restricted_v1(a.id) IS FALSE
       AND public.media_safety_pure_operational_hold_v1(a.id) IS TRUE THEN
      /* PS-SWEEP 20 CS-6 G2: a message ends as 'failed' (never delivered), not in a person's queue */
      RETURN public.media_safety_fail_message_admission_v1(a.id, j.id, p_worker_id, j.attempts, left(coalesce(p_error, ''), 120));
    END IF;
    IF a.id IS NOT NULL AND a.state = 'checking' THEN
$r$], ARRAY[1]);

-- 4. The decision writer's exhausted hold.
SELECT pg_temp.ps20_patch('public.media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)', '854d1d1b222d3c4a2301898f9dbad099',
ARRAY[$a$  IF action = 'hold_review' THEN
    reason := coalesce(reason, CASE WHEN jsonb_array_length(codes) > 0 THEN codes ->> 0 END, 'awaiting_human_review');$a$, $b$             reason_codes = CASE WHEN jsonb_array_length(codes) > 0 THEN codes ELSE jsonb_build_array(reason) END,$b$],
ARRAY[$r$  /* PS-SWEEP 20 CS-6 G2: exhausted retries on a message end as 'failed', never in a person's queue */
  IF action = 'hold_review' AND reason IS NULL AND anomaly IS NULL
     AND a.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message')
     AND r -> 'decision' -> 'exhausted' = 'true'::jsonb
     AND jsonb_typeof(r -> 'decision' -> 'reasonCodes') = 'array' AND jsonb_array_length(r -> 'decision' -> 'reasonCodes') > 0
     AND (r -> 'decision' -> 'reasonCodes') <@ '["screening_unavailable","required_capability_unavailable"]'::jsonb
     AND codes <@ '["screening_unavailable","required_capability_unavailable"]'::jsonb
     AND coalesce(r -> 'childSafety' ->> 'status', 'not_screened') NOT IN ('match','suspicion')
     AND r -> 'childSafety' -> 'restrictedReview' IS DISTINCT FROM 'true'::jsonb
     AND public.media_safety_admission_restricted_v1(a.id) IS FALSE
     AND public.media_safety_pure_operational_hold_v1(a.id) IS TRUE THEN
    PERFORM set_config('rora.media_safety_writer', writer, true);
    outcome := public.media_safety_fail_message_admission_v1(a.id, j.id, p_worker_id, j.attempts, 'exhausted_retries');
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', outcome ->> 'outcome'), updated_at = now() WHERE id = j.id;
    RETURN outcome;
  END IF;
  IF action = 'hold_review' THEN
    reason := coalesce(reason, CASE WHEN jsonb_array_length(codes) > 0 THEN codes ->> 0 END, 'awaiting_human_review');$r$, $s$             reason_codes = (SELECT coalesce(jsonb_agg(DISTINCT x), '[]'::jsonb) FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(reason_codes) = 'array' THEN reason_codes ELSE '[]'::jsonb END || CASE WHEN jsonb_array_length(codes) > 0 THEN codes ELSE jsonb_build_array(reason) END) x), /* PS-SWEEP 20 review R4: a separate review's codes are kept, never replaced */$s$], ARRAY[1, 2]);

-- 5. 'failed' keeps a message hidden.
SELECT pg_temp.ps20_patch('public.media_safety_release_guard_v1()', 'd8e5fb2465356e204436d681d5260ead',
ARRAY[$a$a.state IN ('checking','awaiting_review','refused'))$a$],
ARRAY[$r$a.state IN ('checking','awaiting_review','refused','failed') /* PS-SWEEP 20 CS-6 G2 */)$r$], ARRAY[1]);
SELECT pg_temp.ps20_patch('public.media_safety_held_target_v1()', '17e03f35b3f310efec7aa3e3edf167ae',
ARRAY[$a$a.state IN ('checking','awaiting_review','refused'))$a$],
ARRAY[$r$a.state IN ('checking','awaiting_review','refused','failed') /* PS-SWEEP 20 CS-6 G2 */)$r$], ARRAY[1]);
SELECT pg_temp.ps20_patch('public.get_channel_hub_attachment_access_target(uuid,uuid)', 'b60c975a73378d55668784e17d089700',
ARRAY[$a$ma.state IN ('checking','awaiting_review','refused'))$a$],
ARRAY[$r$ma.state IN ('checking','awaiting_review','refused','failed') /* PS-SWEEP 20 CS-6 G2 */)$r$], ARRAY[1]);

-- 6. A failed admission is final for people too.
SELECT pg_temp.ps20_patch('public.media_safety_human_decision_v1(uuid,uuid,uuid,text,text,text[],boolean,text,text)', 'fa8eb5d2761abb1d14e06de9da3aa227',
ARRAY[$a$IF a.state IN ('cancelled','superseded') OR (a.state = 'released' AND p_decision <> 'clear') THEN$a$],
ARRAY[$r$IF a.state IN ('cancelled','superseded','failed') /* PS-SWEEP 20 CS-6 G2 */ OR (a.state = 'released' AND p_decision <> 'clear') THEN$r$], ARRAY[1]);

DROP FUNCTION pg_temp.ps20_patch(text, text, text[], text[], int[]);

COMMIT;
