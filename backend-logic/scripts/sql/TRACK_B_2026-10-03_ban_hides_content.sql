-- Track B, Phase 8B round 3: a ban hides the account's existing content.
--
-- Owner decision (2026-10-03, round 3): "ban policy should hide existing
-- content". Before this, a ban or suspension wrote
-- moderation_subject_state(user_profile, removed) and revoked the account's
-- sessions, but no content reader consulted it: the byte authority looked for
-- subject_type 'user' (the column's CHECK forbids it), and the lifecycle
-- readers only knew deletion, erasure, restore and eligibility states. A
-- banned author's posts, comments, messages, persona and pictures stayed
-- visible.
--
-- What changes:
--   1. account_is_banned_v1(user): a removed user_profile state is a ban in
--      force, except a suspension whose suspended_until has passed -- exactly
--      how sign-in (identityService) decides, so the two cannot disagree. A
--      suspension with no readable end stays in force, as at sign-in. Lifting
--      a ban (visibility back to visible) ends it at once; a suspension ends at
--      its time with no write needed.
--   2. account_content_hidden_v1(user) = account_is_hidden(user) OR banned.
--      account_is_hidden itself is NOT changed: it also drives the deletion
--      purge, the content-write guards, AI-learning consent and the restore
--      privacy contract, none of which a ban should alter.
--   3. The content readers use the new predicate in place of account_is_hidden:
--      - lifecycle_hidden_existing_subjects: every reader that filters through
--        lifecycle_hidden_subjects (the moderation read filter on Main lists,
--        details and feed packets; the Verse feed; Verse resources) now drops
--        a banned account's posts, comments (and comments on its posts), Main
--        and Verse direct messages, Verse chat, profile, personas and
--        resources;
--      - media_account_unavailable_v1: the byte authority refuses a banned
--        owner's objects (and a banned viewer), so known URLs stop serving;
--      - media_verse_is_available_v1: a banned owner's own Verse is
--        unavailable, as for a deleted owner.
--      Main's Verse read rule (roraArch/services/mainPostAccess.js) calls the
--      same predicate for self-Verse owners.
--
-- Edge cache: the ban write itself (moderation_subject_state, an authority
-- table whose INSERT counts) already enqueues the namespace-wide purge.
--
-- Production at authoring time (read-only, 2026-10-03): 4 user_profile
-- moderation rows, all visible, none banned -- nothing changes visibility at
-- apply time. Rehearsed on a fresh current-schema clone
-- (tests/r3BanContentAndContainment.restore.mjs): apply, behaviour, rollback,
-- re-apply. Rollback: TRACK_B_2026-10-03_ban_hides_content.rollback.sql
-- restores the three replaced functions verbatim and drops the two predicates.
-- No table, column, index, policy or existing grant changes.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- 1. Is this account banned or suspended right now? Mirrors sign-in
--    (identityService): a removed user_profile state is a ban, unless it is a
--    suspension whose end has passed. A suspension with no readable end stays
--    in force, as sign-in treats it.
CREATE OR REPLACE FUNCTION public.account_is_banned_v1(p_user_id bigint)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE st record; ends_at timestamptz;
BEGIN
 SELECT s.visibility_state, s.metadata INTO st FROM moderation_subject_state s
  WHERE s.subject_type = 'user_profile' AND s.subject_id = p_user_id::text;
 IF NOT FOUND OR st.visibility_state IS DISTINCT FROM 'removed' THEN RETURN false; END IF;
 IF st.metadata->>'ban_type' = 'suspension' THEN
  BEGIN
   ends_at := (st.metadata->>'suspended_until')::timestamptz;
  EXCEPTION WHEN others THEN
   ends_at := NULL;
  END;
  IF ends_at IS NOT NULL AND ends_at <= statement_timestamp() THEN RETURN false; END IF;
 END IF;
 RETURN true;
END
$function$;

-- 2. Whose content readers must not see: the lifecycle states that already
--    hid an account (account_is_hidden, unchanged) plus a ban in force.
CREATE OR REPLACE FUNCTION public.account_content_hidden_v1(p_user_id bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT account_is_hidden(p_user_id) OR account_is_banned_v1(p_user_id);
$function$;

REVOKE ALL ON FUNCTION public.account_is_banned_v1(bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.account_content_hidden_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_is_banned_v1(bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.account_content_hidden_v1(bigint) TO service_role;

-- 3. The content readers: every account_is_hidden(...) call in these three
--    functions becomes account_content_hidden_v1(...). Nothing else changes
--    (generated from production's own pg_get_functiondef text).
-- lifecycle_hidden_existing_subjects: 9 call(s) swapped; md5 before 266564b8e73aec4e1454408dabd46182
CREATE OR REPLACE FUNCTION public.lifecycle_hidden_existing_subjects(p_type text, p_ids text[])
 RETURNS TABLE(subject_id text)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
 IF p_type='post' THEN
  RETURN QUERY SELECT p.id::text FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE p.id::text=ANY(p_ids) AND (account_content_hidden_v1(p.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='comment' THEN
  RETURN QUERY SELECT c.id::text FROM rora_comments c LEFT JOIN rora_posts p ON p.id=c.post_id LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
   WHERE c.id::text=ANY(p_ids) AND (account_content_hidden_v1(c.user_id) OR account_content_hidden_v1(p.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='main_dm_message' THEN
  RETURN QUERY SELECT m.id::text FROM main_messages m WHERE m.id::text=ANY(p_ids) AND account_content_hidden_v1(m.sender_id);
 ELSIF p_type='verse_dm_message' THEN
  RETURN QUERY SELECT m.id::text FROM dm_messages m JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id
   WHERE m.id::text=ANY(p_ids) AND account_content_hidden_v1(s.user_id);
 ELSIF p_type='verse_chat_message' THEN
  RETURN QUERY SELECT m.id::text FROM verse_chat_messages m JOIN verse_sub_accounts s ON s.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=s.verse_id
   WHERE m.id::text=ANY(p_ids) AND (account_content_hidden_v1(s.user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='user_profile' THEN
  RETURN QUERY SELECT u.id::text FROM rora u WHERE u.id::text=ANY(p_ids) AND account_content_hidden_v1(u.id);
 ELSIF p_type='verse_profile' THEN
  RETURN QUERY SELECT s.id::text FROM verse_sub_accounts s WHERE s.id::text=ANY(p_ids) AND account_content_hidden_v1(s.user_id);
 ELSIF p_type='resource' THEN
  RETURN QUERY SELECT r.id::text FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
   WHERE r.id::text=ANY(p_ids) AND (account_content_hidden_v1(r.created_by_user_id) OR v.status IN ('archived','discarded','deleted','removed'));
 ELSIF p_type='seed_asset' THEN
  RETURN; -- Independent licensed assets have a separate permission/AI gate.
 ELSE RAISE EXCEPTION 'unknown_lifecycle_subject';
 END IF;
END;
$function$;

-- media_account_unavailable_v1: 1 call(s) swapped; md5 before ce8d438ac29ffe5e8f0f6d938b3fedbd
CREATE OR REPLACE FUNCTION public.media_account_unavailable_v1(p_user bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT account_content_hidden_v1(p_user) OR EXISTS(SELECT 1 FROM account_deactivation_requests WHERE user_id=p_user AND status='active')
 OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='user' AND subject_id=p_user::text AND visibility_state<>'visible')
$function$;

-- media_verse_is_available_v1: 1 call(s) swapped; md5 before a2dd7cfe64b00fb92383e5a4e61b7c67
CREATE OR REPLACE FUNCTION public.media_verse_is_available_v1(p_verse bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM verses v WHERE v.verse_id=p_verse AND v.status='active' AND (v.is_predefined OR NOT account_content_hidden_v1(v.owner_user_id))
  AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='verse' AND st.subject_id=v.verse_id::text AND st.visibility_state<>'visible')
  AND NOT EXISTS(SELECT 1 FROM verse_platform_containment c WHERE c.verse_id=v.verse_id AND c.state='quarantined'));
$function$;

-- Applying this must never take media down.
DO $$
BEGIN
  IF NOT public.media_cache_runtime_ready_v1() THEN
    RAISE EXCEPTION 'media runtime would not be ready; missing: %', public.media_cache_runtime_missing_v1();
  END IF;
END $$;

COMMIT;
NOTIFY pgrst, 'reload schema';
