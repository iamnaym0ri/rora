-- Rollback of PLATFORM-SWEEP 20 (CS-6 G2, a message's exhausted scan ends as 'failed').
-- Restores the six patched definitions to their live 31 Oct md5s exactly (each refuses, changing nothing, if its
-- function drifted after 20), then drops media_safety_fail_message_admission_v1. The state constraint goes back
-- to the six old states ONLY when no admission is 'failed': rows are never deleted or rewritten here, so with a
-- failed row present the constraint keeps 'failed' (a NOTICE says how many) and those messages stay undelivered
-- (the restored writers and guards treat an unknown state as not releasable: release needs checking,
-- awaiting_review or refused; the restored guards no longer list it, so the operator decides those rows).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE FUNCTION pg_temp.ps20_unpatch(p_sig text, p_live_md5 text, p_anchors text[], p_replacements text[], p_counts int[])
 RETURNS text LANGUAGE plpgsql AS $patch$
DECLARE def text := pg_get_functiondef(p_sig::regprocedure); restored text;
BEGIN
  IF position('PS-SWEEP 20 CS-6 G2' IN def) = 0 THEN RETURN 'not applied'; END IF;
  restored := def;
  FOR i IN REVERSE array_length(p_anchors, 1) .. 1 LOOP
    restored := replace(restored, p_replacements[i], p_anchors[i]);
  END LOOP;
  IF md5(restored) IS DISTINCT FROM p_live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 20 rollback refused: % restores to md5 % (expected %); it drifted after 20', p_sig, md5(restored), p_live_md5;
  END IF;
  EXECUTE restored;
  RETURN 'restored';
END
$patch$;

SELECT pg_temp.ps20_unpatch('public.media_safety_fail_job_v1(bigint,text,integer,text,integer,integer)', '9d26afac03429da9431b0f73ada1ba70',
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
SELECT pg_temp.ps20_unpatch('public.media_safety_apply_automated_decision_v1(bigint,text,integer,uuid,text,uuid,jsonb)', '854d1d1b222d3c4a2301898f9dbad099',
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
SELECT pg_temp.ps20_unpatch('public.media_safety_release_guard_v1()', 'd8e5fb2465356e204436d681d5260ead',
ARRAY[$a$a.state IN ('checking','awaiting_review','refused'))$a$],
ARRAY[$r$a.state IN ('checking','awaiting_review','refused','failed') /* PS-SWEEP 20 CS-6 G2 */)$r$], ARRAY[1]);
SELECT pg_temp.ps20_unpatch('public.media_safety_held_target_v1()', '17e03f35b3f310efec7aa3e3edf167ae',
ARRAY[$a$a.state IN ('checking','awaiting_review','refused'))$a$],
ARRAY[$r$a.state IN ('checking','awaiting_review','refused','failed') /* PS-SWEEP 20 CS-6 G2 */)$r$], ARRAY[1]);
SELECT pg_temp.ps20_unpatch('public.get_channel_hub_attachment_access_target(uuid,uuid)', 'b60c975a73378d55668784e17d089700',
ARRAY[$a$ma.state IN ('checking','awaiting_review','refused'))$a$],
ARRAY[$r$ma.state IN ('checking','awaiting_review','refused','failed') /* PS-SWEEP 20 CS-6 G2 */)$r$], ARRAY[1]);
SELECT pg_temp.ps20_unpatch('public.media_safety_human_decision_v1(uuid,uuid,uuid,text,text,text[],boolean,text,text)', 'fa8eb5d2761abb1d14e06de9da3aa227',
ARRAY[$a$IF a.state IN ('cancelled','superseded') OR (a.state = 'released' AND p_decision <> 'clear') THEN$a$],
ARRAY[$r$IF a.state IN ('cancelled','superseded','failed') /* PS-SWEEP 20 CS-6 G2 */ OR (a.state = 'released' AND p_decision <> 'clear') THEN$r$], ARRAY[1]);
DROP FUNCTION pg_temp.ps20_unpatch(text, text, text[], text[], int[]);

DROP FUNCTION IF EXISTS public.media_safety_fail_message_admission_v1(uuid, bigint, text, integer, text);
DROP FUNCTION IF EXISTS public.media_safety_pure_operational_hold_v1(uuid);

DO $rollback$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.media_admissions WHERE state = 'failed';
  IF n > 0 THEN
    RAISE NOTICE 'PS-SWEEP 20 rollback: % admission(s) are failed; the state constraint keeps ''failed'' (no row is rewritten)', n;
  ELSIF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.media_admissions'::regclass
                 AND conname = 'media_admissions_state_check' AND pg_get_constraintdef(oid) LIKE '%''failed''%') THEN
    ALTER TABLE public.media_admissions DROP CONSTRAINT media_admissions_state_check;
    ALTER TABLE public.media_admissions ADD CONSTRAINT media_admissions_state_check
      CHECK (state IN ('checking','awaiting_review','refused','released','cancelled','superseded'));
  END IF;
END
$rollback$;

COMMIT;
