-- Roll back only with the matching backend/portal rollback; legacy decisions
-- are unversioned again. Existing decision/audit rows remain unchanged.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.decide_reviewed_post_v1(bigint,text,text,uuid,uuid,text,text[],jsonb,text,uuid);
DROP FUNCTION IF EXISTS public.get_post_moderation_review_v1(bigint);
DROP FUNCTION IF EXISTS public.post_review_version_v1(jsonb,jsonb);
CREATE OR REPLACE FUNCTION public.set_post_content_classification_v1(
  p_post_id bigint, p_classification text, p_actor uuid, p_session uuid,
  p_ip_address text DEFAULT NULL, p_reason_codes text[] DEFAULT '{}'::text[], p_payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE actor_tier text; post rora_posts; previous text; next_rank integer; previous_rank integer; lowered boolean; audit_id uuid;
BEGIN
 next_rank := CASE p_classification WHEN 'general' THEN 0 WHEN 'mature' THEN 1 WHEN 'prohibited' THEN 2 END;
 IF next_rank IS NULL THEN RAISE EXCEPTION 'invalid_classification'; END IF;
 SELECT a.tier INTO actor_tier FROM privileged_accounts a
  WHERE a.id = p_actor AND a.status = 'active' AND a.tier IN ('mod', 'admin', 'root');
 IF actor_tier IS NULL THEN RAISE EXCEPTION 'moderator_required'; END IF;
 IF p_session IS NULL OR NOT EXISTS(SELECT 1 FROM privileged_sessions s WHERE s.id = p_session AND s.account_id = p_actor
   AND s.invalidated_at IS NULL AND s.expires_at > clock_timestamp()) THEN
  RAISE EXCEPTION 'moderator_session_required';
 END IF;
 SELECT * INTO post FROM rora_posts WHERE id = p_post_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'post_not_found'; END IF;
 IF jsonb_typeof(post.metadata) = 'object' AND (post.metadata->>'contentClassification') IN ('general', 'mature', 'prohibited') THEN
  previous := post.metadata->>'contentClassification';
 END IF;
 previous_rank := CASE previous WHEN 'general' THEN 0 WHEN 'mature' THEN 1 WHEN 'prohibited' THEN 2 END;
 lowered := previous_rank IS NOT NULL AND next_rank < previous_rank;
 IF lowered AND actor_tier = 'mod' THEN RAISE EXCEPTION 'classification_lowering_requires_admin'; END IF;
 IF previous IS NOT DISTINCT FROM p_classification THEN
  -- A repeat (a retried request) changes nothing and records nothing.
  RETURN jsonb_build_object('changed', false, 'previous', previous, 'classification', p_classification, 'lowered', false,
   'post', jsonb_build_object('id', post.id, 'media', post.media, 'metadata', post.metadata));
 END IF;
 PERFORM set_config('rora.enforced_classification_writer', 'moderation', true);
 UPDATE rora_posts
    SET metadata = jsonb_set(CASE WHEN jsonb_typeof(metadata) = 'object' THEN metadata ELSE '{}'::jsonb END,
                             '{contentClassification}', to_jsonb(p_classification))
  WHERE id = p_post_id
 RETURNING * INTO post;
 PERFORM set_config('rora.enforced_classification_writer', '', true);
 INSERT INTO moderation_events(subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state,
   reason_codes, ip_address, session_id)
 VALUES ('post', p_post_id::text, 'reviewed', actor_tier, p_actor::text,
   jsonb_build_object('contentClassification', previous), jsonb_build_object('contentClassification', p_classification),
   to_jsonb(coalesce(p_reason_codes, '{}'::text[])), p_ip_address, p_session::text);
 INSERT INTO privilege_audit_log(actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload,
   ip_address, session_id)
 VALUES ('privileged_account', p_actor, actor_tier, 'content_classified', 'content', 'post:' || p_post_id::text,
   CASE WHEN jsonb_typeof(p_payload) = 'object' THEN p_payload ELSE '{}'::jsonb END
     || jsonb_build_object('subjectType', 'post', 'previousClassification', previous, 'newClassification', p_classification,
          'lowered', lowered),
   p_ip_address, p_session)
 RETURNING id INTO audit_id;
 RETURN jsonb_build_object('changed', true, 'previous', previous, 'classification', p_classification, 'lowered', lowered,
  'auditId', audit_id, 'post', jsonb_build_object('id', post.id, 'media', post.media, 'metadata', post.metadata));
END $function$;
REVOKE ALL ON FUNCTION public.set_post_content_classification_v1(bigint, text, uuid, uuid, text, text[], jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_post_content_classification_v1(bigint, text, uuid, uuid, text, text[], jsonb) TO service_role;

COMMIT;
NOTIFY pgrst, 'reload schema';
