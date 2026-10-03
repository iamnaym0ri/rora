-- Rollback for TRACK_B_2026-10-03_ban_hides_content.sql (Phase 8B round 3).
--
-- Restores the three functions that migration replaces to their production
-- definitions before it (verbatim pg_get_functiondef, md5 below), then drops
-- the two predicates it added. Order: the readers first, so nothing still
-- calls the predicates when they go.
--   public.lifecycle_hidden_existing_subjects  md5(pg_get_functiondef) 266564b8e73aec4e1454408dabd46182
--   public.media_account_unavailable_v1  md5(pg_get_functiondef) ce8d438ac29ffe5e8f0f6d938b3fedbd
--   public.media_verse_is_available_v1  md5(pg_get_functiondef) a2dd7cfe64b00fb92383e5a4e61b7c67
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_ban_hides_content.rollback.sql

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- public.lifecycle_hidden_existing_subjects
CREATE OR REPLACE FUNCTION public.lifecycle_hidden_existing_subjects(p_type text, p_ids text[])
 RETURNS TABLE(subject_id text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF p_type='post' THEN
  RETURN QUERY SELECT p.id::text FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE p.id::text=ANY(p_ids) AND (account_is_hidden(p.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='comment' THEN
  RETURN QUERY SELECT c.id::text FROM rora_comments c LEFT JOIN rora_posts p ON p.id=c.post_id LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE c.id::text=ANY(p_ids) AND (account_is_hidden(c.user_id) OR account_is_hidden(p.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='main_dm_message' THEN
  RETURN QUERY SELECT m.id::text FROM main_messages m WHERE m.id::text=ANY(p_ids) AND account_is_hidden(m.sender_id);
 ELSIF p_type='verse_dm_message' THEN
  RETURN QUERY SELECT m.id::text FROM dm_messages m JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id
   WHERE m.id::text=ANY(p_ids) AND account_is_hidden(s.user_id);
 ELSIF p_type='verse_chat_message' THEN
  RETURN QUERY SELECT m.id::text FROM verse_chat_messages m JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=s.verse_id
   WHERE m.id::text=ANY(p_ids) AND (account_is_hidden(s.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='user_profile' THEN
  RETURN QUERY SELECT u.id::text FROM rora u WHERE u.id::text=ANY(p_ids) AND account_is_hidden(u.id);
 ELSIF p_type='verse_profile' THEN
  RETURN QUERY SELECT s.id::text FROM verse_sub_accounts s WHERE s.id::text=ANY(p_ids) AND account_is_hidden(s.user_id);
 ELSIF p_type='resource' THEN
  RETURN QUERY SELECT r.id::text FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
   WHERE r.id::text=ANY(p_ids) AND (account_is_hidden(r.created_by_user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='seed_asset' THEN
  RETURN; -- Independent licensed assets have a separate permission/AI gate.
 ELSE RAISE EXCEPTION 'unknown_lifecycle_subject';
 END IF;
END;
$function$;

-- public.media_account_unavailable_v1
CREATE OR REPLACE FUNCTION public.media_account_unavailable_v1(p_user bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT account_is_hidden(p_user) OR EXISTS(SELECT 1 FROM account_deactivation_requests WHERE user_id=p_user AND status='active')
 OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='user' AND subject_id=p_user::text AND visibility_state<>'visible')
$function$;

-- public.media_verse_is_available_v1
CREATE OR REPLACE FUNCTION public.media_verse_is_available_v1(p_verse bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM verses v WHERE v.verse_id=p_verse AND v.status='active' AND (v.is_predefined OR NOT account_is_hidden(v.owner_user_id))
  AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='verse' AND st.subject_id=v.verse_id::text AND st.visibility_state<>'visible')
  AND NOT EXISTS(SELECT 1 FROM verse_platform_containment c WHERE c.verse_id=v.verse_id AND c.state='quarantined'));
$function$;

DROP FUNCTION IF EXISTS public.account_content_hidden_v1(bigint);
DROP FUNCTION IF EXISTS public.account_is_banned_v1(bigint);

DO $$
BEGIN
  IF NOT public.media_cache_runtime_ready_v1() THEN
    RAISE EXCEPTION 'media runtime would not be ready after rollback; missing: %', public.media_cache_runtime_missing_v1();
  END IF;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
