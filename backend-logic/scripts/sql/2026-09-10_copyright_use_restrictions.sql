BEGIN;
-- One reviewed publication/use, independent of safety moderation and rights
-- metadata. No physical deletion, no scheduled restoration, no expiry override.
CREATE TABLE public.copyright_use_restrictions (
 case_reference text NOT NULL, source_table text NOT NULL, source_id text NOT NULL,
 object_scope uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
 active boolean NOT NULL, actor_id uuid NOT NULL REFERENCES privileged_accounts(id),
 assessment_ref text NOT NULL, review_at timestamptz NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 purge_generation bigint NOT NULL,
 PRIMARY KEY(case_reference,source_table,source_id,object_scope),
 CHECK(source_table IN ('rora_posts','user_profiles','verse_sub_accounts','main_messages','dm_messages','verse_chat_messages','verse_boards','verses','verse_resources','owned_media_objects'))
);
CREATE INDEX copyright_active_use ON copyright_use_restrictions(source_table,source_id) WHERE active;
ALTER TABLE copyright_use_restrictions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON copyright_use_restrictions FROM PUBLIC,anon,authenticated;
GRANT SELECT ON copyright_use_restrictions TO service_role;

-- Minimal evidence inventory, not a second public copy. A case hold has a
-- purpose reference and a hard expiry; a review never renews it implicitly.
CREATE TABLE public.copyright_media_holds (
 case_reference text NOT NULL, bucket text NOT NULL, object_key text NOT NULL,
 assessment_ref text NOT NULL, review_at timestamptz NOT NULL, expires_at timestamptz NOT NULL,
 PRIMARY KEY(case_reference,bucket,object_key)
);
ALTER TABLE copyright_media_holds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON copyright_media_holds FROM PUBLIC,anon,authenticated;
GRANT SELECT ON copyright_media_holds TO service_role;

CREATE FUNCTION public.copyright_use_restricted_v1(p_table text,p_id text,p_object uuid DEFAULT NULL) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM copyright_use_restrictions WHERE active AND source_table=p_table AND source_id=p_id
  AND (object_scope='00000000-0000-0000-0000-000000000000' OR object_scope=p_object))
$$;

CREATE FUNCTION public.set_copyright_use_restriction_v1(p_case text,p_table text,p_id text,p_object uuid,p_actor uuid,p_active boolean,p_assessment text,p_review_at timestamptz)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE generation bigint; previous copyright_use_restrictions; scope uuid:=coalesce(p_object,'00000000-0000-0000-0000-000000000000');
BEGIN
 IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN RAISE EXCEPTION 'copyright_operator_required'; END IF;
 IF p_case !~ '^RORA-[0-9a-f-]{36}$' OR p_assessment IS NULL OR length(btrim(p_assessment)) NOT BETWEEN 1 AND 300
  OR p_assessment ~ E'[\\n\\r]' OR p_review_at<=clock_timestamp() OR p_review_at>clock_timestamp()+interval '90 days' THEN RAISE EXCEPTION 'copyright_review_required'; END IF;
 SELECT * INTO previous FROM copyright_use_restrictions WHERE case_reference=p_case AND source_table=p_table AND source_id=p_id AND object_scope=scope FOR UPDATE;
 IF NOT FOUND AND NOT p_active THEN RAISE EXCEPTION 'copyright_restriction_missing'; END IF;
 IF previous.active IS NOT DISTINCT FROM p_active AND previous.assessment_ref=p_assessment THEN RETURN previous.purge_generation; END IF;
 IF p_active AND NOT EXISTS(SELECT 1 FROM media_storage_references r WHERE r.source_table=p_table AND r.source_id=p_id AND r.active
   AND (p_object IS NULL OR EXISTS(SELECT 1 FROM owned_media_objects o WHERE o.id=p_object AND o.bucket=r.bucket AND o.object_key=r.object_key)))
  AND NOT (p_table='owned_media_objects' AND p_object::text=p_id AND EXISTS(SELECT 1 FROM owned_media_objects WHERE id=p_object AND audience='independent' AND deleted_at IS NULL))
 THEN RAISE EXCEPTION 'copyright_exact_use_required'; END IF;
 IF p_active THEN
  INSERT INTO copyright_media_holds(case_reference,bucket,object_key,assessment_ref,review_at,expires_at)
   SELECT p_case,bucket,object_key,p_assessment,p_review_at,clock_timestamp()+interval '90 days'
   FROM media_storage_references r WHERE r.source_table=p_table AND r.source_id=p_id AND r.active
    AND (p_object IS NULL OR EXISTS(SELECT 1 FROM owned_media_objects o WHERE o.id=p_object AND o.bucket=r.bucket AND o.object_key=r.object_key))
   UNION SELECT p_case,bucket,object_key,p_assessment,p_review_at,clock_timestamp()+interval '90 days'
    FROM owned_media_objects WHERE p_table='owned_media_objects' AND id=p_object
   ON CONFLICT DO NOTHING;
 END IF;
 generation:=enqueue_media_invalidation_v1();
 INSERT INTO copyright_use_restrictions(case_reference,source_table,source_id,object_scope,active,actor_id,assessment_ref,review_at,purge_generation)
 VALUES(p_case,p_table,p_id,scope,p_active,p_actor,p_assessment,p_review_at,generation)
 ON CONFLICT(case_reference,source_table,source_id,object_scope) DO UPDATE SET active=excluded.active,actor_id=excluded.actor_id,
  assessment_ref=excluded.assessment_ref,review_at=excluded.review_at,purge_generation=excluded.purge_generation,updated_at=clock_timestamp();
 INSERT INTO privilege_audit_log(actor_account_id,actor_tier,action_type,target_type,target_id,payload)
 SELECT id,tier,CASE WHEN p_active THEN 'copyright_use_restricted' ELSE 'copyright_use_released' END,'platform',p_case,
  jsonb_build_object('sourceTable',p_table,'sourceId',p_id,'objectScope',scope,'assessmentRef',p_assessment,'purgeGeneration',generation)
 FROM privileged_accounts WHERE id=p_actor;
 RETURN generation;
END $$;

-- Existing application readers already call this common lifecycle filter. A
-- copyright hold adds no changes to the underlying safety/deletion states.
ALTER FUNCTION lifecycle_hidden_subjects(text,text[]) RENAME TO lifecycle_hidden_subjects_before_copyright_v1;
CREATE FUNCTION public.lifecycle_hidden_subjects(p_type text,p_ids text[]) RETURNS TABLE(subject_id text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT subject_id FROM lifecycle_hidden_subjects_before_copyright_v1(p_type,p_ids)
 UNION
 SELECT c.source_id FROM copyright_use_restrictions c WHERE c.active AND c.object_scope='00000000-0000-0000-0000-000000000000'
 AND c.source_id=ANY(p_ids) AND c.source_table=CASE p_type WHEN 'post' THEN 'rora_posts'
 WHEN 'main_dm_message' THEN 'main_messages' WHEN 'verse_dm_message' THEN 'dm_messages'
 WHEN 'verse_chat_message' THEN 'verse_chat_messages' WHEN 'user_profile' THEN 'user_profiles'
 WHEN 'verse_profile' THEN 'verse_sub_accounts' WHEN 'resource' THEN 'verse_resources' END
$$;
REVOKE ALL ON FUNCTION copyright_use_restricted_v1(text,text,uuid),set_copyright_use_restriction_v1(text,text,text,uuid,uuid,boolean,text,timestamptz),lifecycle_hidden_subjects(text,text[]) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION copyright_use_restricted_v1(text,text,uuid),set_copyright_use_restriction_v1(text,text,text,uuid,uuid,boolean,text,timestamptz),lifecycle_hidden_subjects(text,text[]) TO service_role;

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

REVOKE ALL ON FUNCTION authorize_owned_media_v4(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION authorize_owned_media_v4(uuid,bigint) TO service_role;
CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL) RETURNS SETOF owned_media_objects LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT * FROM authorize_owned_media_v4(p_id,p_viewer) $$;
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media_v3(p_bucket text, p_key text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM verse_resources r JOIN verses v ON v.verse_id=r.verse_id
 LEFT JOIN verse_sub_accounts a ON a.id=r.created_by_subaccount_id
 WHERE r.storage_bucket=p_bucket AND r.storage_object_key=p_key
 AND NOT copyright_use_restricted_v1('verse_resources',r.id::text)
 AND r.visibility='public' AND r.status='active' AND r.moderation_status='clean'
 AND r.deleted_at IS NULL AND r.archived_at IS NULL
 AND media_verse_is_available_v1(v.verse_id) AND v.visibility='public'
 AND (v.is_predefined OR NOT media_account_unavailable_v1(v.owner_user_id))
 AND NOT media_account_unavailable_v1(coalesce(r.created_by_user_id,a.user_id))
 AND (a.id IS NULL OR a.deactivated_at IS NULL)
 AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='resource' AND st.subject_id=r.id::text AND st.visibility_state<>'visible'));
$function$;

REVOKE ALL ON FUNCTION authorize_public_resource_media_v3(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION authorize_public_resource_media_v3(text,text) TO service_role;
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media(p_bucket text,p_key text) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT authorize_public_resource_media_v3(p_bucket,p_key) AND NOT EXISTS(SELECT 1 FROM media_storage_fences WHERE bucket=p_bucket AND object_key=p_key AND state<>'live') $$;
CREATE OR REPLACE FUNCTION public.begin_media_storage_removal_v1(p_bucket text, p_key text, p_kind text DEFAULT NULL::text, p_id text DEFAULT NULL::text, p_token uuid DEFAULT NULL::uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid bigint;
BEGIN
 IF p_bucket IS NULL OR p_key IS NULL OR p_key='' THEN RAISE EXCEPTION 'invalid_media_object'; END IF;
 IF p_kind='account' THEN
  SELECT cleanup_user_id INTO uid FROM account_deletion_requests WHERE id=p_id::bigint AND claim_token=p_token AND status='purging' AND purge_after<=clock_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 ELSIF p_kind='main_thread' THEN
  IF EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=p_id::bigint AND closed_at IS NULL)
   OR NOT EXISTS(SELECT 1 FROM media_removal_steps WHERE kind='main_thread' AND entity_id=p_id AND completed_at IS NULL)
  THEN RAISE EXCEPTION 'thread_still_available'; END IF;
 ELSIF p_kind IS NOT NULL THEN RAISE EXCEPTION 'unsupported_media_removal_context';
 END IF;
 IF EXISTS(SELECT 1 FROM copyright_media_holds WHERE bucket=p_bucket AND object_key=p_key AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'media_evidence_hold'; END IF;
 PERFORM touch_media_fence_v1(p_bucket,p_key);
 IF EXISTS(SELECT 1 FROM media_storage_references r WHERE r.bucket=p_bucket AND r.object_key=p_key AND r.active
  AND NOT(coalesce(p_kind='account' AND r.owner_user_id=uid,false) OR coalesce(p_kind='main_thread' AND r.source_table='main_messages' AND r.scope_id=p_id,false)))
 THEN RETURN 'retained_current_reference'; END IF;
 UPDATE media_storage_fences SET state='removing',started_at=coalesce(started_at,clock_timestamp()),updated_at=clock_timestamp()
  WHERE bucket=p_bucket AND object_key=p_key AND state<>'removed';
 UPDATE owned_media_objects SET deleted_at=coalesce(deleted_at,clock_timestamp()) WHERE bucket=p_bucket AND object_key=p_key;
 RETURN 'removing';
END $function$;
COMMIT;
