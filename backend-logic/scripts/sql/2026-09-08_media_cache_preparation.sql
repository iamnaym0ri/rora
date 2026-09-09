-- Public caching correction. Compatible preparation: no account writer changes,
-- no cleanup worker activation, and no replay of the historical inventory.
-- The original nine applied SQL identities remain immutable.
BEGIN;
CREATE TABLE public.media_cache_invalidation (
 scope text PRIMARY KEY CHECK(scope='media'), generation bigint NOT NULL DEFAULT 0,
 processed_generation bigint NOT NULL DEFAULT 0, claim_generation bigint,
 claim_token uuid, claimed_until timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 first_pass_at timestamptz, attempts integer NOT NULL DEFAULT 0,
 last_error_code text, updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(processed_generation<=generation)
);
INSERT INTO media_cache_invalidation(scope) VALUES('media');
CREATE TABLE public.media_removal_steps (
 kind text NOT NULL CHECK(kind IN ('account','main_thread','resource')),
 entity_id text NOT NULL CHECK(length(entity_id) BETWEEN 1 AND 100),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 purge_generation bigint, completed_at timestamptz,
 claim_token uuid, claimed_until timestamptz, next_attempt_at timestamptz NOT NULL DEFAULT now(),
 attempts integer NOT NULL DEFAULT 0, last_error_code text,
 PRIMARY KEY(kind,entity_id)
);
ALTER TABLE media_cache_invalidation ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_removal_steps ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_cache_invalidation,media_removal_steps FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_cache_invalidation,media_removal_steps TO service_role;

CREATE FUNCTION public.enqueue_media_invalidation_v1() RETURNS bigint
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path=public AS $$
 UPDATE media_cache_invalidation SET generation=generation+1,updated_at=clock_timestamp()
 WHERE scope='media' RETURNING generation
$$;
CREATE FUNCTION public.claim_media_invalidation_v1() RETURNS SETOF media_cache_invalidation
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_cache_invalidation;
BEGIN
 SELECT * INTO r FROM media_cache_invalidation WHERE scope='media' AND generation>processed_generation
 AND next_attempt_at<=clock_timestamp() AND (claimed_until IS NULL OR claimed_until<clock_timestamp()) FOR UPDATE SKIP LOCKED;
 IF NOT FOUND THEN RETURN; END IF;
 UPDATE media_cache_invalidation SET claim_token=gen_random_uuid(),claimed_until=clock_timestamp()+interval '2 minutes',
 claim_generation=coalesce(claim_generation,generation),attempts=attempts+1
 WHERE scope='media' RETURNING * INTO r;
 RETURN NEXT r;
END $$;
CREATE FUNCTION public.finish_media_invalidation_v1(p_token uuid,p_error text DEFAULT NULL) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r media_cache_invalidation;
BEGIN
 SELECT * INTO r FROM media_cache_invalidation WHERE scope='media' AND claim_token=p_token AND claimed_until>clock_timestamp() FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'media_claim_expired'; END IF;
 IF p_error IS NOT NULL THEN
  UPDATE media_cache_invalidation SET claim_token=NULL,claimed_until=NULL,last_error_code=CASE WHEN p_error='skipped_unconfigured' THEN p_error ELSE 'purge_failed' END,
   next_attempt_at=clock_timestamp()+interval '1 minute' WHERE scope='media'; RETURN 'retry_required';
 END IF;
 IF r.first_pass_at IS NULL THEN
  -- Cacheable origin streams are bounded to 30 seconds. A second purge after
  -- 60 seconds catches any fill already in flight at the first accepted purge.
  UPDATE media_cache_invalidation SET first_pass_at=clock_timestamp(),claim_token=NULL,claimed_until=NULL,last_error_code=NULL,
   next_attempt_at=clock_timestamp()+interval '60 seconds' WHERE scope='media'; RETURN 'draining';
 END IF;
 IF r.first_pass_at>clock_timestamp()-interval '60 seconds' THEN RAISE EXCEPTION 'media_drain_pending'; END IF;
 UPDATE media_cache_invalidation SET processed_generation=r.claim_generation,claim_generation=NULL,first_pass_at=NULL,
  claim_token=NULL,claimed_until=NULL,last_error_code=NULL,next_attempt_at=clock_timestamp() WHERE scope='media';
 RETURN 'purge_requests_accepted';
END $$;


CREATE TABLE public.media_object_cleanup (
 object_id uuid PRIMARY KEY,bucket text NOT NULL,object_key text NOT NULL,
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(), reason text NOT NULL,
 claim_token uuid,claimed_until timestamptz,attempts integer NOT NULL DEFAULT 0,
 next_attempt_at timestamptz NOT NULL DEFAULT now(),purge_generation bigint,
 completed_at timestamptz,disposition text,last_error_code text,
 UNIQUE(bucket,object_key)
);
ALTER TABLE media_object_cleanup ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_object_cleanup FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_object_cleanup TO service_role;
-- The fence is a committed state transition, not a lock held over Storage I/O.
CREATE TABLE public.media_storage_fences (
 bucket text NOT NULL,object_key text NOT NULL,epoch bigint NOT NULL DEFAULT 0,
 state text NOT NULL DEFAULT 'live' CHECK(state IN ('live','removing','removed')),
 started_at timestamptz,updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(bucket,object_key)
);
CREATE TABLE public.media_storage_references (
 bucket text NOT NULL,object_key text NOT NULL,source_table text NOT NULL,source_id text NOT NULL,
 owner_user_id bigint,scope_id text,active boolean NOT NULL DEFAULT true,
 PRIMARY KEY(bucket,object_key,source_table,source_id)
);
CREATE INDEX media_storage_references_source ON media_storage_references(source_table,source_id);
CREATE INDEX owned_media_owner_cleanup_lookup ON owned_media_objects(owner_user_id,id);
CREATE INDEX owned_media_object_key_lookup ON owned_media_objects(object_key);
CREATE INDEX owned_media_legacy_urls_lookup ON owned_media_objects USING gin(legacy_urls);
CREATE INDEX media_object_cleanup_due ON media_object_cleanup(next_attempt_at,requested_at) WHERE completed_at IS NULL;
ALTER TABLE media_storage_fences ENABLE ROW LEVEL SECURITY;
ALTER TABLE media_storage_references ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_storage_fences,media_storage_references FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON media_storage_fences,media_storage_references TO service_role;
CREATE OR REPLACE FUNCTION public.authorize_owned_media_v3(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE o owned_media_objects; r record; bound boolean:=false; allowed boolean:=false;
 main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text;
BEGIN
 SELECT * INTO o FROM owned_media_objects WHERE id=p_id AND deleted_at IS NULL;
 IF NOT FOUND OR media_account_unavailable_v1(o.owner_user_id) OR media_account_unavailable_v1(p_viewer) THEN RETURN; END IF;
 IF EXISTS(SELECT 1 FROM media_erasure_ledger l WHERE l.bucket=o.bucket AND l.object_key=o.object_key) OR EXISTS(SELECT 1 FROM media_storage_fences f WHERE f.bucket=o.bucket AND f.object_key=o.object_key AND f.state<>'live') THEN RETURN; END IF;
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
 FOR r IN SELECT p.*,v.verse_id resolved_verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM rora_posts p LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(p.verse_id,p.verse_subaccount_id,p.user_id)
  WHERE p.user_id=o.owner_user_id AND (media_value_references_v1(p.media,o) OR media_value_references_v1(p.metadata->'media',o) OR media_value_references_v1(p.metadata->'attachments',o)) LOOP
  bound:=true;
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
  IF EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=r.thread_id AND user_id=p_viewer AND closed_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status FROM dm_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF r.verse_status IS DISTINCT FROM 'active' OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM dm_members d JOIN verse_sub_accounts a ON a.id=d.subaccount_id JOIN verse_memberships m ON m.subaccount_id=a.id AND m.verse_id=r.verse_id AND m.user_id=a.user_id AND m.status='active'
    WHERE d.thread_id=r.thread_id AND a.user_id=p_viewer AND a.deactivated_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id) verse_id FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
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
 FOR r IN SELECT b.*,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_boards b JOIN verse_sub_accounts a ON a.id=b.subaccount_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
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
 FOR r IN SELECT a.*,v.verse_id resolved_verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_sub_accounts a LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(a.profiledata,o) OR media_value_references_v1(a.acc_settings,o)) LOOP
  IF r.deactivated_at IS NOT NULL OR r.verse_status IS DISTINCT FROM 'active' THEN CONTINUE; END IF;
  bound:=true; -- This relationship grants nothing; other real parents are assessed independently.
  allowed:=allowed OR p_viewer=o.owner_user_id OR ((r.verse_visibility='public' OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active'))
    AND coalesce(r.acc_settings#>>'{verse_settings,privacy,accountPrivate}',r.acc_settings#>>'{privacy,accountPrivate}','false')='false');
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;
 RETURN;
END;
$$;
REVOKE ALL ON FUNCTION public.authorize_owned_media_v3(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_owned_media_v3(uuid,bigint) TO service_role;


CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT * FROM authorize_owned_media_v3(p_id,p_viewer)
$$;
-- Source/use approval can expire; caching follows current public authority.
-- No per-upload manual review and no classifier for personal/sensitive images.
CREATE FUNCTION public.media_public_cache_window_v2(p_id uuid) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT r.review_until FROM media_delivery_reviews r
 WHERE r.object_id=p_id AND r.public_delivery AND r.review_until>statement_timestamp()
$$;
CREATE FUNCTION public.media_delivery_generation_v1() RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT generation FROM media_cache_invalidation WHERE scope='media'
$$;
CREATE FUNCTION public.media_delivery_progress_v1(p_generation bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT jsonb_build_object('complete',processed_generation>=p_generation,
 'state',CASE WHEN processed_generation>=p_generation THEN 'complete' WHEN last_error_code IS NOT NULL THEN 'retrying' ELSE 'revoking' END,
 'updatedAt',updated_at)
 FROM media_cache_invalidation WHERE scope='media'
$$;
COMMENT ON FUNCTION media_public_cache_window_v2(uuid) IS 'Source review expiry for independent assets; shared_cache and nonpersonal_stable_asset are legacy review annotations, not a blanket public-user-media exclusion.';
REVOKE ALL ON FUNCTION enqueue_media_invalidation_v1(),claim_media_invalidation_v1(),finish_media_invalidation_v1(uuid,text),media_public_cache_window_v2(uuid),media_delivery_generation_v1(),media_delivery_progress_v1(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enqueue_media_invalidation_v1(),claim_media_invalidation_v1(),finish_media_invalidation_v1(uuid,text),media_public_cache_window_v2(uuid),media_delivery_generation_v1(),media_delivery_progress_v1(bigint) TO service_role;
COMMIT;
