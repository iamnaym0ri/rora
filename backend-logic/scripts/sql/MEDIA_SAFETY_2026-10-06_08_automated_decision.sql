-- Media safety 08: the worker's attributable writer (contract §3.6) and the
-- job functions it needs, so the worker never writes moderation tables directly.
--
--   media_safety_active_policy_v1() -> jsonb
--     {id, version, mappingVersion, mediaSafety:<policy_config.mediaSafety>} of the active policy (NULL if none)
--   media_safety_claim_jobs_v1(p_worker_id text, p_limit int = 4, p_classes text[] = NULL) -> SETOF jsonb
--     claims pending admission jobs whose admission is still `checking`
--     (FOR UPDATE SKIP LOCKED, attempts+1, one claimed job per subject); jobs
--     of admissions no longer checking are marked skipped; stale claims (>10 min)
--     return to pending. Each element: {jobId, attempt, admissionId, revision,
--     subjectType, subjectId, ownerUserId, requiredCapabilities, objects,
--     policyVersionId, mappingVersion, admittedAt, holdReason}
--   media_safety_fail_job_v1(p_job_id bigint, p_worker_id text, p_attempt int, p_error text,
--                            p_retry_seconds int = 120, p_max_attempts int = 8) -> jsonb
--     service failure (not a content decision): back to pending with backoff;
--     after p_max_attempts the admission waits for a person
--     (awaiting_review, screening_unavailable) -- never released, never refused.
--   media_safety_apply_automated_decision_v1(p_job_id bigint, p_worker_id text, p_attempt int,
--     p_admission_id uuid, p_revision text, p_policy_version_id uuid, p_result jsonb) -> jsonb
--
-- apply_automated_decision checks, in one transaction (admission row, then job
-- row, then subject state -- the lock order every media-safety writer uses):
--   * the job claim (status claimed, claimed_by, attempts) and that the job
--     belongs to this admission;
--   * revision, subject and object digests (stale otherwise);
--   * the policy version is active and is the one the result names;
--   * human precedence -> human_decision_preserved (job done, nothing else
--     changes) when a person's decision covers this revision:
--       media_admissions.human_decision.revision = this revision, or
--       the subject's state carries a person's action (moderation_subject_state
--       .actioned_by, or metadata.humanClearedAt) -- a revision hold clears both
--       when it re-hides a visible subject, so they cover the revision they remain on;
--   * a restricted child-safety code (on the subject, or in the admission's own
--     hold_reason / assessment: media_safety_admission_restricted_v1) or an open
--     case -> human_decision_preserved (the worker changes nothing on it);
--   * races with media_safety_human_decision_v1: both lock the admission row
--     first. If the person's decision commits first, the admission is no
--     longer `checking` and this returns stale (reason admission_<state>), or
--     already_released after a clear; if the worker commits first, the person's
--     decision applies to the worker's outcome (or answers already_released).
--   * a general classifier never produces a restricted code: one without a
--     completed child_safety.* capability is dropped and the item held for a person;
--   * `release` only when every required capability is completed + pass, the
--     verdict is pass and the decision is complete; otherwise pending -> retry,
--     failed / unavailable / manual -> hold_review (unscreened is never clean).
-- Actions: release (-> media_safety_release_v1), hold_review (subject
-- quarantined, awaiting_review), refuse (subject removed/actioned, refused),
-- retry (stays held, job available again after decision.retryAfterSeconds:
-- a number or numeric string, decimals rounded up, clamped to [5, 3600],
-- default 60). A retry while a provider is still working (any capability
-- `pending`, e.g. a Video Intelligence operation being polled) gives the
-- claim's attempt back -- polling never spends the failure budget, which
-- media_safety_fail_job_v1 enforces (default 8) for real failures; the count
-- of such polls is kept in the job result (pollRetries). Any other retry counts.
-- Writes moderation_events with actor_type `system` and new_state.automation =
-- {jobId, workerId, attempt, revision, digests, policyVersionId, mappingVersion}.
-- Returns {outcome, admissionId, action, ...}; outcome in released |
-- held_for_review | refused | retry_scheduled | human_decision_preserved |
-- stale | already_released | <release outcomes>.
--
-- Rollback: MEDIA_SAFETY_2026-10-06_08_automated_decision.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_08_automated_decision.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.media_safety_active_policy_v1()
 RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT jsonb_build_object('id', p.id, 'version', p.version,
    'mappingVersion', p.policy_config -> 'mediaSafety' ->> 'mappingVersion', 'mediaSafety', p.policy_config -> 'mediaSafety')
    FROM public.moderation_policy_versions p WHERE p.is_active
   ORDER BY p.activated_at DESC NULLS LAST, p.created_at DESC LIMIT 1
$$;

-- Keep the message row's envelope state in step with the ledger (owner view).
CREATE OR REPLACE FUNCTION public.media_safety_sync_envelope_v1(p_admission_id uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE a public.media_admissions; writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  SELECT * INTO a FROM public.media_admissions WHERE id = p_admission_id;
  IF NOT FOUND OR a.subject_type NOT IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN RETURN; END IF;
  PERFORM set_config('rora.media_safety_writer', 'hold', true);
  IF a.subject_type = 'main_dm_message' THEN
    UPDATE public.main_messages SET meta = jsonb_set(meta, '{mediaAdmission}', (meta -> 'mediaAdmission') || jsonb_build_object('state', a.state))
     WHERE id::text = a.subject_id AND meta -> 'mediaAdmission' ->> 'admissionId' = a.id::text
       AND meta -> 'mediaAdmission' ->> 'state' IS DISTINCT FROM a.state;
  ELSIF a.subject_type = 'verse_dm_message' THEN
    UPDATE public.dm_messages SET media_admission = media_admission || jsonb_build_object('state', a.state)
     WHERE id::text = a.subject_id AND media_admission ->> 'admissionId' = a.id::text AND media_admission ->> 'state' IS DISTINCT FROM a.state;
  ELSE
    UPDATE public.verse_chat_messages SET media_admission = media_admission || jsonb_build_object('state', a.state)
     WHERE id::text = a.subject_id AND media_admission ->> 'admissionId' = a.id::text AND media_admission ->> 'state' IS DISTINCT FROM a.state;
  END IF;
  PERFORM set_config('rora.media_safety_writer', writer, true);
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_claim_jobs_v1(p_worker_id text, p_limit integer DEFAULT 4, p_classes text[] DEFAULT NULL)
 RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF p_worker_id IS NULL OR length(p_worker_id) NOT BETWEEN 1 AND 120 THEN RAISE EXCEPTION 'worker_id_required'; END IF;
  UPDATE public.moderation_media_jobs SET status = 'pending', claimed_by = NULL, claimed_at = NULL, updated_at = now()
   WHERE admission_id IS NOT NULL AND status = 'claimed' AND claimed_at < now() - interval '10 minutes';
  UPDATE public.moderation_media_jobs j SET status = 'skipped', updated_at = now(),
         result = coalesce(j.result, '{}'::jsonb) || jsonb_build_object('reason', 'admission_' || a.state)
    FROM public.media_admissions a
   WHERE j.admission_id = a.id AND j.status = 'pending' AND a.state <> 'checking';
  RETURN QUERY WITH due AS (
    SELECT j.id FROM public.moderation_media_jobs j JOIN public.media_admissions a ON a.id = j.admission_id
     WHERE j.status = 'pending' AND j.available_at <= now() AND a.state = 'checking'
       AND (p_classes IS NULL OR EXISTS (SELECT 1 FROM jsonb_array_elements(a.objects) o WHERE o ->> 'class' = ANY (p_classes)))
       AND NOT EXISTS (SELECT 1 FROM public.moderation_media_jobs c WHERE c.subject_type = j.subject_type
                         AND c.subject_id = j.subject_id AND c.status = 'claimed')
     ORDER BY j.available_at, j.id
     FOR UPDATE OF j SKIP LOCKED
     LIMIT least(greatest(coalesce(p_limit, 4), 1), 50)
  ), claimed AS (
    UPDATE public.moderation_media_jobs j SET status = 'claimed', attempts = j.attempts + 1, claimed_at = now(),
           claimed_by = p_worker_id, updated_at = now()
      FROM due WHERE j.id = due.id
    RETURNING j.id, j.attempts, j.admission_id
  )
  SELECT jsonb_build_object('jobId', c.id, 'attempt', c.attempts, 'admissionId', a.id, 'revision', a.revision,
    'subjectType', a.subject_type, 'subjectId', a.subject_id, 'ownerUserId', a.owner_user_id,
    'requiredCapabilities', to_jsonb(a.required_capabilities), 'objects', a.objects,
    'policyVersionId', a.policy_version_id, 'mappingVersion', a.mapping_version, 'admittedAt', a.admitted_at,
    'holdReason', a.hold_reason)
    FROM claimed c JOIN public.media_admissions a ON a.id = c.admission_id;
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_fail_job_v1(p_job_id bigint, p_worker_id text, p_attempt integer, p_error text,
  p_retry_seconds integer DEFAULT 120, p_max_attempts integer DEFAULT 8)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE j public.moderation_media_jobs; a public.media_admissions; aid uuid; writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  SELECT admission_id INTO aid FROM public.moderation_media_jobs WHERE id = p_job_id;
  IF aid IS NOT NULL THEN SELECT * INTO a FROM public.media_admissions WHERE id = aid FOR UPDATE; END IF;
  SELECT * INTO j FROM public.moderation_media_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND OR j.status <> 'claimed' OR j.claimed_by IS DISTINCT FROM p_worker_id OR j.attempts IS DISTINCT FROM p_attempt THEN
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'claim_lost');
  END IF;
  IF j.attempts >= greatest(coalesce(p_max_attempts, 8), 1) THEN
    UPDATE public.moderation_media_jobs SET status = 'failed', last_error = left(coalesce(p_error, 'screening_unavailable'), 300),
           updated_at = now(), claimed_by = NULL, claimed_at = NULL WHERE id = j.id;
    IF a.id IS NOT NULL AND a.state = 'checking' THEN
      PERFORM set_config('rora.media_safety_writer', 'decision', true);
      UPDATE public.media_admissions SET state = 'awaiting_review', hold_reason = 'screening_unavailable', decided_at = clock_timestamp() WHERE id = a.id;
      PERFORM set_config('rora.media_safety_writer', writer, true);
      PERFORM public.media_safety_sync_envelope_v1(a.id);
      INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes)
      VALUES (a.subject_type, a.subject_id, 'auto_flagged', 'system', left(p_worker_id, 120),
        jsonb_build_object('admissionState', 'checking'),
        jsonb_build_object('admissionState', 'awaiting_review', 'admissionId', a.id, 'revision', a.revision,
          'automation', jsonb_build_object('jobId', j.id, 'workerId', p_worker_id, 'attempt', j.attempts, 'failure', left(coalesce(p_error, ''), 120))),
        '["screening_unavailable"]'::jsonb);
      RETURN jsonb_build_object('outcome', 'held_for_review', 'admissionId', a.id, 'reason', 'screening_unavailable');
    END IF;
    RETURN jsonb_build_object('outcome', 'failed');
  END IF;
  UPDATE public.moderation_media_jobs SET status = 'pending', claimed_by = NULL, claimed_at = NULL,
         last_error = left(coalesce(p_error, 'screening_unavailable'), 300), updated_at = now(),
         available_at = now() + make_interval(secs => least(greatest(coalesce(p_retry_seconds, 120), 5), 3600) * j.attempts)
   WHERE id = j.id;
  RETURN jsonb_build_object('outcome', 'retry_scheduled', 'attempt', j.attempts);
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_apply_automated_decision_v1(p_job_id bigint, p_worker_id text, p_attempt integer,
  p_admission_id uuid, p_revision text, p_policy_version_id uuid, p_result jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE a public.media_admissions; j public.moderation_media_jobs; mss public.moderation_subject_state; has_mss boolean;
  r jsonb := p_result; action text; codes jsonb; reason text; anomaly text; specialist_ok boolean;
  adm_digests text[]; res_digests text[]; caps jsonb; cap text; st text; outc text; any_pending boolean := false; any_missing boolean := false;
  automation jsonb; released jsonb; outcome jsonb; mapping text; writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
  restricted text[] := public.media_safety_restricted_codes_v1();
  polling boolean := false; raw_after text; retry_after integer;
BEGIN
  IF jsonb_typeof(r) IS DISTINCT FROM 'object' OR r ->> 'schema' IS DISTINCT FROM 'rora.media-safety.v1' THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS03', MESSAGE = 'automated_result_invalid', DETAIL = 'schema must be rora.media-safety.v1';
  END IF;
  action := r -> 'decision' ->> 'action';
  IF action IS NULL OR action NOT IN ('release','hold_review','refuse','retry') THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS03', MESSAGE = 'automated_result_invalid', DETAIL = 'decision.action';
  END IF;

  -- Lock order: admission, job, subject state.
  SELECT * INTO a FROM public.media_admissions WHERE id = p_admission_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'stale', 'reason', 'admission_not_found'); END IF;
  SELECT * INTO j FROM public.moderation_media_jobs WHERE id = p_job_id FOR UPDATE;
  IF NOT FOUND OR j.status <> 'claimed' OR j.claimed_by IS DISTINCT FROM p_worker_id OR j.attempts IS DISTINCT FROM p_attempt
     OR j.admission_id IS DISTINCT FROM a.id THEN
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'claim_lost', 'admissionId', a.id);
  END IF;
  IF a.state = 'released' THEN
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', 'already_released'), updated_at = now() WHERE id = j.id;
    RETURN jsonb_build_object('outcome', 'already_released', 'admissionId', a.id);
  END IF;
  IF a.revision IS DISTINCT FROM p_revision OR r -> 'subject' ->> 'revision' IS DISTINCT FROM a.revision
     OR r -> 'subject' ->> 'type' IS DISTINCT FROM a.subject_type OR r -> 'subject' ->> 'id' IS DISTINCT FROM a.subject_id THEN
    UPDATE public.moderation_media_jobs SET status = 'skipped', result = r || jsonb_build_object('outcome', 'stale_revision'), updated_at = now() WHERE id = j.id;
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'revision_mismatch', 'admissionId', a.id);
  END IF;
  IF a.state <> 'checking' THEN
    UPDATE public.moderation_media_jobs SET status = 'skipped', result = r || jsonb_build_object('outcome', 'admission_' || a.state), updated_at = now() WHERE id = j.id;
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'admission_' || a.state, 'admissionId', a.id);
  END IF;
  SELECT coalesce(array_agg(DISTINCT o ->> 'sha256'), '{}') INTO adm_digests FROM jsonb_array_elements(a.objects) o WHERE o ->> 'sha256' IS NOT NULL;
  SELECT coalesce(array_agg(DISTINCT o ->> 'sha256'), '{}') INTO res_digests
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r -> 'objects') = 'array' THEN r -> 'objects' ELSE '[]'::jsonb END) o;
  IF NOT (adm_digests <@ res_digests)
     OR (NOT EXISTS (SELECT 1 FROM jsonb_array_elements(a.objects) o WHERE o ->> 'sha256' IS NULL) AND NOT (res_digests <@ adm_digests)) THEN
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'digest_mismatch', 'admissionId', a.id);
  END IF;
  IF p_policy_version_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.moderation_policy_versions p WHERE p.id = p_policy_version_id AND p.is_active)
     OR r -> 'policy' ->> 'versionId' IS DISTINCT FROM p_policy_version_id::text THEN
    RETURN jsonb_build_object('outcome', 'stale', 'reason', 'policy_inactive', 'admissionId', a.id);
  END IF;
  mapping := left(r -> 'policy' ->> 'mappingVersion', 80);

  -- Human precedence and restricted subjects: the worker changes nothing.
  SELECT * INTO mss FROM public.moderation_subject_state WHERE subject_type = a.subject_type AND subject_id = a.subject_id FOR UPDATE;
  has_mss := FOUND;
  IF (a.human_decision IS NOT NULL AND a.human_decision ->> 'revision' = a.revision)
     OR (has_mss AND (mss.actioned_by IS NOT NULL OR coalesce(mss.metadata, '{}'::jsonb) ? 'humanClearedAt'))
     OR public.media_safety_admission_restricted_v1(a.id) THEN
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', 'human_decision_preserved'), updated_at = now() WHERE id = j.id;
    RETURN jsonb_build_object('outcome', 'human_decision_preserved', 'admissionId', a.id);
  END IF;

  codes := CASE WHEN jsonb_typeof(r -> 'suitability' -> 'reasonCodes') = 'array' THEN r -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END;
  caps := CASE WHEN jsonb_typeof(r -> 'capabilities') = 'object' THEN r -> 'capabilities' ELSE '{}'::jsonb END;
  SELECT EXISTS (SELECT 1 FROM jsonb_each(caps) e WHERE e.key LIKE 'child_safety.%' AND e.value ->> 'status' = 'completed') INTO specialist_ok;
  -- A general classifier never produces a child-safety code (contract §0.4).
  IF codes ?| restricted AND NOT specialist_ok THEN
    codes := (codes - restricted) || '["awaiting_human_review"]'::jsonb;
    anomaly := 'restricted_code_without_specialist';
    IF action IN ('release','refuse','retry') THEN action := 'hold_review'; END IF;
  END IF;
  IF action = 'release' THEN
    FOREACH cap IN ARRAY a.required_capabilities LOOP
      st := caps -> cap ->> 'status'; outc := caps -> cap ->> 'outcome';
      IF st = 'pending' THEN any_pending := true;
      ELSIF st IS DISTINCT FROM 'completed' OR outc IS DISTINCT FROM 'pass' THEN any_missing := true; END IF;
    END LOOP;
    IF cardinality(a.required_capabilities) = 0 THEN any_missing := true; END IF;
    IF any_missing OR r -> 'suitability' ->> 'verdict' IS DISTINCT FROM 'pass' THEN
      action := 'hold_review'; reason := 'required_capability_unavailable';
    ELSIF any_pending THEN
      action := 'retry';
    ELSIF r -> 'decision' -> 'complete' IS DISTINCT FROM 'true'::jsonb THEN
      action := 'hold_review'; reason := 'coverage_incomplete';
    END IF;
  END IF;

  automation := jsonb_build_object('jobId', j.id, 'workerId', p_worker_id, 'attempt', j.attempts, 'revision', a.revision,
    'digests', to_jsonb(res_digests), 'policyVersionId', p_policy_version_id, 'mappingVersion', mapping);

  IF action = 'retry' THEN
    -- A provider still working is not a failed attempt: give the claim's attempt back.
    SELECT EXISTS (SELECT 1 FROM jsonb_each(caps) e WHERE e.value ->> 'status' = 'pending') INTO polling;
    raw_after := btrim(r -> 'decision' ->> 'retryAfterSeconds');
    retry_after := CASE WHEN raw_after ~ '^-?[0-9]+(\.[0-9]+)?([eE][-+]?[0-9]{1,3})?$'
                        THEN ceil(least(greatest(raw_after::numeric, 5), 3600))::integer ELSE 60 END;
    UPDATE public.moderation_media_jobs SET status = 'pending', claimed_by = NULL, claimed_at = NULL, updated_at = now(),
           attempts = CASE WHEN polling THEN greatest(j.attempts - 1, 0) ELSE j.attempts END,
           result = r || jsonb_build_object('pollRetries',
             CASE WHEN j.result ->> 'pollRetries' ~ '^[0-9]{1,9}$' THEN (j.result ->> 'pollRetries')::integer ELSE 0 END
             + CASE WHEN polling THEN 1 ELSE 0 END),
           last_error = NULL,
           available_at = now() + make_interval(secs => retry_after)
     WHERE id = j.id;
    RETURN jsonb_build_object('outcome', 'retry_scheduled', 'admissionId', a.id, 'polling', polling,
      'attemptCounted', NOT polling, 'retryAfterSeconds', retry_after);
  END IF;

  PERFORM set_config('rora.media_safety_writer', 'decision', true);
  UPDATE public.media_admissions SET assessment = r || jsonb_strip_nulls(jsonb_build_object('appliedAt', clock_timestamp(), 'anomaly', anomaly)),
         policy_version_id = p_policy_version_id, mapping_version = mapping, decided_at = clock_timestamp()
   WHERE id = a.id RETURNING * INTO a;

  IF action = 'release' THEN
    PERFORM set_config('rora.media_safety_writer', writer, true);
    released := public.media_safety_release_v1(a.id, a.revision, jsonb_build_object('type', 'system', 'workerId', p_worker_id,
      'jobId', j.id, 'attempt', j.attempts, 'automation', automation));
    UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', released ->> 'outcome'),
           updated_at = now() WHERE id = j.id;
    RETURN released || jsonb_build_object('action', 'release');
  END IF;

  IF action = 'hold_review' THEN
    reason := coalesce(reason, CASE WHEN jsonb_array_length(codes) > 0 THEN codes ->> 0 END, 'awaiting_human_review');
    UPDATE public.media_admissions SET state = 'awaiting_review', hold_reason = left(reason, 80) WHERE id = a.id;
    IF has_mss THEN
      UPDATE public.moderation_subject_state SET visibility_state = CASE WHEN visibility_state IN ('visible','soft_hidden') THEN 'quarantined' ELSE visibility_state END,
             decision_state = CASE WHEN decision_state = 'actioned' THEN decision_state ELSE 'pending_review' END,
             reason_codes = CASE WHEN jsonb_array_length(codes) > 0 THEN codes ELSE jsonb_build_array(reason) END,
             policy_version = p_policy_version_id,
             metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('admission', coalesce(metadata -> 'admission', '{}'::jsonb)
               || jsonb_build_object('admissionId', a.id, 'state', 'awaiting_review', 'revision', a.revision)),
             updated_at = clock_timestamp()
       WHERE id = mss.id;
    END IF;
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes, policy_version)
    VALUES (a.subject_type, a.subject_id, 'auto_quarantined', 'system', left(p_worker_id, 120),
      jsonb_build_object('visibility', mss.visibility_state, 'decision', mss.decision_state, 'admissionState', 'checking'),
      jsonb_build_object('visibility', 'quarantined', 'decision', 'pending_review', 'admissionState', 'awaiting_review',
        'admissionId', a.id, 'automation', automation),
      CASE WHEN jsonb_array_length(codes) > 0 THEN codes ELSE jsonb_build_array(reason) END, p_policy_version_id);
    outcome := jsonb_build_object('outcome', 'held_for_review', 'admissionId', a.id, 'reason', reason, 'action', 'hold_review');
  ELSE -- refuse
    reason := coalesce(CASE WHEN jsonb_array_length(codes) > 0 THEN codes ->> 0 END, 'adult_policy_violation');
    UPDATE public.media_admissions SET state = 'refused', hold_reason = left(reason, 80) WHERE id = a.id;
    IF has_mss THEN
      UPDATE public.moderation_subject_state SET visibility_state = 'removed', decision_state = 'actioned',
             reason_codes = CASE WHEN jsonb_array_length(codes) > 0 THEN codes ELSE jsonb_build_array(reason) END,
             policy_version = p_policy_version_id,
             metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('admission', coalesce(metadata -> 'admission', '{}'::jsonb)
               || jsonb_build_object('admissionId', a.id, 'state', 'refused', 'revision', a.revision)),
             updated_at = clock_timestamp()
       WHERE id = mss.id;
    END IF;
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes, policy_version)
    VALUES (a.subject_type, a.subject_id, 'auto_removed', 'system', left(p_worker_id, 120),
      jsonb_build_object('visibility', mss.visibility_state, 'decision', mss.decision_state, 'admissionState', 'checking'),
      jsonb_build_object('visibility', 'removed', 'decision', 'actioned', 'admissionState', 'refused', 'admissionId', a.id, 'automation', automation),
      CASE WHEN jsonb_array_length(codes) > 0 THEN codes ELSE jsonb_build_array(reason) END, p_policy_version_id);
    outcome := jsonb_build_object('outcome', 'refused', 'admissionId', a.id, 'reason', reason, 'action', 'refuse');
  END IF;
  PERFORM set_config('rora.media_safety_writer', writer, true);
  PERFORM public.media_safety_sync_envelope_v1(a.id);
  UPDATE public.moderation_media_jobs SET status = 'done', result = r || jsonb_build_object('outcome', outcome ->> 'outcome'), updated_at = now() WHERE id = j.id;
  RETURN outcome;
END $$;

REVOKE ALL ON FUNCTION public.media_safety_active_policy_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_sync_envelope_v1(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_claim_jobs_v1(text, integer, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_fail_job_v1(bigint, text, integer, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_apply_automated_decision_v1(bigint, text, integer, uuid, text, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_active_policy_v1() TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_claim_jobs_v1(text, integer, text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_fail_job_v1(bigint, text, integer, text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_apply_automated_decision_v1(bigint, text, integer, uuid, text, uuid, jsonb) TO service_role;

COMMIT;
