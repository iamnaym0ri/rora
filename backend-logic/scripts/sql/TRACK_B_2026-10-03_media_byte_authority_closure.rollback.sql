-- Rollback for TRACK_B_2026-10-03_media_byte_authority_closure.sql (Phase 8B round 3).
--
-- Restores the four functions that migration replaces to their definitions in
-- production before it, then removes what it added. Nothing here is retyped:
-- each CREATE OR REPLACE below is the verbatim pg_get_functiondef() output,
-- captured from the current-schema restore brought to production's state
-- (schema_current + TRACK_B_2026-10-03_media_invalidation_closure.sql +
-- TRACK_B_2026-10-03_push_session_ref.sql) and checked md5-identical to
-- production (read-only, 2026-10-03) before it was written:
--
--   public.media_verse_is_available_v1(bigint)     md5(pg_get_functiondef) 11a92b2bc588ac3c9a83f765cbe704aa
--   public.authorize_owned_media_v4(uuid,bigint)   md5(pg_get_functiondef) 730ec4a9c0a95dfe862726f4000b6b17
--   public.media_authority_change_v2()             md5(pg_get_functiondef) 6f2dffae4027165d4d62fbe8f668b7b5
--   public.media_cache_runtime_missing_v1()        md5(pg_get_functiondef) b67d890b8146ea3ca29718c10bd2d2f0
--
-- After this file those four md5s are production's again, the trigger on
-- verse_platform_containment is gone, media_jsonb_truthy_v1 is gone, and
-- readiness is true over the 32 authority tables it checked before. CREATE OR
-- REPLACE keeps each function's grants. Order: the functions first (so nothing
-- still calls media_jsonb_truthy_v1), then the trigger, then the helper.
--
-- Rehearsed by tests/r3MediaAuthorityClosure.restore.mjs (apply, roll back,
-- re-apply on a fresh clone of the current-schema restore).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f TRACK_B_2026-10-03_media_byte_authority_closure.rollback.sql

BEGIN;

SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

-- public.media_verse_is_available_v1(bigint)
CREATE OR REPLACE FUNCTION public.media_verse_is_available_v1(p_verse bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM verses v WHERE v.verse_id=p_verse AND v.status='active' AND (v.is_predefined OR NOT account_is_hidden(v.owner_user_id))
  AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='verse' AND st.subject_id=v.verse_id::text AND st.visibility_state<>'visible'));
$function$;

-- public.authorize_owned_media_v4(uuid,bigint)
CREATE OR REPLACE FUNCTION public.authorize_owned_media_v4(p_id uuid, p_viewer bigint DEFAULT NULL::bigint)
 RETURNS SETOF owned_media_objects
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o owned_media_objects; r record; bound boolean:=false; allowed boolean:=false;
 main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text;
BEGIN
 SELECT * INTO o FROM owned_media_objects WHERE id=p_id AND deleted_at IS NULL;
 IF NOT FOUND OR media_account_unavailable_v1(o.owner_user_id) OR media_account_unavailable_v1(p_viewer) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM media_erasure_ledger l WHERE l.bucket=o.bucket AND l.object_key=o.object_key) OR EXISTS(SELECT 1 FROM media_storage_fences f WHERE f.bucket=o.bucket AND f.object_key=o.object_key AND f.state<>'live') THEN RETURN; END IF;
 IF copyright_use_restricted_v1('owned_media_objects',o.id::text,o.id) THEN RETURN; END IF;
 IF o.audience='independent' THEN
  IF EXISTS(SELECT 1 FROM media_delivery_reviews dr WHERE dr.object_id=o.id AND dr.public_delivery AND dr.review_until>statement_timestamp()) THEN RETURN NEXT o; END IF;
  RETURN;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM rora WHERE id=o.owner_user_id) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM user_blocks WHERE kind='block' AND ((user_id=o.owner_user_id AND blocked_user_id=p_viewer) OR (blocked_user_id=o.owner_user_id AND user_id=p_viewer))) THEN RETURN; END IF;
 friend:=EXISTS(SELECT 1 FROM friends WHERE user_id=o.owner_user_id AND friend_id=p_viewer)
  AND EXISTS(SELECT 1 FROM friends WHERE friend_id=o.owner_user_id AND user_id=p_viewer);
 SELECT settings->'privacy' INTO main_privacy FROM rora_main_settings WHERE user_id=o.owner_user_id;
 SELECT privacy_settings INTO profile_privacy FROM user_profiles WHERE user_id=o.owner_user_id;
 profile_scope:=coalesce(main_privacy->>'profileVisibility',profile_privacy->>'profileVisibility','public');
 -- Current profile fields, including their per-field audience. Superseded URLs
 -- do not remain public merely because the original upload was a profile image.
 FOR r IN SELECT 'profile_picture' field,to_jsonb(profile_picture) value,'public' audience FROM user_profiles WHERE user_id=o.owner_user_id
  UNION ALL SELECT 'banner_picture',to_jsonb(banner_picture),coalesce(main_privacy->>'bannerVisibility',privacy_settings->>'banner_visibility','public') FROM user_profiles WHERE user_id=o.owner_user_id
  UNION ALL SELECT 'background_image',to_jsonb(background_image),coalesce(main_privacy->>'backgroundVisibility',privacy_settings->>'background_visibility','public') FROM user_profiles WHERE user_id=o.owner_user_id LOOP
  IF media_value_references_v1(r.value,o) THEN
   bound:=true;
   IF copyright_use_restricted_v1('user_profiles',o.owner_user_id::text,o.id) THEN CONTINUE; END IF;
   allowed:=allowed OR p_viewer=o.owner_user_id OR ((profile_scope IN ('public','everyone') OR (profile_scope IN ('friends','followers') AND friend)) AND (r.audience='public' OR (r.audience='friends' AND friend)));
  END IF;
 END LOOP;
 FOR r IN SELECT p.*,v.verse_id resolved_verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM rora_posts p LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(p.verse_id,p.verse_subaccount_id,p.user_id)
  WHERE p.user_id=o.owner_user_id AND (media_value_references_v1(p.media,o) OR media_value_references_v1(p.metadata->'media',o) OR media_value_references_v1(p.metadata->'attachments',o)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('rora_posts',r.id::text,o.id) THEN CONTINUE; END IF;
  IF (r.verse_id IS NOT NULL AND r.verse_status IS DISTINCT FROM 'active') OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='post' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  IF r.verse_id IS NULL OR r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active') THEN
   allowed:=allowed OR p_viewer=o.owner_user_id OR
    (r.visibility='public' AND NOT EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=r.user_id AND st.verse_type=r.verse_type AND st.settings#>>'{privacy,accountPrivate}'='true')) OR
    (r.visibility IN ('verse_only','followers') AND EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active')) OR
    (r.verse_id IS NULL AND r.visibility='followers' AND friend);
  END IF;
 END LOOP;
 FOR r IN SELECT m.id,m.thread_id FROM main_messages m WHERE m.sender_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(m.meta->'attachments',o)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('main_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=r.thread_id AND user_id=p_viewer AND closed_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status FROM dm_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('dm_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF r.verse_status IS DISTINCT FROM 'active' OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM dm_members d JOIN verse_sub_accounts a ON a.id=d.subaccount_id JOIN verse_memberships m ON m.subaccount_id=a.id AND m.verse_id=r.verse_id AND m.user_id=a.user_id AND m.status='active'
    WHERE d.thread_id=r.thread_id AND a.user_id=p_viewer AND a.deactivated_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id) verse_id FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
  WHERE m.channel_id IS NULL AND m.room_id IS NULL AND a.user_id=o.owner_user_id
   AND (media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_chat_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF NOT media_verse_is_available_v1(r.verse_id) OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM verse_chat_memberships cm JOIN verse_sub_accounts a ON a.id=cm.subaccount_id
    JOIN verse_memberships m ON m.subaccount_id=a.id AND m.user_id=a.user_id AND m.verse_id=a.verse_id AND m.status='active'
   WHERE cm.verse_type=r.verse_type AND cm.channel_key=r.channel_key AND a.user_id=p_viewer AND a.verse_id=r.verse_id AND a.deactivated_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.id,c.id channel_id,c.room_id,c.read_policy,c.status channel_status,room.status room_status,room.is_private,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.owner_user_id
  FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
  LEFT JOIN verse_chat_channels c ON c.id=m.channel_id AND c.room_id=m.room_id AND c.verse_id=a.verse_id
  LEFT JOIN verse_chat_rooms room ON room.id=c.room_id AND room.verse_id=c.verse_id LEFT JOIN verses v ON v.verse_id=c.verse_id
  WHERE (m.channel_id IS NOT NULL OR m.room_id IS NOT NULL) AND a.user_id=o.owner_user_id AND (media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_chat_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF r.verse_status IS DISTINCT FROM 'active' OR r.channel_status IS DISTINCT FROM 'active' OR r.room_status IS DISTINCT FROM 'active'
   OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active'
   AND (p_viewer=r.owner_user_id OR m.role IN ('member','mod','moderator'))
   AND (NOT r.is_private OR p_viewer=r.owner_user_id OR EXISTS(SELECT 1 FROM verse_chat_room_members rm WHERE rm.room_id=r.room_id AND rm.user_id=p_viewer AND rm.status='active'))
   AND (p_viewer=r.owner_user_id OR r.read_policy='members' OR (r.read_policy='mod' AND m.role IN ('mod','moderator'))));
 END LOOP;
 FOR r IN SELECT b.*,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_boards b JOIN verse_sub_accounts a ON a.id=b.subaccount_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(to_jsonb(b.cover_image_url),o) OR media_value_references_v1(to_jsonb(b.cover_media_url),o) OR (o.bucket='rora-media' AND b.cover_image_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_boards',r.id::text,o.id) THEN CONTINUE; END IF;
  IF r.verse_status IS DISTINCT FROM 'active' THEN RETURN; END IF;
  allowed:=allowed OR ((NOT r.is_private OR p_viewer=o.owner_user_id) AND (r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active')));
 END LOOP;
 FOR r IN SELECT v.* FROM verses v WHERE v.owner_user_id=o.owner_user_id AND (media_value_references_v1(v.builder_config,o) OR media_value_references_v1(v.compiled_payload,o)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verses',r.verse_id::text,o.id) THEN CONTINUE; END IF;IF NOT media_verse_is_available_v1(r.verse_id) THEN RETURN; END IF;
  allowed:=allowed OR r.visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active');
 END LOOP;
 -- Verse identity references stay within the current Verse and persona scope.
 FOR r IN SELECT a.*,v.verse_id resolved_verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_sub_accounts a LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(a.profiledata,o) OR media_value_references_v1(a.acc_settings,o)) LOOP
  IF r.deactivated_at IS NOT NULL OR r.verse_status IS DISTINCT FROM 'active' THEN CONTINUE; END IF;
  bound:=true;
  IF copyright_use_restricted_v1('verse_sub_accounts',r.id::text,o.id) THEN CONTINUE; END IF; -- This relationship grants nothing; other real parents are assessed independently.
  allowed:=allowed OR p_viewer=o.owner_user_id OR ((r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active'))
    AND coalesce(r.acc_settings#>>'{verse_settings,privacy,accountPrivate}',r.acc_settings#>>'{privacy,accountPrivate}','false')='false');
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;
 RETURN;
END;
$function$;

-- public.media_authority_change_v2()
CREATE OR REPLACE FUNCTION public.media_authority_change_v2()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE ignore_fields text[]:=ARRAY['updated_at','last_active_at','last_accessed_at','like_count','comment_count','share_count','view_count','save_count','last_read_at'];
BEGIN
 IF TG_OP='UPDATE' AND public.protected_representation_only_v1(TG_TABLE_NAME,to_jsonb(OLD),to_jsonb(NEW)) THEN RETURN NULL; END IF;
 IF TG_OP='UPDATE' AND (to_jsonb(NEW)-ignore_fields) IS NOT DISTINCT FROM (to_jsonb(OLD)-ignore_fields) THEN RETURN NULL; END IF;
 IF TG_OP='INSERT' AND TG_TABLE_NAME NOT IN ('moderation_subject_state','account_deactivation_requests','account_deletion_requests',
  'account_erasure_ledger','media_erasure_ledger','user_profiles','rora_main_settings','verse_user_settings','media_delivery_reviews',
  'media_content_restrictions') THEN RETURN NULL; END IF;
 PERFORM enqueue_media_invalidation_v1();RETURN NULL;
END $function$;

-- public.media_cache_runtime_missing_v1()
CREATE OR REPLACE FUNCTION public.media_cache_runtime_missing_v1()
 RETURNS text[]
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT coalesce(array_agg(missing ORDER BY missing), ARRAY[]::text[]) FROM (
  SELECT 'queue:media' AS missing
   WHERE NOT EXISTS (SELECT 1 FROM media_cache_invalidation WHERE scope = 'media')
  UNION ALL
  SELECT 'function:' || f FROM unnest(ARRAY[
    'enqueue_media_invalidation_v1','claim_media_invalidation_v1','finish_media_invalidation_v1',
    'media_delivery_generation_v1','media_delivery_progress_v1','media_request_generation_v1',
    'authorize_owned_media','authorize_owned_media_v4','authorize_public_resource_media','media_public_cache_window_v2',
    'media_authority_change_v2','media_invalidation_trigger_v1']) f
   WHERE NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
                     WHERE n.nspname = 'public' AND p.proname = f)
  UNION ALL
  SELECT 'trigger:' || t FROM unnest(ARRAY[
    'account_deactivation_requests','account_deletion_requests','account_erasure_ledger','dm_members','dm_messages',
    'friends','main_message_participants','main_messages','media_content_restrictions','media_delivery_reviews',
    'media_erasure_ledger','media_legacy_context_aliases','media_trusted_origins','moderation_subject_state',
    'owned_media_objects','rora','rora_main_settings','rora_posts','user_blocks','user_profiles','verse_boards',
    'verse_chat_channels','verse_chat_memberships','verse_chat_messages','verse_chat_room_members','verse_chat_rooms',
    'verse_memberships','verse_resource_links','verse_resources','verse_sub_accounts','verse_user_settings','verses']) t
   WHERE NOT EXISTS (SELECT 1 FROM pg_trigger tr JOIN pg_proc fn ON fn.oid = tr.tgfoid
                     WHERE tr.tgrelid = to_regclass('public.' || t) AND NOT tr.tgisinternal AND tr.tgenabled <> 'D'
                       AND fn.proname IN ('media_authority_change_v2', 'media_invalidation_trigger_v1'))
 ) gaps
$function$;

DROP TRIGGER IF EXISTS media_cache_invalidation ON public.verse_platform_containment;
DROP FUNCTION IF EXISTS public.media_jsonb_truthy_v1(jsonb);

-- Rolling back must never take media down either.
DO $$
BEGIN
  IF NOT public.media_cache_runtime_ready_v1() THEN
    RAISE EXCEPTION 'media runtime would not be ready after rollback; missing: %', public.media_cache_runtime_missing_v1();
  END IF;
END $$;

COMMIT;

NOTIFY pgrst, 'reload schema';
