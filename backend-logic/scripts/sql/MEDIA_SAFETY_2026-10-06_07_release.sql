-- Media safety 07: the ONE held -> released path (contract §3.4).
--
--   media_safety_release_v1(p_admission_id uuid, p_revision text, p_actor jsonb) -> jsonb
--
-- SECURITY DEFINER, service_role only. Called by
-- media_safety_apply_automated_decision_v1 (08, the worker) and by the human
-- decision paths (09: media_safety_human_decision_v1, decide_reviewed_post_v1).
-- It re-checks its own preconditions, so a direct call cannot release what
-- has not been screened or decided:
--   * the admission exists, its revision is p_revision, and its state is
--     releasable: `checking` for the system; checking | awaiting_review |
--     refused for a person (a person may overturn);
--   * system: an assessment for THIS revision whose decision is a complete
--     `release`, every required capability `completed` + `pass`, verdict pass,
--     and no human decision on this revision;
--     person: human_decision = {decision:'clear', revision: this revision};
--   * a restricted admission -- a restricted child-safety code on the subject
--     or in the admission itself (hold_reason, assessment reason codes,
--     child-safety status), or an open child_safety case -- is released only
--     by an admin/root whose decision was recorded through the restricted path
--     (human_decision.restricted = true);
--   * the system never overrides someone else's stricter state (removed, or
--     a state a person actioned): outcome subject_state_conflict.
-- Then, in one transaction:
--   * messages: under the conversation lock commit order uses (the Main
--     thread row; the Verse DM / Verse chat advisory lock),
--     visible_at := greatest(clock_timestamp(), newest in the conversation + 1 us)
--     for a first delivery (an edited, already-delivered row keeps its time);
--     the envelope's state becomes released; created_at is never touched;
--   * moderation_subject_state -> visible / clean (only path the 04 guard allows);
--   * Main DM first delivery: the push job is armed once (pending, attempts 0,
--     4 h expiry); a job already `done` is never re-armed;
--   * slot surfaces: pending_target is installed in the live field (allowlisted
--     tables/columns, owner-checked by media_safety_slot_target_check_v1;
--     main_group_avatar = an open owner/admin seat of the group) and the stored
--     upload stages of the admitted objects are marked published; an older
--     admission than one already released for the same subject is superseded
--     instead (no stale avatar);
--   * exactly one media_safety_release_outbox row (unique admission_id);
--   * the `cleared` moderation_events row (system actor + automation provenance,
--     or the person's tier, account and session);
--   * the admission -> released.
-- Idempotent: a second call returns already_released and changes nothing.
--
-- Return shape: {outcome, admissionId, subjectType, subjectId, delivery,
--   visibleAt, pushArmed, outboxId, slot} where outcome is one of
--   released | already_released | not_found | stale_revision | not_releasable |
--   human_decision_required | human_decision_preserved | assessment_incomplete |
--   restricted_review_required | subject_state_conflict | subject_missing |
--   owner_unavailable | superseded
-- p_actor: {type:'system', workerId, jobId, attempt, automation:{...}} or
--   {type:'human', accountId, tier, session}; optional eventWrittenBy (the
--   caller already wrote the moderation event).
--
-- Rollback: MEDIA_SAFETY_2026-10-06_07_release.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_07_release.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- Restricted: a restricted code on the subject's state, or an open case.
CREATE OR REPLACE FUNCTION public.media_safety_restricted_subject_v1(p_subject_type text, p_subject_id text)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT EXISTS (SELECT 1 FROM public.moderation_subject_state s
                  WHERE s.subject_type = p_subject_type AND s.subject_id = p_subject_id
                    AND jsonb_typeof(s.reason_codes) = 'array' AND s.reason_codes ?| public.media_safety_restricted_codes_v1())
      OR EXISTS (SELECT 1 FROM public.child_safety_cases c
                  WHERE c.subject_type = p_subject_type AND c.subject_id = p_subject_id
                    AND c.state NOT IN ('resolved','closed_no_escalation'))
$$;

-- Restricted ADMISSION: the subject is restricted (above), or the admission
-- itself carries a restricted child-safety code -- its hold_reason, or reason
-- codes in its assessment (suitability.reasonCodes, childSafety.reasonCodes,
-- any capability's reasonCodes), or a child-safety status of match/suspicion /
-- restrictedReview. Slot admissions have no subject state row and no case, so
-- without this their own codes would not count.
CREATE OR REPLACE FUNCTION public.media_safety_admission_restricted_v1(p_admission_id uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT coalesce((
    SELECT public.media_safety_restricted_subject_v1(a.subject_type, a.subject_id)
        OR a.hold_reason = ANY (public.media_safety_restricted_codes_v1())
        OR (jsonb_typeof(a.assessment -> 'suitability' -> 'reasonCodes') = 'array'
            AND a.assessment -> 'suitability' -> 'reasonCodes' ?| public.media_safety_restricted_codes_v1())
        OR (jsonb_typeof(a.assessment -> 'childSafety' -> 'reasonCodes') = 'array'
            AND a.assessment -> 'childSafety' -> 'reasonCodes' ?| public.media_safety_restricted_codes_v1())
        OR a.assessment -> 'childSafety' ->> 'status' IN ('match','suspicion')
        OR a.assessment -> 'childSafety' -> 'restrictedReview' = 'true'::jsonb
        OR EXISTS (SELECT 1 FROM jsonb_each(CASE WHEN jsonb_typeof(a.assessment -> 'capabilities') = 'object' THEN a.assessment -> 'capabilities' ELSE '{}'::jsonb END) c
                    WHERE jsonb_typeof(c.value -> 'reasonCodes') = 'array' AND c.value -> 'reasonCodes' ?| public.media_safety_restricted_codes_v1())
      FROM public.media_admissions a WHERE a.id = p_admission_id), false)
$$;

-- A system release needs a complete passing assessment of THIS revision.
CREATE OR REPLACE FUNCTION public.media_safety_assessment_releasable_v1(p_admission public.media_admissions)
 RETURNS boolean LANGUAGE sql STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT coalesce(
        jsonb_typeof(p_admission.assessment) = 'object'
    AND p_admission.assessment ->> 'schema' = 'rora.media-safety.v1'
    AND p_admission.assessment -> 'subject' ->> 'revision' = p_admission.revision
    AND p_admission.assessment -> 'decision' ->> 'action' = 'release'
    AND p_admission.assessment -> 'decision' -> 'complete' = 'true'::jsonb
    AND p_admission.assessment -> 'suitability' ->> 'verdict' = 'pass'
    AND cardinality(p_admission.required_capabilities) > 0
    AND NOT EXISTS (SELECT 1 FROM unnest(p_admission.required_capabilities) cap
                     WHERE coalesce(p_admission.assessment -> 'capabilities' -> cap ->> 'status', '') <> 'completed'
                        OR coalesce(p_admission.assessment -> 'capabilities' -> cap ->> 'outcome', '') <> 'pass'),
    false)
$$;

-- jsonb_set that also creates missing parent objects (jsonb_set alone leaves
-- the document unchanged when an intermediate key is missing, e.g. a Verse's
-- first builder_config.showcase.hero).
CREATE OR REPLACE FUNCTION public.media_safety_jsonb_set_path_v1(p_doc jsonb, p_path text[], p_value jsonb)
 RETURNS jsonb LANGUAGE plpgsql IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $$
DECLARE doc jsonb := CASE WHEN jsonb_typeof(p_doc) = 'object' THEN p_doc ELSE '{}'::jsonb END; i integer;
BEGIN
  FOR i IN 1 .. coalesce(cardinality(p_path), 0) - 1 LOOP
    IF jsonb_typeof(doc #> p_path[1:i]) IS DISTINCT FROM 'object' THEN
      doc := jsonb_set(doc, p_path[1:i], '{}'::jsonb, true);
    END IF;
  END LOOP;
  RETURN jsonb_set(doc, p_path, p_value, true);
END $$;

-- Install a slot admission's pending_target. The allowlist and the owner
-- check are media_safety_slot_target_check_v1 (04), re-run here because
-- ownership can change while an item waits. The stored upload stages of the
-- admitted objects are marked published BEFORE the live field is written: the
-- bytes are about to be referenced (main_message_threads has no
-- media_upload_finalize trigger, so this is what keeps a group avatar's bytes),
-- and the finalize trigger on the other tables refuses a stored stage whose
-- reservation expired while a person reviewed it.
CREATE OR REPLACE FUNCTION public.media_safety_install_slot_v1(p_admission public.media_admissions)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE t jsonb := p_admission.pending_target; tbl text := t ->> 'table'; col text := t ->> 'column';
  path text[]; v jsonb := t -> 'value'; n integer := 0; owner bigint := p_admission.owner_user_id; reason text; published integer := 0;
  -- The row comes from the target's key; subject_id may carry a ':<slot>' suffix.
  key_text text := t -> 'key' ->> CASE t ->> 'table' WHEN 'user_profiles' THEN 'user_id' WHEN 'verses' THEN 'verse_id' ELSE 'id' END;
  canonical boolean := false;
BEGIN
  reason := public.media_safety_slot_target_check_v1(p_admission.subject_type, p_admission.subject_id, t, owner);
  IF reason IS NOT NULL THEN RAISE EXCEPTION '%', reason; END IF;
  IF jsonb_typeof(t -> 'path') = 'array' THEN
    SELECT array_agg(x ORDER BY o) INTO path FROM jsonb_array_elements_text(t -> 'path') WITH ORDINALITY y(x, o);
  END IF;
  -- Publish first: a stage that waited longer than its 24 h reservation for a
  -- person is still `stored`, and media_upload_finalize (the trigger on the
  -- live tables) refuses an expired stored stage but passes a published one.
  UPDATE public.media_upload_stages st SET status = 'published', published_at = clock_timestamp()
   WHERE st.status = 'stored' AND st.owner_user_id = owner
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_admission.objects) o
                  WHERE (o ->> 'objectId' IS NOT NULL AND o ->> 'objectId' = st.object_id::text)
                     OR (o ->> 'objectKey' IS NOT NULL AND o ->> 'objectKey' = st.object_key AND coalesce(o ->> 'bucket', st.bucket) = st.bucket));
  GET DIAGNOSTICS published = ROW_COUNT;
  CASE tbl
  WHEN 'user_profiles' THEN
    EXECUTE format('UPDATE public.user_profiles SET %I = $1 WHERE user_id = $2', col) USING v #>> '{}', owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_sub_accounts' THEN
    UPDATE public.verse_sub_accounts SET profiledata = public.media_safety_jsonb_set_path_v1(profiledata, path, v)
     WHERE id = key_text::bigint AND user_id = owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_boards' THEN
    EXECUTE format('UPDATE public.verse_boards b SET %I = $1, cover_image_object_key = CASE WHEN $3 IS NOT NULL THEN $3 ELSE b.cover_image_object_key END
      WHERE b.id = $2', col)
      USING v #>> '{}', key_text::uuid, t ->> 'objectKey';
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verses' THEN
    -- A canonical Verse's builder_config is frozen (variant_config_guard_builder_config,
    -- VL018): its configuration is written by the canonical configuration writer, which
    -- the API's release effect runs from the outbox. Install directly only otherwise.
    SELECT EXISTS (SELECT 1 FROM public.verse_configs vc WHERE vc.verse_id = key_text::bigint AND vc.config_authority = 'canonical') INTO canonical;
    IF canonical THEN
      n := 1;
    ELSE
      UPDATE public.verses SET builder_config = public.media_safety_jsonb_set_path_v1(builder_config, path, v)
       WHERE verse_id = key_text::integer AND owner_user_id = owner;
      GET DIAGNOSTICS n = ROW_COUNT;
    END IF;
  WHEN 'main_message_threads' THEN
    UPDATE public.main_message_threads SET meta = public.media_safety_jsonb_set_path_v1(meta, path, v), updated_at = now()
     WHERE id = key_text::bigint AND kind = 'group';
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_resources' THEN
    EXECUTE format('UPDATE public.verse_resources SET %I = $1 WHERE id = $2 AND created_by_user_id = $3', col)
      USING v #>> '{}', key_text::uuid, owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  END CASE;
  IF n <> 1 THEN RAISE EXCEPTION 'slot_target_missing'; END IF;
  RETURN jsonb_build_object('table', tbl, 'column', col, 'path', to_jsonb(path), 'installed', NOT canonical,
    'canonicalWriter', canonical, 'stagesPublished', published);
END $$;

CREATE OR REPLACE FUNCTION public.media_safety_release_v1(p_admission_id uuid, p_revision text, p_actor jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE a public.media_admissions; mss public.moderation_subject_state; has_mss boolean := false;
  actor_type text := p_actor ->> 'type'; human boolean; tier text; actor_id text;
  writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
  newest timestamptz; newest_v timestamptz; v_at timestamptz; cur_visible timestamptz; delivery text := 'first_delivery';
  m_thread bigint; d_thread uuid; c_type text; c_key text; sender bigint; found_row boolean := false;
  push_armed boolean := false; outbox_id bigint; slot jsonb; prev jsonb; now_ts timestamptz;
  system_codes text[] := ARRAY['external_media_unverified','unsupported_media_class','awaiting_human_review','screening_unavailable',
    'coverage_incomplete','required_capability_unavailable','admission_mode_hold_all'];
BEGIN
  IF actor_type IS NULL OR actor_type NOT IN ('system','human') THEN RAISE EXCEPTION 'release_actor_invalid'; END IF;
  human := actor_type = 'human';
  IF human THEN
    tier := p_actor ->> 'tier';
    IF tier NOT IN ('mod','admin','root') OR coalesce(p_actor ->> 'accountId', '') !~* '^[0-9a-f-]{36}$' THEN RAISE EXCEPTION 'release_actor_invalid'; END IF;
    actor_id := p_actor ->> 'accountId';
  ELSE
    actor_id := left(coalesce(p_actor ->> 'workerId', 'media-worker'), 120);
  END IF;

  SELECT * INTO a FROM public.media_admissions WHERE id = p_admission_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('outcome', 'not_found', 'admissionId', p_admission_id); END IF;
  IF a.state = 'released' THEN
    RETURN jsonb_build_object('outcome', 'already_released', 'admissionId', a.id, 'releasedAt', a.released_at,
      'subjectType', a.subject_type, 'subjectId', a.subject_id);
  END IF;
  IF p_revision IS DISTINCT FROM a.revision THEN
    RETURN jsonb_build_object('outcome', 'stale_revision', 'admissionId', a.id, 'revision', a.revision);
  END IF;
  IF (human AND a.state NOT IN ('checking','awaiting_review','refused')) OR (NOT human AND a.state <> 'checking') THEN
    RETURN jsonb_build_object('outcome', 'not_releasable', 'admissionId', a.id, 'state', a.state);
  END IF;
  -- Profile-like subjects are released only as slots: their state row is the
  -- account's or persona's moderation state, which an upload never changes.
  IF a.pending_target IS NULL AND a.subject_type IN ('user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar') THEN
    RETURN jsonb_build_object('outcome', 'not_releasable', 'admissionId', a.id, 'state', a.state, 'reason', 'slot_target_required');
  END IF;
  IF human THEN
    IF a.human_decision ->> 'decision' IS DISTINCT FROM 'clear' OR a.human_decision ->> 'revision' IS DISTINCT FROM a.revision THEN
      RETURN jsonb_build_object('outcome', 'human_decision_required', 'admissionId', a.id);
    END IF;
  ELSE
    IF a.human_decision IS NOT NULL AND a.human_decision ->> 'revision' = a.revision THEN
      RETURN jsonb_build_object('outcome', 'human_decision_preserved', 'admissionId', a.id);
    END IF;
    IF NOT public.media_safety_assessment_releasable_v1(a) THEN
      RETURN jsonb_build_object('outcome', 'assessment_incomplete', 'admissionId', a.id);
    END IF;
  END IF;
  IF public.media_safety_admission_restricted_v1(a.id)
     AND NOT (human AND tier IN ('admin','root') AND a.human_decision -> 'restricted' = 'true'::jsonb) THEN
    RETURN jsonb_build_object('outcome', 'restricted_review_required', 'admissionId', a.id);
  END IF;
  IF a.owner_user_id IS NOT NULL AND public.account_is_hidden(a.owner_user_id) THEN
    RETURN jsonb_build_object('outcome', 'owner_unavailable', 'admissionId', a.id);
  END IF;

  -- Slot surfaces: never install an older value over a newer released one.
  IF a.pending_target IS NOT NULL AND EXISTS (SELECT 1 FROM public.media_admissions b
       WHERE b.subject_type = a.subject_type AND b.subject_id = a.subject_id AND b.id <> a.id
         AND b.state = 'released' AND b.admitted_at > a.admitted_at) THEN
    PERFORM set_config('rora.media_safety_writer', 'release', true);
    UPDATE public.media_admissions SET state = 'superseded', decided_at = coalesce(decided_at, clock_timestamp()) WHERE id = a.id;
    PERFORM set_config('rora.media_safety_writer', writer, true);
    RETURN jsonb_build_object('outcome', 'superseded', 'admissionId', a.id);
  END IF;

  -- Messages: the conversation lock first (commit order's lock), then the row.
  IF a.pending_target IS NULL AND a.subject_type = 'main_dm_message' THEN
    SELECT m.thread_id, m.sender_id INTO m_thread, sender FROM public.main_messages m WHERE m.id::text = a.subject_id;
    found_row := FOUND;
    IF found_row THEN
      PERFORM 1 FROM public.main_message_threads WHERE id = m_thread FOR UPDATE;
      SELECT max(x.created_at), max(x.visible_at) INTO newest, newest_v FROM public.main_messages x WHERE x.thread_id = m_thread;
      SELECT m.visible_at INTO cur_visible FROM public.main_messages m WHERE m.id::text = a.subject_id FOR UPDATE;
    END IF;
  ELSIF a.pending_target IS NULL AND a.subject_type = 'verse_dm_message' THEN
    SELECT m.thread_id INTO d_thread FROM public.dm_messages m WHERE m.id::text = a.subject_id;
    found_row := FOUND;
    IF found_row THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('rora.dm_messages.commit_order:' || d_thread::text, 0));
      SELECT max(x.created_at), max(x.visible_at) INTO newest, newest_v FROM public.dm_messages x WHERE x.thread_id = d_thread;
      SELECT m.visible_at INTO cur_visible FROM public.dm_messages m WHERE m.id::text = a.subject_id FOR UPDATE;
    END IF;
  ELSIF a.pending_target IS NULL AND a.subject_type = 'verse_chat_message' THEN
    SELECT m.verse_type, m.channel_key INTO c_type, c_key FROM public.verse_chat_messages m WHERE m.id::text = a.subject_id;
    found_row := FOUND;
    IF found_row THEN
      PERFORM pg_advisory_xact_lock(hashtextextended('rora.verse_chat_messages.commit_order:' || c_type || ':' || c_key, 0));
      SELECT max(x.created_at), max(x.visible_at) INTO newest, newest_v FROM public.verse_chat_messages x WHERE x.verse_type = c_type AND x.channel_key = c_key;
      SELECT m.visible_at INTO cur_visible FROM public.verse_chat_messages m WHERE m.id::text = a.subject_id FOR UPDATE;
    END IF;
  END IF;
  IF a.pending_target IS NULL AND a.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message') AND NOT found_row THEN
    -- Deleted while held: nothing to deliver.
    PERFORM set_config('rora.media_safety_writer', 'release', true);
    UPDATE public.media_admissions SET state = 'cancelled', decided_at = coalesce(decided_at, clock_timestamp()) WHERE id = a.id;
    UPDATE public.moderation_media_jobs SET status = 'skipped', updated_at = now(),
           result = coalesce(result, '{}'::jsonb) || jsonb_build_object('reason', 'subject_missing')
     WHERE admission_id = a.id AND status = 'pending';
    PERFORM set_config('rora.media_safety_writer', writer, true);
    RETURN jsonb_build_object('outcome', 'subject_missing', 'admissionId', a.id);
  END IF;

  -- The subject's state row (after the conversation lock: insert order).
  IF a.pending_target IS NULL THEN
    SELECT * INTO mss FROM public.moderation_subject_state WHERE subject_type = a.subject_type AND subject_id = a.subject_id FOR UPDATE;
    has_mss := FOUND;
    IF has_mss AND NOT human AND (mss.visibility_state NOT IN ('soft_hidden','visible') OR mss.actioned_by IS NOT NULL
                                  OR mss.decision_state = 'actioned') THEN
      RETURN jsonb_build_object('outcome', 'subject_state_conflict', 'admissionId', a.id,
        'visibility', mss.visibility_state, 'decision', mss.decision_state);
    END IF;
  END IF;

  now_ts := clock_timestamp();
  PERFORM set_config('rora.media_safety_writer', 'release', true);

  IF a.pending_target IS NOT NULL THEN
    slot := public.media_safety_install_slot_v1(a);
    delivery := 'slot';
  ELSIF a.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN
    IF cur_visible IS NULL THEN
      v_at := greatest(now_ts, greatest(newest, newest_v) + interval '1 microsecond');
      delivery := 'first_delivery';
    ELSE
      v_at := cur_visible;
      delivery := 'revision';
    END IF;
    IF a.subject_type = 'main_dm_message' THEN
      UPDATE public.main_messages SET visible_at = v_at,
             meta = CASE WHEN meta -> 'mediaAdmission' ->> 'admissionId' = a.id::text
                         THEN jsonb_set(meta, '{mediaAdmission}', (meta -> 'mediaAdmission') || jsonb_build_object('state', 'released', 'releasedAt', v_at))
                         ELSE meta END
       WHERE id::text = a.subject_id;
      IF delivery = 'first_delivery' THEN
        INSERT INTO public.main_message_notification_jobs AS j (message_id, user_id) VALUES (a.subject_id::bigint, sender)
        ON CONFLICT (message_id) DO UPDATE SET state = 'pending', attempts = 0, next_attempt_at = now(),
           expires_at = now() + interval '4 hours', lease_owner = NULL, lease_until = NULL, last_error_code = NULL
         WHERE j.state = 'failed'
        RETURNING true INTO push_armed;
      END IF;
    ELSIF a.subject_type = 'verse_dm_message' THEN
      UPDATE public.dm_messages SET visible_at = v_at,
             media_admission = CASE WHEN media_admission ->> 'admissionId' = a.id::text
                                    THEN media_admission || jsonb_build_object('state', 'released', 'releasedAt', v_at) ELSE media_admission END
       WHERE id::text = a.subject_id;
    ELSE
      UPDATE public.verse_chat_messages SET visible_at = v_at,
             media_admission = CASE WHEN media_admission ->> 'admissionId' = a.id::text
                                    THEN media_admission || jsonb_build_object('state', 'released', 'releasedAt', v_at) ELSE media_admission END
       WHERE id::text = a.subject_id;
    END IF;
  END IF;

  IF has_mss THEN
    prev := jsonb_build_object('visibility', mss.visibility_state, 'decision', mss.decision_state, 'admissionState', a.state);
    UPDATE public.moderation_subject_state SET visibility_state = 'visible', decision_state = 'clean',
           actioned_by = CASE WHEN human THEN actor_id::uuid ELSE actioned_by END,
           reason_codes = CASE WHEN jsonb_typeof(reason_codes) = 'array' THEN reason_codes - system_codes ELSE reason_codes END,
           metadata = coalesce(metadata, '{}'::jsonb)
             || jsonb_build_object('admission', coalesce(metadata -> 'admission', '{}'::jsonb)
                  || jsonb_build_object('admissionId', a.id, 'state', 'released', 'revision', a.revision, 'releasedAt', now_ts))
             || CASE WHEN human THEN jsonb_build_object('humanClearedAt', now_ts, 'humanClearedBy', actor_id) ELSE '{}'::jsonb END,
           updated_at = now_ts
     WHERE id = mss.id;
  END IF;

  UPDATE public.media_admissions SET state = 'released', released_at = now_ts, decided_at = coalesce(decided_at, now_ts) WHERE id = a.id;
  UPDATE public.moderation_media_jobs SET status = 'skipped', updated_at = now(),
         result = coalesce(result, '{}'::jsonb) || jsonb_build_object('reason', 'released', 'by', actor_type)
   WHERE admission_id = a.id AND status = 'pending';

  INSERT INTO public.media_safety_release_outbox (admission_id, subject_type, subject_id, delivery)
  VALUES (a.id, a.subject_type, a.subject_id, delivery)
  ON CONFLICT (admission_id) DO NOTHING
  RETURNING id INTO outbox_id;

  IF coalesce(p_actor ->> 'eventWrittenBy', '') = '' THEN
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state,
      reason_codes, session_id, policy_version)
    VALUES (a.subject_type, a.subject_id, 'cleared', CASE WHEN human THEN tier ELSE 'system' END, actor_id,
      coalesce(prev, jsonb_build_object('admissionState', a.state)),
      jsonb_strip_nulls(jsonb_build_object('visibility', 'visible', 'decision', 'clean', 'admissionId', a.id, 'revision', a.revision,
        'delivery', delivery, 'visibleAt', v_at, 'automation', CASE WHEN human THEN NULL ELSE p_actor -> 'automation' END)),
      '[]'::jsonb, CASE WHEN human THEN p_actor ->> 'session' END, a.policy_version_id);
  END IF;

  PERFORM set_config('rora.media_safety_writer', writer, true);
  RETURN jsonb_strip_nulls(jsonb_build_object('outcome', 'released', 'admissionId', a.id, 'subjectType', a.subject_type,
    'subjectId', a.subject_id, 'delivery', delivery, 'visibleAt', v_at, 'pushArmed', coalesce(push_armed, false),
    'outboxId', outbox_id, 'slot', slot));
END $$;

REVOKE ALL ON FUNCTION public.media_safety_restricted_subject_v1(text, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_admission_restricted_v1(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_assessment_releasable_v1(public.media_admissions) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_install_slot_v1(public.media_admissions) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_jsonb_set_path_v1(jsonb, text[], jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_release_v1(uuid, text, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_restricted_subject_v1(text, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_admission_restricted_v1(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_release_v1(uuid, text, jsonb) TO service_role;

COMMIT;
