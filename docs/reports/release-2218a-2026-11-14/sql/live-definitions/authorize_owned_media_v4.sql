CREATE OR REPLACE FUNCTION public.authorize_owned_media_v4(p_id uuid, p_viewer bigint DEFAULT NULL::bigint)
 RETURNS SETOF owned_media_objects
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o owned_media_objects; r record; bound boolean:=false; allowed boolean:=false;
 main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text; author_private boolean;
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
 FOR r IN SELECT p.*,v.verse_id resolved_verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility,
   coalesce(v.is_predefined,false) resolved_predefined,v.template_key resolved_template,
   (SELECT a.acc_settings FROM verse_sub_accounts a WHERE a.id=p.verse_subaccount_id AND a.user_id=p.user_id) author_acc
  FROM rora_posts p LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(p.verse_id,p.verse_subaccount_id,p.user_id)
  WHERE p.user_id=o.owner_user_id AND (media_value_references_v1(p.media,o) OR media_value_references_v1(p.metadata->'media',o) OR media_value_references_v1(p.metadata->'attachments',o)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('rora_posts',r.id::text,o.id) THEN CONTINUE; END IF;
  -- 5 (D8, defensive): pending_review hides the post in the read filter whatever its visibility.
  IF (r.verse_id IS NOT NULL AND r.verse_status IS DISTINCT FROM 'active') OR (EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='post' AND subject_id=r.id::text AND (visibility_state<>'visible' OR decision_state='pending_review')) AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1('post',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */) THEN RETURN; END IF;
  -- 2 (D3): a soft-archived Reader work is withdrawn; only its author keeps the bytes.
  IF r.verse_id IS NOT NULL AND jsonb_typeof(r.metadata->'reader')='object' AND media_jsonb_truthy_v1(r.metadata->'reader'->'archivedAt') THEN
   allowed:=allowed OR p_viewer=o.owner_user_id;
   CONTINUE;
  END IF;
  -- 3 (D1): author privacy, from where each kind of Verse stores it, for every tier.
  author_private:=r.verse_id IS NOT NULL AND CASE WHEN r.resolved_predefined
    THEN EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=r.user_id
          AND media_canonical_verse_type_v1(st.verse_type)=media_canonical_verse_type_v1(coalesce(r.resolved_template,r.verse_type))
          AND media_jsonb_truthy_v1(st.settings->'privacy'->'accountPrivate'))
    ELSE media_jsonb_truthy_v1(coalesce(nullif(r.author_acc->'settings','null'::jsonb),nullif(r.author_acc->'verse_settings','null'::jsonb),
           nullif(r.author_acc->'verseSettings','null'::jsonb))->'privacy'->'accountPrivate') END;
  IF author_private AND p_viewer IS DISTINCT FROM o.owner_user_id THEN CONTINUE; END IF;
  IF r.verse_id IS NULL OR r.verse_visibility='public' OR EXISTS(SELECT 1 FROM public.verses fg JOIN public.verse_sub_accounts seat
    ON seat.user_id=p_viewer AND (seat.verse_id IS NULL OR seat.verse_id=fg.verse_id)
    AND media_canonical_verse_type_v1(seat.versetype)=media_canonical_verse_type_v1(fg.template_key)
    WHERE fg.verse_id=r.resolved_verse_id AND fg.verse_id IN (1,2,3,4) AND fg.is_predefined
      AND fg.status='active' AND seat.deactivated_at IS NULL AND seat.purged_at IS NULL) OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active') THEN
   allowed:=allowed OR p_viewer=o.owner_user_id OR
    (r.visibility='public' AND NOT EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=r.user_id AND st.verse_type=r.verse_type AND st.settings#>>'{privacy,accountPrivate}'='true')) OR
    -- 4 (D9): the members grant is a self-Verse tier; predefined non-public posts stay with their author.
    (r.visibility IN ('verse_only','followers') AND NOT r.resolved_predefined AND EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active')) OR
    (r.verse_id IS NULL AND r.visibility='followers' AND friend);
  END IF;
  -- MAIN-B5 C5-2.11.3 (D9): a post shared to this viewer in a Main DM reads as a member would read it.
  IF NOT allowed AND p_viewer IS NOT NULL AND r.verse_id IS NOT NULL AND r.verse_status='active'
     AND ((r.resolved_predefined AND r.visibility='public') OR (NOT r.resolved_predefined AND r.visibility IN ('public','verse_only','followers')))
     AND media_post_shared_with_v1(r.id, p_viewer) THEN
   allowed:=true;
  END IF;
 END LOOP;
 FOR r IN SELECT m.id,m.thread_id FROM main_messages m WHERE m.sender_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(m.meta->'attachments',o)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('main_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF (EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='main_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1('main_dm_message',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */) THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM main_message_participants WHERE thread_id=r.thread_id AND user_id=p_viewer AND closed_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status FROM dm_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(m.attachments,o) OR media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('dm_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF r.verse_status IS DISTINCT FROM 'active' OR (EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_dm_message' AND subject_id=r.id::text AND visibility_state<>'visible') AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1('verse_dm_message',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */) THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM dm_members d JOIN verse_sub_accounts a ON a.id=d.subaccount_id JOIN verse_memberships m ON m.subaccount_id=a.id AND m.verse_id=r.verse_id AND m.user_id=a.user_id AND m.status='active'
    WHERE d.thread_id=r.thread_id AND a.user_id=p_viewer AND a.deactivated_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.*,media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id) verse_id FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
  WHERE m.channel_id IS NULL AND m.room_id IS NULL AND a.user_id=o.owner_user_id
   AND (media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_chat_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF NOT media_verse_is_available_v1(r.verse_id) OR (EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=r.id::text AND visibility_state<>'visible') AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1('verse_chat_message',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */) THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM verse_chat_memberships cm JOIN verse_sub_accounts a ON a.id=cm.subaccount_id
    JOIN verse_memberships m ON m.subaccount_id=a.id AND m.user_id=a.user_id AND m.verse_id=r.verse_id /* PS-SWEEP 28 732 */ AND m.status='active'
   WHERE cm.verse_type=r.verse_type AND cm.channel_key=r.channel_key AND a.user_id=p_viewer AND coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id))=r.verse_id /* PS-SWEEP 28 732 */ AND a.deactivated_at IS NULL);
 END LOOP;
 FOR r IN SELECT m.id,m.channel_id msg_channel_id /* PS-SWEEP 30 732 */,c.id channel_id,room.id room_id,c.read_policy,c.status channel_status,room.status room_status,room.is_private,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.owner_user_id
  FROM verse_chat_messages m JOIN verse_sub_accounts a ON a.id=m.sender_subaccount_id
  LEFT JOIN verse_chat_channels c ON c.id=m.channel_id AND c.room_id=m.room_id AND c.verse_id=coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id)) /* PS-SWEEP 28 732 */
  LEFT JOIN verse_chat_rooms room ON room.id=coalesce(c.room_id,m.room_id) AND room.verse_id=coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id)) /* PS-SWEEP 30 732 */ LEFT JOIN verses v ON v.verse_id=room.verse_id
  WHERE (m.channel_id IS NOT NULL OR m.room_id IS NOT NULL) AND a.user_id=o.owner_user_id AND (media_value_references_v1(to_jsonb(m.media_url),o) OR (m.media_storage_bucket=o.bucket AND m.media_storage_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_chat_messages',r.id::text,o.id) THEN CONTINUE; END IF;
  IF r.verse_status IS DISTINCT FROM 'active' OR (r.msg_channel_id IS NOT NULL AND (r.channel_id IS NULL OR r.channel_status IS DISTINCT FROM 'active')) /* PS-SWEEP 30 732 */ OR r.room_status IS DISTINCT FROM 'active'
   OR (EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='verse_chat_message' AND subject_id=r.id::text AND visibility_state<>'visible') AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1('verse_chat_message',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */) THEN RETURN; END IF;
  allowed:=allowed OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active'
   AND (p_viewer=r.owner_user_id OR m.role IN ('member','mod','moderator'))
   AND (NOT r.is_private OR p_viewer=r.owner_user_id OR EXISTS(SELECT 1 FROM verse_chat_room_members rm WHERE rm.room_id=r.room_id AND rm.user_id=p_viewer AND rm.status='active'))
   AND (r.msg_channel_id IS NULL /* PS-SWEEP 30 732 */ OR p_viewer=r.owner_user_id OR r.read_policy='members' OR (r.read_policy='mod' AND m.role IN ('mod','moderator')) OR EXISTS(SELECT 1 FROM verse_chat_channel_grants g WHERE g.channel_id=r.channel_id AND g.user_id=p_viewer AND g.status='active') /* VERSE-B6 C6-CH-GRANT */));
 END LOOP;
 FOR r IN SELECT b.*,v.verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_boards b JOIN verse_sub_accounts a ON a.id=b.subaccount_id LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(to_jsonb(b.cover_image_url),o) OR media_value_references_v1(to_jsonb(b.cover_media_url),o) OR (o.bucket='rora-media' AND b.cover_image_object_key=o.object_key)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_boards',r.id::text,o.id) THEN CONTINUE; END IF;
  IF r.verse_status IS DISTINCT FROM 'active' THEN RETURN; END IF;
  allowed:=allowed OR ((NOT r.is_private OR p_viewer=o.owner_user_id) AND (r.verse_visibility='public' OR EXISTS(SELECT 1 FROM public.verses fg JOIN public.verse_sub_accounts seat
    ON seat.user_id=p_viewer AND (seat.verse_id IS NULL OR seat.verse_id=fg.verse_id)
    AND media_canonical_verse_type_v1(seat.versetype)=media_canonical_verse_type_v1(fg.template_key)
    WHERE fg.verse_id=r.verse_id AND fg.verse_id IN (1,2,3,4) AND fg.is_predefined
      AND fg.status='active' AND seat.deactivated_at IS NULL AND seat.purged_at IS NULL) OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active')));
 END LOOP;
 FOR r IN SELECT v.* FROM verses v WHERE v.owner_user_id=o.owner_user_id AND (media_value_references_v1(v.builder_config,o) OR media_value_references_v1(v.compiled_payload,o)) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verses',r.verse_id::text,o.id) THEN CONTINUE; END IF;IF NOT media_verse_is_available_v1(r.verse_id) THEN RETURN; END IF;
  allowed:=allowed OR r.visibility='public' OR EXISTS(SELECT 1 FROM public.verses fg JOIN public.verse_sub_accounts seat
    ON seat.user_id=p_viewer AND (seat.verse_id IS NULL OR seat.verse_id=fg.verse_id)
    AND media_canonical_verse_type_v1(seat.versetype)=media_canonical_verse_type_v1(fg.template_key)
    WHERE fg.verse_id=r.verse_id AND fg.verse_id IN (1,2,3,4) AND fg.is_predefined
      AND fg.status='active' AND seat.deactivated_at IS NULL AND seat.purged_at IS NULL) OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.verse_id AND m.user_id=p_viewer AND m.status='active');
 END LOOP;
 -- Verse identity references stay within the current Verse and persona scope.
 FOR r IN SELECT a.*,v.verse_id resolved_verse_id,CASE WHEN media_verse_is_available_v1(v.verse_id) THEN 'active' ELSE 'unavailable' END verse_status,v.visibility verse_visibility FROM verse_sub_accounts a LEFT JOIN verses v ON v.verse_id=media_resolve_verse_v1(coalesce(a.verse_id::text,a.versetype),a.id,a.user_id)
  WHERE a.user_id=o.owner_user_id AND (media_value_references_v1(a.profiledata,o) OR media_value_references_v1(a.acc_settings,o)) LOOP
  IF r.deactivated_at IS NOT NULL OR r.verse_status IS DISTINCT FROM 'active' THEN CONTINUE; END IF;
  bound:=true;
  IF copyright_use_restricted_v1('verse_sub_accounts',r.id::text,o.id) THEN CONTINUE; END IF; -- This relationship grants nothing; other real parents are assessed independently.
  allowed:=allowed OR p_viewer=o.owner_user_id OR ((r.verse_visibility='public' OR EXISTS(SELECT 1 FROM public.verses fg JOIN public.verse_sub_accounts seat
    ON seat.user_id=p_viewer AND (seat.verse_id IS NULL OR seat.verse_id=fg.verse_id)
    AND media_canonical_verse_type_v1(seat.versetype)=media_canonical_verse_type_v1(fg.template_key)
    WHERE fg.verse_id=r.resolved_verse_id AND fg.verse_id IN (1,2,3,4) AND fg.is_predefined
      AND fg.status='active' AND seat.deactivated_at IS NULL AND seat.purged_at IS NULL) OR EXISTS(SELECT 1 FROM verse_memberships m WHERE m.verse_id=r.resolved_verse_id AND m.user_id=p_viewer AND m.status='active'))
    AND coalesce(r.acc_settings#>>'{verse_settings,privacy,accountPrivate}',r.acc_settings#>>'{privacy,accountPrivate}','false')='false');
 END LOOP;
 -- MAIN-B5 C5-2.09.3 (D10): an anonymous Verse author's picture, set by the Verse's owner, is shown to anyone who can see the Verse.
 FOR r IN SELECT s.verse_id FROM verse_engagement_settings s JOIN verses x ON x.verse_id=s.verse_id
   WHERE x.owner_user_id=o.owner_user_id AND s.anonymous_picture IS NOT NULL AND media_value_references_v1(to_jsonb(s.anonymous_picture),o) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('verse_engagement_settings',r.verse_id::text,o.id) THEN CONTINUE; END IF;
  IF NOT media_verse_is_available_v1(r.verse_id) THEN CONTINUE; END IF;
  allowed:=true;
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;
 RETURN;
END;
$function$

