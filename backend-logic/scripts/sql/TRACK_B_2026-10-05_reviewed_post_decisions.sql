-- Main closure S2.A. An approval covers the post and moderation state actually
-- displayed, not whatever happens to be current when the click arrives.
-- Additive service-role RPCs; no data backfill, new table or policy change.
-- Legacy classification fails closed until the matching backend is deployed.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.post_review_version_v1(p_post jsonb, p_state jsonb)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
 SELECT encode(sha256(convert_to(jsonb_build_object(
   'post', jsonb_build_object('id', p_post->'id', 'user_id', p_post->'user_id',
     'text_content', p_post->'text_content', 'caption', p_post->'caption', 'media', p_post->'media',
     'metadata', p_post->'metadata', 'visibility', p_post->'visibility', 'updated_at', p_post->'updated_at',
     'post_type', p_post->'post_type', 'hashtags', p_post->'hashtags', 'mentions', p_post->'mentions',
     'verse_id', p_post->'verse_id', 'verse_type', p_post->'verse_type', 'verse_subaccount_id', p_post->'verse_subaccount_id'),
   'moderation', p_state)::text, 'UTF8')), 'hex')
$$;
REVOKE ALL ON FUNCTION public.post_review_version_v1(jsonb,jsonb) FROM PUBLIC, anon, authenticated, service_role;

-- One MVCC statement snapshot supplies BOTH displayed content and its token.
CREATE OR REPLACE FUNCTION public.get_post_moderation_review_v1(p_post_id bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
 SELECT jsonb_build_object('post', to_jsonb(p), 'modState', to_jsonb(s),
   'reviewVersion', public.post_review_version_v1(to_jsonb(p), to_jsonb(s)))
 FROM public.rora_posts p JOIN public.moderation_subject_state s
   ON s.subject_type = 'post' AND s.subject_id = p.id::text WHERE p.id = p_post_id
$$;
REVOKE ALL ON FUNCTION public.get_post_moderation_review_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_post_moderation_review_v1(bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.decide_reviewed_post_v1(
 p_post_id bigint, p_action text, p_expected_review_version text, p_actor uuid, p_session uuid,
 p_ip_address text DEFAULT NULL, p_reason_codes text[] DEFAULT '{}', p_payload jsonb DEFAULT '{}',
 p_classification text DEFAULT NULL, p_appeal_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE
 actor_tier text; prior_actor_tier text; post public.rora_posts; prior public.moderation_subject_state;
 updated public.moderation_subject_state; appeal public.appeal_submissions; version text; result_version text;
 previous_classification text; next_rank integer; prior_rank integer; lowered boolean := false;
 own_decision boolean; fingerprint text; replay jsonb; result jsonb; event_kind text; audit_kind text;
 previous_state jsonb; new_state jsonb; audit_id uuid; changed boolean := true;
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
   UPDATE public.moderation_subject_state SET visibility_state='visible', decision_state='clean', actioned_by=p_actor,
     reason_codes=CASE WHEN cardinality(p_reason_codes)>0 THEN to_jsonb(p_reason_codes) ELSE reason_codes END,
     metadata=coalesce(metadata,'{}'::jsonb)||jsonb_build_object('humanClearedAt',clock_timestamp(),'humanClearedBy',p_actor),
     updated_at=clock_timestamp() WHERE id=prior.id RETURNING * INTO updated;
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
END $$;
REVOKE ALL ON FUNCTION public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid) TO service_role;

-- Keep its signature for safe rollback/deployment ordering, but do not leave
-- an unversioned release/classification writer reachable through PostgREST.
CREATE OR REPLACE FUNCTION public.set_post_content_classification_v1(
 p_post_id bigint,p_classification text,p_actor uuid,p_session uuid,
 p_ip_address text DEFAULT NULL,p_reason_codes text[] DEFAULT '{}',p_payload jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN RAISE EXCEPTION 'review_precondition_required'; END $$;
COMMIT;
NOTIFY pgrst, 'reload schema';
