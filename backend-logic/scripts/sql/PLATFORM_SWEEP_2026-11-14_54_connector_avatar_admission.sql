-- Migration 54 (release 2.2.18a, owner 14 Nov 2026: "could you do the import if I approved it"; the Discord picture
-- shown on the connector card). Applied only with the owner's approval in the 2.2.18a grant, BEFORE the API.
--
-- A new media-admission subject, connector_avatar: a copy of the person's Discord picture, fetched by the API from
-- Discord's CDN, staged like any upload (layer 1: known-content and child-safety matching, before it is stored), admitted
-- exactly like Main's profile picture (layer 2: SafeSearch under the 8 Nov rule) and released by the database into the
-- person's own Discord connector row at metadata.identity.avatarMedia. Until it is released the card shows the Discord
-- mark. Never a person's review queue, as Main's.
--
-- Changes, each from the LIVE definition (read 14 Nov; the forward step refuses to run if any live definition changed):
--   media_admissions_subject_type_check     + 'connector_avatar'
--   media_safety_admission_write_guard_v1   connector_avatar is a slot subject (a pending target is required)
--   media_safety_slot_target_check_v1       ('connector_avatar','user_connectors'): the owner's own social/discord
--                                           row, path exactly identity.avatarMedia, an object value with a url
--   media_safety_install_slot_v1            installs it under user_connectors.metadata
--   authorize_owned_media_v4                serves it to whoever the owner's Linked accounts setting allows (within
--                                           the profile's visibility; blocks and account state as for every object)
-- Nothing else: the hold (slot subjects have no state row), the release, the decision writer and the worker are
-- unchanged. Verify: ..._54_connector_avatar_admission.verify.sql. Rollback: ..._54_connector_avatar_admission.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF md5(pg_get_functiondef('public.media_safety_slot_target_check_v1'::regproc)) IS DISTINCT FROM 'bcc3b53275dd4b2348bbb5e4c7f4836c' THEN RAISE EXCEPTION 'migration_54_live_definition_changed: media_safety_slot_target_check_v1'; END IF;
  IF md5(pg_get_functiondef('public.media_safety_install_slot_v1'::regproc)) IS DISTINCT FROM '1c3accc8f0f3e7e1c887bf2ad38d676b' THEN RAISE EXCEPTION 'migration_54_live_definition_changed: media_safety_install_slot_v1'; END IF;
  IF md5(pg_get_functiondef('public.media_safety_admission_write_guard_v1'::regproc)) IS DISTINCT FROM '48e02fa463eacf1b54258b3112ddc2e7' THEN RAISE EXCEPTION 'migration_54_live_definition_changed: media_safety_admission_write_guard_v1'; END IF;
  IF md5(pg_get_functiondef('public.authorize_owned_media_v4'::regproc)) IS DISTINCT FROM '0f1a1d8cc0bf1190472b7b4988d2e0ab' THEN RAISE EXCEPTION 'migration_54_live_definition_changed: authorize_owned_media_v4'; END IF;
  -- The live list, or the same list NOT VALID (as this migration's rollback leaves it).
  IF (SELECT md5(pg_get_constraintdef(oid)) FROM pg_constraint WHERE conname = 'media_admissions_subject_type_check' AND conrelid = 'public.media_admissions'::regclass)
     NOT IN ('228e434ff94a9609f48c54636e75efbe', '4f811911f59edcc0f5cd479cb3fe923a') THEN RAISE EXCEPTION 'migration_54_live_constraint_changed'; END IF;
END $$;
ALTER TABLE public.media_admissions DROP CONSTRAINT media_admissions_subject_type_check;
ALTER TABLE public.media_admissions ADD CONSTRAINT media_admissions_subject_type_check CHECK ((subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text, 'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text, 'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text, 'connector_avatar'::text])));
CREATE OR REPLACE FUNCTION public.media_safety_slot_target_check_v1(p_subject_type text, p_subject_id text, p_target jsonb, p_owner bigint)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE tbl text := p_target ->> 'table'; col text := p_target ->> 'column'; v jsonb := p_target -> 'value';
  k jsonb := p_target -> 'key'; path text[]; key_text text; slot text; ok boolean := false;
BEGIN
  IF jsonb_typeof(p_target) IS DISTINCT FROM 'object' OR v IS NULL OR jsonb_typeof(k) IS DISTINCT FROM 'object' OR p_owner IS NULL
     OR p_subject_type IS NULL OR p_subject_id IS NULL THEN
    RETURN 'slot_target_invalid';
  END IF;
  IF tbl IS NULL THEN RETURN 'slot_target_unsupported'; END IF;
  IF jsonb_typeof(p_target -> 'path') = 'array' THEN
    SELECT array_agg(x ORDER BY o) INTO path FROM jsonb_array_elements_text(p_target -> 'path') WITH ORDINALITY y(x, o);
    IF cardinality(path) NOT BETWEEN 1 AND 6 OR EXISTS (SELECT 1 FROM unnest(path) x WHERE x !~ '^[A-Za-z0-9_]{1,64}$') THEN
      RETURN 'slot_target_invalid';
    END IF;
  END IF;
  IF (p_subject_type, tbl) NOT IN (('user_profile','user_profiles'), ('verse_profile','verse_sub_accounts'), ('board_cover','verse_boards'),
       ('verse_visual','verses'), ('verse_visual','verse_engagement_settings'), ('verse_resource','verse_resources'), ('main_group_avatar','main_message_threads'),
       ('connector_avatar','user_connectors')) THEN
    RETURN CASE WHEN tbl IN ('user_profiles','verse_sub_accounts','verse_boards','verses','verse_resources','main_message_threads','verse_engagement_settings','user_connectors')
                THEN 'slot_target_invalid' ELSE 'slot_target_unsupported' END;
  END IF;
  key_text := k ->> CASE tbl WHEN 'user_profiles' THEN 'user_id' WHEN 'verses' THEN 'verse_id' WHEN 'verse_engagement_settings' THEN 'verse_id' ELSE 'id' END;
  slot := coalesce(col, path[cardinality(path)]);
  IF key_text IS NULL OR NOT (p_subject_id = key_text OR (slot IS NOT NULL AND p_subject_id = key_text || ':' || slot)) THEN
    RETURN 'slot_target_invalid';
  END IF;
  BEGIN
    CASE tbl
    WHEN 'user_profiles' THEN
      ok := col IN ('profile_picture','banner_picture','background_image') AND jsonb_typeof(v) IN ('string','null')
            AND key_text::bigint = p_owner;
    WHEN 'verse_sub_accounts' THEN
      ok := path IS NOT NULL AND EXISTS (SELECT 1 FROM public.verse_sub_accounts a WHERE a.id = key_text::bigint AND a.user_id = p_owner);
    WHEN 'verse_boards' THEN
      ok := col IN ('cover_image_url','cover_media_url') AND jsonb_typeof(v) IN ('string','null')
            AND EXISTS (SELECT 1 FROM public.verse_boards b JOIN public.verse_sub_accounts a ON a.id = b.subaccount_id
                         WHERE b.id = key_text::uuid AND a.user_id = p_owner);
    WHEN 'verses' THEN
      ok := path IS NOT NULL AND EXISTS (SELECT 1 FROM public.verses x WHERE x.verse_id = key_text::integer AND x.owner_user_id = p_owner);
    WHEN 'verse_resources' THEN
      ok := ((col = 'moderation_status' AND v = '"clean"'::jsonb) OR (col = 'status' AND v = '"active"'::jsonb))
            AND EXISTS (SELECT 1 FROM public.verse_resources r WHERE r.id = key_text::uuid AND r.created_by_user_id = p_owner);
    WHEN 'main_message_threads' THEN
      ok := path IS NOT NULL AND EXISTS (SELECT 1 FROM public.main_message_threads t JOIN public.main_message_participants p ON p.thread_id = t.id
              WHERE t.id = key_text::bigint AND t.kind = 'group' AND p.user_id = p_owner AND p.closed_at IS NULL AND p.role IN ('owner','admin'));
    WHEN 'verse_engagement_settings' THEN
      -- MAIN-B5 C5-2.09.3 (D10): the anonymous author's picture, for the Verse's owner.
      ok := col = 'anonymous_picture' AND jsonb_typeof(v) IN ('string','null')
            AND EXISTS (SELECT 1 FROM public.verses x WHERE x.verse_id = key_text::integer AND x.owner_user_id = p_owner);
    WHEN 'user_connectors' THEN
      -- Release 2.2.18a (migration 54): the Discord picture, imported through admission, installed on the owner's own
      -- Discord connector row at metadata.identity.avatarMedia ({ url, avatarHash, ... }).
      ok := path = ARRAY['identity','avatarMedia'] AND jsonb_typeof(v) = 'object' AND (v ->> 'url') IS NOT NULL
            AND EXISTS (SELECT 1 FROM public.user_connectors c WHERE c.id = key_text::bigint AND c.user_id = p_owner
                         AND c.connector_type = 'social' AND c.connector_key = 'discord');
    ELSE
      ok := false;
    END CASE;
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RETURN 'slot_target_invalid';
  END;
  RETURN CASE WHEN ok THEN NULL ELSE 'slot_target_invalid' END;
END $function$;

CREATE OR REPLACE FUNCTION public.media_safety_install_slot_v1(p_admission media_admissions)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE t jsonb := p_admission.pending_target; tbl text := t ->> 'table'; col text := t ->> 'column';
  path text[]; v jsonb := t -> 'value'; n integer := 0; owner bigint := p_admission.owner_user_id; reason text; published integer := 0;
  -- The row comes from the target's key; subject_id may carry a ':<slot>' suffix.
  key_text text := t -> 'key' ->> CASE t ->> 'table' WHEN 'user_profiles' THEN 'user_id' WHEN 'verses' THEN 'verse_id' WHEN 'verse_engagement_settings' THEN 'verse_id' ELSE 'id' END;
  canonical boolean := false;
BEGIN
  reason := public.media_safety_slot_target_check_v1(p_admission.subject_type, p_admission.subject_id, t, owner);
  IF reason IS NOT NULL THEN RAISE EXCEPTION '%', reason; END IF;
  IF jsonb_typeof(t -> 'path') = 'array' THEN
    SELECT array_agg(x ORDER BY o) INTO path FROM jsonb_array_elements_text(t -> 'path') WITH ORDINALITY y(x, o);
  END IF;
  -- Publish first: a stage that waited longer than its 24 h reservation for a
  -- person is still `stored`, and media_upload_finalize (the trigger on the
  -- live tables) refuses an expired stored stage but passes a published one.
  UPDATE public.media_upload_stages st SET status = 'published', published_at = clock_timestamp()
   WHERE st.status = 'stored' AND st.owner_user_id = owner
     AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_admission.objects) o
                  WHERE (o ->> 'objectId' IS NOT NULL AND o ->> 'objectId' = st.object_id::text)
                     OR (o ->> 'objectKey' IS NOT NULL AND o ->> 'objectKey' = st.object_key AND coalesce(o ->> 'bucket', st.bucket) = st.bucket));
  GET DIAGNOSTICS published = ROW_COUNT;
  CASE tbl
  WHEN 'user_profiles' THEN
    EXECUTE format('UPDATE public.user_profiles SET %I = $1 WHERE user_id = $2', col) USING v #>> '{}', owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_sub_accounts' THEN
    UPDATE public.verse_sub_accounts SET profiledata = public.media_safety_jsonb_set_path_v1(profiledata, path, v)
     WHERE id = key_text::bigint AND user_id = owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_boards' THEN
    EXECUTE format('UPDATE public.verse_boards b SET %I = $1, cover_image_object_key = CASE WHEN $3 IS NOT NULL THEN $3 ELSE b.cover_image_object_key END
      WHERE b.id = $2', col)
      USING v #>> '{}', key_text::uuid, t ->> 'objectKey';
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verses' THEN
    -- A canonical Verse's builder_config is frozen (variant_config_guard_builder_config,
    -- VL018): its configuration is written by the canonical configuration writer, which
    -- the API's release effect runs from the outbox. Install directly only otherwise.
    SELECT EXISTS (SELECT 1 FROM public.verse_configs vc WHERE vc.verse_id = key_text::bigint AND vc.config_authority = 'canonical') INTO canonical;
    IF canonical THEN
      n := 1;
    ELSE
      UPDATE public.verses SET builder_config = public.media_safety_jsonb_set_path_v1(builder_config, path, v)
       WHERE verse_id = key_text::integer AND owner_user_id = owner;
      GET DIAGNOSTICS n = ROW_COUNT;
    END IF;
  WHEN 'verse_engagement_settings' THEN
    -- MAIN-B5 C5-2.09.3 (D10): install the anonymous author's picture (the Verse's owner only).
    INSERT INTO public.verse_engagement_settings AS s (verse_id, anonymous_picture, updated_by, updated_at)
    SELECT x.verse_id, v #>> '{}', owner, now() FROM public.verses x WHERE x.verse_id = key_text::integer AND x.owner_user_id = owner
    ON CONFLICT (verse_id) DO UPDATE SET anonymous_picture = EXCLUDED.anonymous_picture, updated_by = EXCLUDED.updated_by, updated_at = EXCLUDED.updated_at;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'main_message_threads' THEN
    UPDATE public.main_message_threads SET meta = public.media_safety_jsonb_set_path_v1(meta, path, v), updated_at = now()
     WHERE id = key_text::bigint AND kind = 'group';
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_resources' THEN
    EXECUTE format('UPDATE public.verse_resources SET %I = $1 WHERE id = $2 AND created_by_user_id = $3', col)
      USING v #>> '{}', key_text::uuid, owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'user_connectors' THEN
    -- Release 2.2.18a (migration 54): the owner's own Discord connector row, under metadata.
    UPDATE public.user_connectors SET metadata = public.media_safety_jsonb_set_path_v1(coalesce(metadata, '{}'::jsonb), path, v), updated_at = now()
     WHERE id = key_text::bigint AND user_id = owner AND connector_type = 'social' AND connector_key = 'discord';
    GET DIAGNOSTICS n = ROW_COUNT;
  END CASE;
  IF n <> 1 THEN RAISE EXCEPTION 'slot_target_missing'; END IF;
  RETURN jsonb_build_object('table', tbl, 'column', col, 'path', to_jsonb(path), 'installed', NOT canonical,
    'canonicalWriter', canonical, 'stagesPublished', published);
END $function$;

CREATE OR REPLACE FUNCTION public.media_safety_admission_write_guard_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  IF writer IN ('release','hold','decision') THEN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.state NOT IN ('checking','awaiting_review') OR NEW.human_decision IS NOT NULL OR NEW.assessment IS NOT NULL
       OR NEW.released_at IS NOT NULL OR NEW.decided_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
        DETAIL = 'A new admission starts checking or awaiting_review; decisions and release belong to the database functions.';
    END IF;
    -- Message admissions come only from the insert-hold trigger.
    IF NEW.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
        DETAIL = 'message admissions are created by the database when the message is inserted';
    END IF;
    -- Slot admissions name an allowlisted live field the owner owns; other subjects carry none.
    IF NEW.subject_type IN ('user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar','connector_avatar') THEN
      IF NEW.pending_target IS NULL OR public.media_safety_slot_target_check_v1(NEW.subject_type, NEW.subject_id, NEW.pending_target, NEW.owner_user_id) IS NOT NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
          DETAIL = coalesce(public.media_safety_slot_target_check_v1(NEW.subject_type, NEW.subject_id, NEW.pending_target, NEW.owner_user_id), 'slot_target_required');
      END IF;
    ELSIF NEW.pending_target IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden', DETAIL = 'pending_target is for slot subjects only';
    END IF;
    NEW.origin := 'api';
    NEW.admitted_at := clock_timestamp();
    NEW.updated_at := NEW.admitted_at;
    RETURN NEW;
  END IF;
  IF NEW.state IS DISTINCT FROM OLD.state OR NEW.revision IS DISTINCT FROM OLD.revision OR NEW.objects IS DISTINCT FROM OLD.objects
     OR NEW.subject_type IS DISTINCT FROM OLD.subject_type OR NEW.subject_id IS DISTINCT FROM OLD.subject_id
     OR NEW.human_decision IS DISTINCT FROM OLD.human_decision OR NEW.assessment IS DISTINCT FROM OLD.assessment
     OR NEW.released_at IS DISTINCT FROM OLD.released_at OR NEW.decided_at IS DISTINCT FROM OLD.decided_at
     OR NEW.required_capabilities IS DISTINCT FROM OLD.required_capabilities OR NEW.pending_target IS DISTINCT FROM OLD.pending_target THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden';
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public.authorize_owned_media_v4(p_id uuid, p_viewer bigint DEFAULT NULL::bigint)
 RETURNS SETOF owned_media_objects
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE o owned_media_objects; r record; bound boolean:=false; allowed boolean:=false;
 main_privacy jsonb; profile_privacy jsonb; profile_scope text; friend boolean; scope text; author_private boolean; linked_scope text;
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
 -- Release 2.2.18a (migration 54): the Discord picture on the owner's own linked Discord connector card, to whoever the
 -- owner's Linked accounts setting lets see linked accounts (within the profile's own visibility); the owner always.
 FOR r IN SELECT c.id FROM user_connectors c WHERE c.user_id=o.owner_user_id AND c.connector_type='social' AND c.connector_key='discord'
   AND c.status='linked' AND media_value_references_v1(c.metadata #> '{identity,avatarMedia}',o) LOOP
  bound:=true;
  IF copyright_use_restricted_v1('user_connectors',r.id::text,o.id) THEN CONTINUE; END IF;
  linked_scope:=coalesce(main_privacy->>'linkedAccountsVisibility',profile_privacy->>'linked_accounts_visibility','self');
  allowed:=allowed OR p_viewer=o.owner_user_id OR ((profile_scope IN ('public','everyone') OR (profile_scope IN ('friends','followers') AND friend))
    AND (linked_scope='public' OR (linked_scope='friends' AND friend)));
 END LOOP;
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;
 RETURN;
END;
$function$;
COMMIT;
