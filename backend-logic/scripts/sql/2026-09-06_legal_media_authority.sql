BEGIN;
CREATE TABLE IF NOT EXISTS public.owned_media_objects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 bucket text NOT NULL, object_key text NOT NULL,
 owner_user_id bigint, audience text NOT NULL DEFAULT 'owner' CHECK(audience IN ('owner','profile','independent')),
 created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz,
 provenance text NOT NULL DEFAULT 'upload',
 UNIQUE(bucket,object_key),
 CHECK(owner_user_id IS NOT NULL OR audience='independent')
);
ALTER TABLE public.owned_media_objects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.owned_media_objects FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.owned_media_objects TO service_role;
-- Do not set the historical bucket private until its classified inventory and
-- URL rewrite have been reviewed. New uploads require a private origin already.

CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o owned_media_objects; r record; bound boolean:=false; allowed boolean:=false;
 main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text;
BEGIN
 SELECT * INTO o FROM owned_media_objects WHERE id=p_id AND deleted_at IS NULL;
 IF NOT FOUND OR account_is_hidden(o.owner_user_id) OR account_is_hidden(p_viewer) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM media_erasure_ledger l WHERE l.bucket=o.bucket AND l.object_key=o.object_key) THEN RETURN; END IF;
 IF o.audience='independent' THEN RETURN NEXT o; RETURN; END IF;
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
   allowed:=allowed OR p_viewer=o.owner_user_id OR ((profile_scope IN ('public','everyone') OR (profile_scope IN ('friends','followers') AND friend)) AND (r.audience='public' OR (r.audience='friends' AND friend)));
  END IF;
 END LOOP;
 FOR r IN SELECT p.*,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id
  WHERE p.user_id=o.owner_user_id AND (media_value_references_v1(p.media,o) OR media_value_references_v1(p.metadata,o)) LOOP
  bound:=true;
  IF (r.verse_id IS NOT NULL AND r.verse_status IS DISTINCT FROM 'active') OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='post' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  IF r.verse_id IS NULL OR r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id::text=r.verse_id AND m.user_id=p_viewer AND m.status='active') THEN
   allowed:=allowed OR p_viewer=o.owner_user_id OR
    (r.visibility='public' AND NOT EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=r.user_id AND st.verse_type=r.verse_type AND st.settings#>>'{privacy,accountPrivate}'='true')) OR
    (r.visibility IN ('verse_only','followers') AND EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id::text=r.verse_id AND m.user_id=p_viewer AND m.status='active')) OR
    (r.verse_id IS NULL AND r.visibility='followers' AND friend);
  END IF;
 END LOOP;
 FOR r IN SELECT m.id,m.thread_id FROM main_messages m WHERE m.sender_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(m.meta->'attachments',o)) LOOP
  bound:=true;
  IF EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=r.thread_id AND user_id=p_viewer);
 END LOOP;
 FOR r IN SELECT m.*,a.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status FROM dm_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=a.verse_id
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF r.verse_status IS DISTINCT FROM 'active' OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM dm_members d JOIN verse_sub_accounts a ON a.id=d.subaccount_id JOIN verse_memberships m ON m.subaccount_id=a.id AND m.verse_id=r.verse_id AND m.user_id=a.user_id AND m.status='active'
    WHERE d.thread_id=r.thread_id AND a.user_id=p_viewer AND a.deactivated_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,a.verse_id FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
  WHERE m.channel_id IS NULL AND m.room_id IS NULL AND a.user_id=o.owner_user_id
   AND (media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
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
  IF r.verse_status IS DISTINCT FROM 'active' OR r.channel_status IS DISTINCT FROM 'active' OR r.room_status IS DISTINCT FROM 'active'
   OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active'
   AND (p_viewer=r.owner_user_id OR m.role IN ('member','mod','moderator'))
   AND (NOT r.is_private OR p_viewer=r.owner_user_id OR EXISTS(SELECT 1 FROM verse_chat_room_members rm WHERE rm.room_id=r.room_id AND rm.user_id=p_viewer AND rm.status='active'))
   AND (p_viewer=r.owner_user_id OR r.read_policy='members' OR (r.read_policy='mod' AND m.role IN ('mod','moderator'))));
 END LOOP;
 FOR r IN SELECT b.*,a.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_boards b JOIN verse_sub_accounts a ON a.id=b.subaccount_id LEFT JOIN verses v ON v.verse_id=a.verse_id
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(to_jsonb(b.cover_image_url),o) OR media_value_references_v1(to_jsonb(b.cover_media_url),o) OR (o.bucket='rora-media' AND b.cover_image_object_key=o.object_key)) LOOP
  bound:=true;
  IF r.verse_status IS DISTINCT FROM 'active' THEN RETURN; END IF;
  allowed:=allowed OR ((NOT r.is_private OR p_viewer=o.owner_user_id) AND (r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active')));
 END LOOP;
 FOR r IN SELECT v.* FROM verses v WHERE v.owner_user_id=o.owner_user_id AND (media_value_references_v1(v.builder_config,o) OR media_value_references_v1(v.compiled_payload,o)) LOOP
  bound:=true;IF NOT media_verse_is_available_v1(r.verse_id) THEN RETURN; END IF;
  allowed:=allowed OR r.visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active');
 END LOOP;
 -- Verse identity references stay within the current Verse and persona scope.
 FOR r IN SELECT a.*,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_sub_accounts a LEFT JOIN verses v ON v.verse_id=a.verse_id
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(a.profiledata,o) OR media_value_references_v1(a.acc_settings,o)) LOOP
  bound:=true;IF r.deactivated_at IS NOT NULL OR r.verse_status IS DISTINCT FROM 'active' THEN RETURN; END IF;
  allowed:=allowed OR p_viewer=o.owner_user_id OR ((r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active'))
    AND coalesce(r.acc_settings#>>'{verse_settings,privacy,accountPrivate}',r.acc_settings#>>'{privacy,accountPrivate}','false')='false');
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;
 RETURN;
END;
$$;
REVOKE ALL ON FUNCTION public.authorize_owned_media(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_owned_media(uuid,bigint) TO service_role;
-- Classified resource rows are an existing ownership/audience authority. This
-- fallback never makes an unreferenced historical object public.
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media(p_bucket text,p_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
 WHERE r.storage_bucket=p_bucket AND r.storage_object_key=p_key
 AND r.visibility='public' AND r.status='active' AND r.moderation_status='clean'
 AND r.deleted_at IS NULL AND r.archived_at IS NULL
 AND v.status='active' AND v.visibility='public' AND NOT account_is_hidden(r.created_by_user_id)
 AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='resource' AND s.subject_id=r.id::text AND s.visibility_state<>'visible'));
$$;
REVOKE ALL ON FUNCTION public.authorize_public_resource_media(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_public_resource_media(text,text) TO service_role;
COMMIT;
