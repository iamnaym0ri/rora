-- Media safety 09 ★ STOP-AND-ASK (moderation decision and audit semantics;
-- replaces decide_reviewed_post_v1): human decisions route through the one
-- release path, and restricted subjects are cleared only through the
-- restricted path.
--
-- 1. media_safety_human_decision_v1(p_admission_id uuid, p_actor_account_id uuid, p_session_ref uuid,
--      p_decision text, p_revision text, p_reason_codes text[] = '{}', p_restricted boolean = false,
--      p_ip_address text = NULL, p_note text = NULL) -> jsonb
--    For the privilege clear path and subject media review (MOD's JS). Same
--    session rule as decide_reviewed_post_v1: an active mod/admin/root account
--    and a live, un-invalidated session of that account. Records
--    human_decision = {actor, tier, decision, revision, at, session, restricted?,
--    reasonCodes?, note?} for THAT revision (authoritative for it; a stale
--    worker result can no longer change it), then:
--      clear  -> media_safety_release_v1 (the subject becomes visible, outbox row, push armed once)
--      hold   -> admission awaiting_review; subject stays hidden, actioned_by = the person
--      refuse -> admission refused; subject removed/actioned
--    and writes privilege_audit_log (action media_admission_<decision>,
--    target content:<subject_type>:<subject_id>). A lost-response retry by the
--    same person for the same revision returns already_decided.
--    Errors (exception text): invalid_review_action, moderator_required,
--    moderator_session_required, admission_not_found, review_conflict (stale
--    revision or closed admission), restricted_review_required,
--    restore_scope_forbidden.
--    Returns {outcome, admissionId, decision, auditId, ...release fields}.
-- 2. Restricted clear guard (contract §2 set + open child_safety case, on the
--    subject OR in the admission itself: hold_reason, assessment reason codes,
--    child-safety status -- media_safety_admission_restricted_v1): an ordinary
--    moderator cannot clear; admin/root only with p_restricted = true (the
--    restricted review path, recorded as human_decision.restricted = true), and
--    the release re-checks it.
-- 3. decide_reviewed_post_v1 (replaced; same signature, same grant):
--    * locks the post's open admission (before the state row, the shared lock order);
--    * clear / restore / overturn of a restricted subject -> restricted_review_required
--      for every tier (decide is the ordinary path);
--    * clear / restore / overturn of a post with an open admission records the
--      person's decision for that revision and releases through
--      media_safety_release_v1 (this function still writes its own event and
--      audit row, so there is exactly one of each). Everything else is unchanged.
--
-- Rollback: MEDIA_SAFETY_2026-10-06_09_human_decisions.rollback.sql (restores production's decide_reviewed_post_v1 exactly).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_09_human_decisions.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.media_safety_human_decision_v1(p_admission_id uuid, p_actor_account_id uuid, p_session_ref uuid,
  p_decision text, p_revision text, p_reason_codes text[] DEFAULT '{}'::text[], p_restricted boolean DEFAULT false,
  p_ip_address text DEFAULT NULL, p_note text DEFAULT NULL)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE actor_tier text; prior_tier text; a public.media_admissions; mss public.moderation_subject_state; has_mss boolean;
  restricted boolean; hd jsonb; outcome_j jsonb; audit_id uuid; codes jsonb;
  writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  IF p_decision IS NULL OR p_decision NOT IN ('clear','hold','refuse') THEN RAISE EXCEPTION 'invalid_review_action'; END IF;
  SELECT pa.tier INTO actor_tier FROM public.privileged_accounts pa
   WHERE pa.id = p_actor_account_id AND pa.status = 'active' AND pa.tier IN ('mod','admin','root');
  IF actor_tier IS NULL THEN RAISE EXCEPTION 'moderator_required'; END IF;
  IF p_session_ref IS NULL OR NOT EXISTS (SELECT 1 FROM public.privileged_sessions s WHERE s.id = p_session_ref
       AND s.account_id = p_actor_account_id AND s.invalidated_at IS NULL AND s.expires_at > clock_timestamp()) THEN
    RAISE EXCEPTION 'moderator_session_required';
  END IF;
  IF p_note IS NOT NULL AND length(p_note) > 2000 THEN RAISE EXCEPTION 'review_note_too_long'; END IF;

  SELECT * INTO a FROM public.media_admissions WHERE id = p_admission_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'admission_not_found'; END IF;
  IF p_revision IS DISTINCT FROM a.revision THEN RAISE EXCEPTION 'review_conflict'; END IF;
  -- A lost response retried by the same person for the same revision.
  IF a.human_decision ->> 'revision' = a.revision AND a.human_decision ->> 'decision' = p_decision
     AND a.human_decision ->> 'actor' = p_actor_account_id::text THEN
    RETURN jsonb_build_object('outcome', 'already_decided', 'admissionId', a.id, 'state', a.state, 'decision', p_decision);
  END IF;
  IF a.state = 'released' AND p_decision = 'clear' THEN
    RETURN jsonb_build_object('outcome', 'already_released', 'admissionId', a.id);
  END IF;
  IF a.state IN ('cancelled','superseded') OR (a.state = 'released' AND p_decision <> 'clear') THEN
    RAISE EXCEPTION 'review_conflict';
  END IF;

  -- The subject's codes and cases, and the admission's own codes (a slot has no state row).
  restricted := public.media_safety_admission_restricted_v1(a.id);
  IF restricted AND p_decision = 'clear' AND (actor_tier = 'mod' OR NOT coalesce(p_restricted, false)) THEN
    RAISE EXCEPTION 'restricted_review_required';
  END IF;
  SELECT * INTO mss FROM public.moderation_subject_state WHERE subject_type = a.subject_type AND subject_id = a.subject_id;
  has_mss := FOUND;
  -- Clearing what another person restricted follows decide_reviewed_post_v1's scope rule.
  IF p_decision = 'clear' AND has_mss AND mss.actioned_by IS NOT NULL AND mss.actioned_by <> p_actor_account_id
     AND mss.visibility_state <> 'visible' THEN
    IF actor_tier = 'mod' THEN RAISE EXCEPTION 'restore_scope_forbidden'; END IF;
    IF actor_tier = 'admin' THEN
      SELECT pa.tier INTO prior_tier FROM public.privileged_accounts pa WHERE pa.id = mss.actioned_by;
      IF prior_tier IS NULL OR prior_tier IN ('admin','root') THEN RAISE EXCEPTION 'restore_scope_forbidden'; END IF;
    END IF;
  END IF;

  codes := CASE WHEN cardinality(coalesce(p_reason_codes, '{}'::text[])) > 0 THEN to_jsonb(p_reason_codes) END;
  hd := jsonb_strip_nulls(jsonb_build_object('actor', p_actor_account_id, 'tier', actor_tier, 'decision', p_decision,
    'revision', a.revision, 'at', clock_timestamp(), 'session', p_session_ref,
    -- Recorded whenever an admin/root decides through the restricted path.
    'restricted', CASE WHEN coalesce(p_restricted, false) AND actor_tier IN ('admin','root') THEN true END,
    'reasonCodes', codes, 'note', p_note));
  PERFORM set_config('rora.media_safety_writer', 'decision', true);
  UPDATE public.media_admissions SET human_decision = hd, decided_at = clock_timestamp() WHERE id = a.id RETURNING * INTO a;
  PERFORM set_config('rora.media_safety_writer', writer, true);

  IF p_decision = 'clear' THEN
    outcome_j := public.media_safety_release_v1(a.id, a.revision, jsonb_build_object('type', 'human', 'accountId', p_actor_account_id,
      'tier', actor_tier, 'session', p_session_ref));
  ELSE
    PERFORM set_config('rora.media_safety_writer', 'decision', true);
    UPDATE public.media_admissions SET state = CASE WHEN p_decision = 'refuse' THEN 'refused' ELSE 'awaiting_review' END,
           hold_reason = left(coalesce(p_reason_codes[1], CASE WHEN p_decision = 'refuse' THEN 'refused_by_reviewer' ELSE 'held_by_reviewer' END), 80)
     WHERE id = a.id;
    UPDATE public.moderation_media_jobs SET status = 'skipped', updated_at = now(),
           result = coalesce(result, '{}'::jsonb) || jsonb_build_object('reason', 'human_decision')
     WHERE admission_id = a.id AND status = 'pending';
    PERFORM set_config('rora.media_safety_writer', writer, true);
    IF has_mss THEN
      UPDATE public.moderation_subject_state SET
             visibility_state = CASE WHEN p_decision = 'refuse' THEN 'removed'
                                     WHEN visibility_state = 'visible' THEN 'soft_hidden' ELSE visibility_state END,
             decision_state = CASE WHEN p_decision = 'refuse' THEN 'actioned' ELSE 'pending_review' END,
             actioned_by = p_actor_account_id,
             -- A person's codes never drop a restricted (floor) code already on the subject.
             reason_codes = CASE WHEN codes IS NULL THEN reason_codes ELSE codes || coalesce((SELECT jsonb_agg(c)
                 FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(reason_codes) = 'array' THEN reason_codes ELSE '[]'::jsonb END) c
                WHERE c = ANY (public.media_safety_restricted_codes_v1()) AND NOT codes ? c), '[]'::jsonb) END,
             metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('admission', coalesce(metadata -> 'admission', '{}'::jsonb)
               || jsonb_build_object('admissionId', a.id, 'state', CASE WHEN p_decision = 'refuse' THEN 'refused' ELSE 'awaiting_review' END,
                    'revision', a.revision)),
             updated_at = clock_timestamp()
       WHERE subject_type = a.subject_type AND subject_id = a.subject_id;
    END IF;
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state,
      reason_codes, ip_address, session_id, policy_version)
    VALUES (a.subject_type, a.subject_id, CASE WHEN p_decision = 'refuse' THEN 'removed' ELSE 'reviewed' END, actor_tier,
      p_actor_account_id::text,
      jsonb_build_object('visibility', mss.visibility_state, 'decision', mss.decision_state, 'admissionState', a.state),
      jsonb_build_object('admissionState', CASE WHEN p_decision = 'refuse' THEN 'refused' ELSE 'awaiting_review' END,
        'admissionId', a.id, 'revision', a.revision, 'humanDecision', p_decision),
      coalesce(codes, '[]'::jsonb), p_ip_address, p_session_ref::text, a.policy_version_id);
    PERFORM public.media_safety_sync_envelope_v1(a.id);
    outcome_j := jsonb_build_object('outcome', CASE WHEN p_decision = 'refuse' THEN 'refused' ELSE 'held_for_review' END, 'admissionId', a.id);
  END IF;

  INSERT INTO public.privilege_audit_log (actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload, ip_address, session_id)
  VALUES ('privileged_account', p_actor_account_id, actor_tier, 'media_admission_' || p_decision, 'content',
    a.subject_type || ':' || a.subject_id,
    jsonb_strip_nulls(jsonb_build_object('admissionId', a.id, 'revision', a.revision, 'decision', p_decision,
      'restricted', restricted, 'restrictedPath', coalesce(p_restricted, false), 'reasonCodes', codes, 'outcome', outcome_j ->> 'outcome')),
    p_ip_address, p_session_ref)
  RETURNING id INTO audit_id;
  RETURN outcome_j || jsonb_build_object('auditId', audit_id, 'decision', p_decision);
END $$;

CREATE OR REPLACE FUNCTION "public"."decide_reviewed_post_v1"("p_post_id" bigint, "p_action" "text", "p_expected_review_version" "text", "p_actor" "uuid", "p_session" "uuid", "p_ip_address" "text" DEFAULT NULL::"text", "p_reason_codes" "text"[] DEFAULT '{}'::"text"[], "p_payload" "jsonb" DEFAULT '{}'::"jsonb", "p_classification" "text" DEFAULT NULL::"text", "p_appeal_id" "uuid" DEFAULT NULL::"uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $_$
DECLARE
 actor_tier text; prior_actor_tier text; post public.rora_posts; prior public.moderation_subject_state;
 updated public.moderation_subject_state; appeal public.appeal_submissions; version text; result_version text;
 previous_classification text; next_rank integer; prior_rank integer; lowered boolean := false;
 own_decision boolean; fingerprint text; replay jsonb; result jsonb; event_kind text; audit_kind text;
 previous_state jsonb; new_state jsonb; audit_id uuid; changed boolean := true;
 -- media safety: an open admission of this post is released only through media_safety_release_v1
 adm public.media_admissions; has_adm boolean := false; released jsonb; prior_writer text;
BEGIN
 IF p_action IS NULL OR p_action NOT IN ('clear','restore','classify','overturn') THEN RAISE EXCEPTION 'invalid_review_action'; END IF;
 IF p_expected_review_version IS NULL OR p_expected_review_version !~ '^[0-9a-f]{64}$' THEN
   RAISE EXCEPTION 'review_precondition_required';
 END IF;
 SELECT a.tier INTO actor_tier FROM public.privileged_accounts a
   WHERE a.id=p_actor AND a.status='active' AND a.tier IN ('mod','admin','root');
 IF actor_tier IS NULL THEN RAISE EXCEPTION 'moderator_required'; END IF;
 IF p_session IS NULL OR NOT EXISTS(SELECT 1 FROM public.privileged_sessions s WHERE s.id=p_session
   AND s.account_id=p_actor AND s.invalidated_at IS NULL AND s.expires_at>clock_timestamp()) THEN
   RAISE EXCEPTION 'moderator_session_required';
 END IF;
 -- Same order as the edit trigger. Locking only moderation leaves a gap before
 -- an edit materialises its hold. Re-read after each awaited row lock.
 SELECT * INTO post FROM public.rora_posts WHERE id=p_post_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'post_not_found'; END IF;
 -- media safety: the admission row before the state row (the lock order every
 -- media-safety writer uses), so a worker deciding the same post cannot deadlock.
 SELECT * INTO adm FROM public.media_admissions WHERE subject_type='post' AND subject_id=p_post_id::text
   AND state IN ('checking','awaiting_review','refused') ORDER BY admitted_at DESC LIMIT 1 FOR UPDATE;
 has_adm := FOUND;
 SELECT * INTO prior FROM public.moderation_subject_state
   WHERE subject_type='post' AND subject_id=p_post_id::text FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'post_not_found'; END IF;
 version := public.post_review_version_v1(to_jsonb(post),to_jsonb(prior));
 fingerprint := encode(sha256(convert_to(jsonb_build_array(p_action,p_classification,p_appeal_id,
   p_reason_codes,p_payload)::text,'UTF8')),'hex');
 -- Lost-response retry is allowed only while the complete resulting review
 -- snapshot remains unchanged, for this actor, action and exact request.
 SELECT a.payload->'reviewResult' INTO replay FROM public.privilege_audit_log a
  WHERE a.actor_account_id=p_actor AND a.target_type='content' AND a.target_id='post:'||p_post_id::text
    AND a.payload->>'reviewedVersion'=p_expected_review_version
    AND a.payload->>'reviewRequest'=fingerprint AND a.payload->>'resultingVersion'=version
  ORDER BY a.created_at DESC LIMIT 1;
 IF replay IS NOT NULL THEN
   IF p_action='overturn' THEN
     SELECT * INTO appeal FROM public.appeal_submissions WHERE id=p_appeal_id FOR UPDATE;
     IF NOT FOUND OR appeal.status<>'overturned' OR appeal.reviewed_by IS DISTINCT FROM p_actor THEN
       RAISE EXCEPTION 'review_conflict';
     END IF;
   END IF;
   RETURN replay || jsonb_build_object('replayed',true,'updated',to_jsonb(prior),
     'post',jsonb_build_object('id',post.id,'media',post.media,'metadata',post.metadata),
     'appeal',CASE WHEN p_action='overturn' THEN to_jsonb(appeal) ELSE NULL END);
 END IF;
 IF version IS DISTINCT FROM p_expected_review_version THEN RAISE EXCEPTION 'review_conflict'; END IF;
 -- media safety: a subject carrying a restricted child-safety code, or with an
 -- open child-safety case, is not cleared, restored or overturned here by any
 -- tier; admin/root use the restricted path (media_safety_human_decision_v1
 -- with p_restricted, or the child-safety case workflow).
 IF p_action IN ('clear','restore','overturn') AND (public.media_safety_restricted_subject_v1('post', p_post_id::text)
     OR (has_adm AND public.media_safety_admission_restricted_v1(adm.id))) THEN
   RAISE EXCEPTION 'restricted_review_required';
 END IF;
 own_decision := prior.actioned_by IS NOT DISTINCT FROM p_actor;
 -- Clear is also a restore when it releases an existing human restriction.
 -- Ordinary automatic pending-review holds keep the existing mod Clear gate.
 IF p_action IN ('restore','overturn') OR (p_action='clear' AND prior.actioned_by IS NOT NULL
     AND prior.visibility_state<>'visible') THEN
   IF actor_tier='mod' AND NOT own_decision THEN RAISE EXCEPTION 'restore_scope_forbidden'; END IF;
   IF actor_tier='admin' AND prior.actioned_by IS NOT NULL AND NOT own_decision THEN
     SELECT tier INTO prior_actor_tier FROM public.privileged_accounts WHERE id=prior.actioned_by;
     IF prior_actor_tier IS NULL OR prior_actor_tier IN ('admin','root') THEN RAISE EXCEPTION 'restore_scope_forbidden'; END IF;
   END IF;
 END IF;
 IF p_action='overturn' THEN
   SELECT * INTO appeal FROM public.appeal_submissions WHERE id=p_appeal_id FOR UPDATE;
   IF NOT FOUND OR appeal.subject_type<>'post' OR appeal.subject_id<>p_post_id::text THEN RAISE EXCEPTION 'appeal_not_found'; END IF;
   IF appeal.status NOT IN ('open','under_review','escalated') THEN RAISE EXCEPTION 'review_conflict'; END IF;
 END IF;
 updated := prior;
 IF p_action='classify' THEN
   next_rank := CASE p_classification WHEN 'general' THEN 0 WHEN 'mature' THEN 1 WHEN 'prohibited' THEN 2 END;
   IF next_rank IS NULL THEN RAISE EXCEPTION 'invalid_classification'; END IF;
   previous_classification := CASE WHEN post.metadata->>'contentClassification' IN ('general','mature','prohibited')
     THEN post.metadata->>'contentClassification' END;
   prior_rank := CASE previous_classification WHEN 'general' THEN 0 WHEN 'mature' THEN 1 WHEN 'prohibited' THEN 2 END;
   lowered := coalesce(next_rank<prior_rank,false);
   IF lowered AND actor_tier='mod' THEN RAISE EXCEPTION 'classification_lowering_requires_admin'; END IF;
   changed := previous_classification IS DISTINCT FROM p_classification;
   IF changed THEN
     PERFORM set_config('rora.enforced_classification_writer','moderation',true);
     UPDATE public.rora_posts SET metadata=jsonb_set(CASE WHEN jsonb_typeof(metadata)='object' THEN metadata ELSE '{}'::jsonb END,
       '{contentClassification}',to_jsonb(p_classification)) WHERE id=p_post_id RETURNING * INTO post;
     PERFORM set_config('rora.enforced_classification_writer','',true);
   END IF;
   previous_state := jsonb_build_object('contentClassification',previous_classification);
   new_state := jsonb_build_object('contentClassification',p_classification);
   event_kind := 'reviewed'; audit_kind := 'content_classified';
 ELSE
   IF has_adm THEN
     -- media safety: record the person's decision for THIS revision and release
     -- through the one release path (it sets visible/clean, humanClearedAt,
     -- actioned_by, the outbox row; this function writes the event and audit).
     prior_writer := coalesce(current_setting('rora.media_safety_writer', true), '');
     PERFORM set_config('rora.media_safety_writer','decision',true);
     UPDATE public.media_admissions SET human_decision=jsonb_build_object('actor',p_actor,'tier',actor_tier,'decision','clear',
       'revision',adm.revision,'at',clock_timestamp(),'session',p_session,'via','decide_reviewed_post_v1'),
       decided_at=clock_timestamp() WHERE id=adm.id;
     PERFORM set_config('rora.media_safety_writer',prior_writer,true);
     released := public.media_safety_release_v1(adm.id, adm.revision, jsonb_build_object('type','human','accountId',p_actor,
       'tier',actor_tier,'session',p_session,'eventWrittenBy','decide_reviewed_post_v1'));
     IF released->>'outcome' IS DISTINCT FROM 'released' THEN
       RAISE EXCEPTION 'media_admission_release_refused' USING DETAIL = coalesce(released->>'outcome','unknown');
     END IF;
     UPDATE public.moderation_subject_state SET
       reason_codes=CASE WHEN cardinality(p_reason_codes)>0 THEN to_jsonb(p_reason_codes) ELSE reason_codes END,
       updated_at=clock_timestamp() WHERE id=prior.id RETURNING * INTO updated;
   ELSE
   UPDATE public.moderation_subject_state SET visibility_state='visible', decision_state='clean', actioned_by=p_actor,
     reason_codes=CASE WHEN cardinality(p_reason_codes)>0 THEN to_jsonb(p_reason_codes) ELSE reason_codes END,
     metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('humanClearedAt',clock_timestamp(),'humanClearedBy',p_actor),
     updated_at=clock_timestamp() WHERE id=prior.id RETURNING * INTO updated;
   END IF;
   previous_state := jsonb_build_object('visibility',prior.visibility_state,'decision',prior.decision_state);
   new_state := jsonb_build_object('visibility',updated.visibility_state,'decision',updated.decision_state);
   event_kind := CASE WHEN p_action='clear' THEN 'cleared' ELSE 'restored' END;
   audit_kind := CASE WHEN p_action='clear' THEN 'content_cleared' ELSE 'content_restored' END;
 END IF;
 IF p_action='overturn' THEN
   UPDATE public.appeal_submissions SET status='overturned',reviewed_by=p_actor,review_notes=p_payload->>'note',
     resolved_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=p_appeal_id RETURNING * INTO appeal;
   INSERT INTO public.appeal_events(appeal_id,event_type,actor_account_id,notes)
     VALUES(p_appeal_id,'overturned',p_actor,p_payload->>'note');
 END IF;
 result_version := public.post_review_version_v1(to_jsonb(post),to_jsonb(updated));
 result := jsonb_build_object('updated',to_jsonb(updated),'restoredOwnDecision',own_decision,
   'changed',changed,'previous',previous_classification,'classification',p_classification,'lowered',lowered,
   'post',jsonb_build_object('id',post.id,'media',post.media,'metadata',post.metadata),
   'appeal',CASE WHEN p_action='overturn' THEN to_jsonb(appeal) ELSE NULL END,
   'reviewVersion',result_version,'reviewedVersion',p_expected_review_version,'replayed',false);
 INSERT INTO public.moderation_events(subject_type,subject_id,event_type,actor_type,actor_id,previous_state,new_state,reason_codes,ip_address,session_id)
 VALUES('post',p_post_id::text,event_kind,actor_tier,p_actor::text,
   previous_state||jsonb_build_object('reviewVersion',p_expected_review_version),
   new_state||jsonb_build_object('reviewVersion',result_version),to_jsonb(coalesce(p_reason_codes,'{}')),p_ip_address,p_session::text);
 INSERT INTO public.privilege_audit_log(actor_kind,actor_account_id,actor_tier,action_type,target_type,target_id,payload,ip_address,session_id)
 VALUES('privileged_account',p_actor,actor_tier,audit_kind,'content','post:'||p_post_id::text,
   coalesce(p_payload,'{}')||jsonb_build_object('subjectType','post','reviewedVersion',p_expected_review_version,
     'resultingVersion',result_version,'reviewRequest',fingerprint,'reviewAction',p_action,
     'previousState',previous_state,'newState',new_state,'lowered',lowered,'appealId',p_appeal_id,
     -- Store only state/decision output: source text, media and metadata never
     -- enter audit payloads. A retry reconstructs current source under lock.
     'reviewResult',result-'post'-'updated'-'appeal'),p_ip_address,p_session)
 RETURNING id INTO audit_id;
 RETURN result||jsonb_build_object('auditId',audit_id);
END $_$;

REVOKE ALL ON FUNCTION public.media_safety_human_decision_v1(uuid, uuid, uuid, text, text, text[], boolean, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_human_decision_v1(uuid, uuid, uuid, text, text, text[], boolean, text, text) TO service_role;
REVOKE ALL ON FUNCTION public.decide_reviewed_post_v1(bigint, text, text, uuid, uuid, text, text[], jsonb, text, uuid) FROM PUBLIC, anon, authenticated;

COMMIT;
