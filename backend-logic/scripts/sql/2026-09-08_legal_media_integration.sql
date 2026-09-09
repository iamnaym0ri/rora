-- Reviewed integration amendment. Original six preparation files and Claude's
-- external historical-inventory SQL remain immutable. No object is erased here.
-- Run before the media cutover; the postlude restores this authority after the
-- original ten transition files. Independent classification is not a license.
BEGIN;
CREATE TABLE public.media_delivery_reviews (
 object_id uuid PRIMARY KEY REFERENCES public.owned_media_objects(id) ON DELETE CASCADE,
 public_delivery boolean NOT NULL DEFAULT false,
 shared_cache boolean NOT NULL DEFAULT false,
 rights_basis text NOT NULL CHECK(rights_basis IN ('owned','licensed','public_domain')),
 evidence_reference text NOT NULL CHECK(length(btrim(evidence_reference))>0),
 reviewed_by text NOT NULL CHECK(length(btrim(reviewed_by))>0),
 reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 review_until timestamptz NOT NULL,
 nonpersonal_stable_asset boolean NOT NULL DEFAULT false,
 CHECK(review_until>reviewed_at),
 CHECK(NOT shared_cache OR (public_delivery AND nonpersonal_stable_asset))
);
COMMENT ON TABLE public.media_delivery_reviews IS 'Permission for public delivery only; no training, embedding or other purpose is granted. Review absence denies independent assets without deleting the inventory.';
CREATE TABLE public.media_trusted_origins (
 origin text PRIMARY KEY CHECK(origin ~ '^https://[a-z0-9.-]+(:[0-9]+)?$'),
 storage_origin boolean NOT NULL DEFAULT false,
 api_origin boolean NOT NULL DEFAULT false
);
INSERT INTO media_trusted_origins VALUES
 ('https://api.rorasocial.com',false,true),
 ('https://storage.rorasocial.com',true,false),
 ('https://tsghhaohnxlbdsrawsbc.supabase.co',true,false);
ALTER TABLE media_delivery_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_trusted_origins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_delivery_reviews,media_trusted_origins FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_delivery_reviews,media_trusted_origins TO service_role;

-- Exact registered historical URL or a first-party owned-object path. Never
-- search for a UUID/key inside text. Only media-bearing leaves are traversed;
-- captions, user links and arbitrary text are not binding evidence.
CREATE OR REPLACE FUNCTION public.media_value_references_v1(p_value jsonb,p_object public.owned_media_objects)
RETURNS boolean LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE node record; v text; base text; v_origin text; keys text[]; buckets text[];
BEGIN
 IF p_value IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(p_value)='string' THEN
  v:=p_value#>>'{}';
  IF v LIKE '%#%' OR v ~ '[[:cntrl:]]' THEN RETURN false; END IF;
  base:=split_part(v,'?',1);
  IF base='/media/owned/'||p_object.id::text THEN RETURN true; END IF;
  v_origin:=substring(base from '^(https://[^/]+)');
  IF v_origin IS NULL THEN RETURN false; END IF;
  IF base=v_origin||'/media/owned/'||p_object.id::text
   AND EXISTS(SELECT 1 FROM media_trusted_origins t WHERE t.origin=v_origin AND t.api_origin) THEN RETURN true; END IF;
  RETURN base=ANY(p_object.legacy_urls)
   AND EXISTS(SELECT 1 FROM media_trusted_origins t WHERE t.origin=v_origin AND t.storage_origin)
   AND base LIKE v_origin||'/storage/v1/object/public/'||p_object.bucket||'/%'
   AND NOT EXISTS(SELECT 1 FROM owned_media_objects x WHERE x.id<>p_object.id AND base=ANY(x.legacy_urls));
 ELSIF jsonb_typeof(p_value)='array' THEN
  FOR node IN SELECT value FROM jsonb_array_elements(p_value) LOOP
   IF media_value_references_v1(node.value,p_object) THEN RETURN true; END IF;
  END LOOP;
 ELSIF jsonb_typeof(p_value)='object' THEN
  SELECT array_agg(DISTINCT value) INTO keys FROM jsonb_each_text(p_value)
   WHERE key IN ('storageObjectKey','storage_object_key','storagePath','objectKey') AND value IS NOT NULL;
  SELECT array_agg(DISTINCT value) INTO buckets FROM jsonb_each_text(p_value)
   WHERE key IN ('storageBucket','storage_bucket') AND value IS NOT NULL;
  IF coalesce(cardinality(keys),0)>1 OR coalesce(cardinality(buckets),0)>1 THEN RETURN false; END IF;
  IF cardinality(keys)=1 THEN
   IF keys[1]<>p_object.object_key OR coalesce(buckets[1],'rora-media')<>p_object.bucket THEN RETURN false; END IF;
   -- A contradictory explicit URL must not be laundered by a matching key.
   FOR node IN SELECT key,value FROM jsonb_each(p_value) WHERE key IN ('url','media_url','src') AND jsonb_typeof(value)='string' LOOP
    IF NOT media_value_references_v1(node.value,p_object) THEN RETURN false; END IF;
   END LOOP;
   RETURN true;
  END IF;
  FOR node IN SELECT key,value FROM jsonb_each(p_value) LOOP
   IF (jsonb_typeof(node.value) IN ('object','array') OR
       node.key ~* '^(url|src|uri|media|media_url|attachments|image|images|avatar|poster|thumbnail|logo|cover|profile_picture|banner_picture|background_image|.*ImageUrl|.*MediaUrl|.*Picture|.*Image|.*Images)$')
      AND media_value_references_v1(node.value,p_object) THEN RETURN true; END IF;
  END LOOP;
 END IF;
 RETURN false;
END $$;
-- One corroborated legacy DM: bind only the sender's current authored row on
-- a verified Storage origin with the exact bucket/key path (no substring).
UPDATE owned_media_objects o SET legacy_urls=ARRAY(
 SELECT DISTINCT split_part(m.media_url,'?',1) FROM dm_messages m
 JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
 JOIN media_trusted_origins t ON t.storage_origin
 WHERE a.user_id=o.owner_user_id
 AND split_part(m.media_url,'?',1)=t.origin||'/storage/v1/object/public/'||o.bucket||'/'||o.object_key
 AND m.media_url NOT LIKE '%#%')
WHERE o.provenance='historical-inventory-classified:2026-09-08/dm-attachment-authored-row'
 AND cardinality(o.legacy_urls)=0;

CREATE FUNCTION public.media_account_unavailable_v1(p_user bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT account_is_hidden(p_user) OR EXISTS(SELECT 1 FROM account_deactivation_requests WHERE user_id=p_user AND status='active')
 OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='user' AND subject_id=p_user::text AND visibility_state<>'visible')
$$;
REVOKE ALL ON FUNCTION media_account_unavailable_v1(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION media_account_unavailable_v1(bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.authorize_owned_media_v2(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o owned_media_objects; r record; bound boolean:=false; allowed boolean:=false;
 main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text;
BEGIN
 SELECT * INTO o FROM owned_media_objects WHERE id=p_id AND deleted_at IS NULL;
 IF NOT FOUND OR media_account_unavailable_v1(o.owner_user_id) OR media_account_unavailable_v1(p_viewer) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM media_erasure_ledger l WHERE l.bucket=o.bucket AND l.object_key=o.object_key) THEN RETURN; END IF;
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
   allowed:=allowed OR p_viewer=o.owner_user_id OR ((profile_scope IN ('public','everyone') OR (profile_scope IN ('friends','followers') AND friend)) AND (r.audience='public' OR (r.audience='friends' AND friend)));
  END IF;
 END LOOP;
 FOR r IN SELECT p.*,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id
  WHERE p.user_id=o.owner_user_id AND (media_value_references_v1(p.media,o) OR media_value_references_v1(p.metadata->'media',o) OR media_value_references_v1(p.metadata->'attachments',o)) LOOP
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
  allowed:=allowed OR EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=r.thread_id AND user_id=p_viewer AND closed_at IS NULL);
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
REVOKE ALL ON FUNCTION public.authorize_owned_media_v2(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_owned_media_v2(uuid,bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.media_shared_cache_window_v1(p_id uuid)
RETURNS timestamptz LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT r.review_until FROM media_delivery_reviews r JOIN owned_media_objects o ON o.id=r.object_id
 WHERE o.id=p_id AND o.audience='independent' AND o.deleted_at IS NULL
 AND r.public_delivery AND r.shared_cache AND r.nonpersonal_stable_asset AND r.review_until>statement_timestamp()
$$;
REVOKE ALL ON FUNCTION media_value_references_v1(jsonb,owned_media_objects),media_shared_cache_window_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION media_value_references_v1(jsonb,owned_media_objects),media_shared_cache_window_v1(uuid) TO service_role;
-- Existing entry point and return type are preserved.
CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT * FROM authorize_owned_media_v2(p_id,p_viewer)
$$;
CREATE FUNCTION public.authorize_public_resource_media_v2(p_bucket text,p_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
 LEFT JOIN verse_sub_accounts a ON a.id=r.created_by_subaccount_id
 WHERE r.storage_bucket=p_bucket AND r.storage_object_key=p_key
 AND r.visibility='public' AND r.status='active' AND r.moderation_status='clean'
 AND r.deleted_at IS NULL AND r.archived_at IS NULL
 AND media_verse_is_available_v1(v.verse_id) AND v.visibility='public'
 AND NOT media_account_unavailable_v1(v.owner_user_id)
 AND NOT media_account_unavailable_v1(coalesce(r.created_by_user_id,a.user_id))
 AND (a.id IS NULL OR a.deactivated_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='resource' AND st.subject_id=r.id::text AND st.visibility_state<>'visible'));
$$;
REVOKE ALL ON FUNCTION authorize_public_resource_media_v2(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION authorize_public_resource_media_v2(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media(p_bucket text,p_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT authorize_public_resource_media_v2(p_bucket,p_key)
$$;
COMMIT;
