-- MAIN-B5 round 2, D9 proof fixture: the LIVE media authority, captured read-only
-- on 2026-10-19 from production (pg_get_functiondef and the catalog's column
-- types, inside READ ONLY transactions). Used only by
-- tests/mainBatch5R2SharedPostMedia.pgproof.mjs on disposable PostgreSQL.
--
-- Live: every table shape below (columns and types only, no constraints), the
-- helpers copyright_use_restricted_v1, media_account_unavailable_v1,
-- media_canonical_verse_type_v1, media_jsonb_truthy_v1, media_resolve_verse_v1,
-- media_verse_is_available_v1, and authorize_owned_media_v4 itself.
-- Stubbed (orthogonal leaves, documented): account_content_hidden_v1 (no hidden
-- accounts in the scenarios) and media_value_references_v1 (an object is
-- referenced when its id appears in the value; the live matcher reads upload
-- stages and trusted origins, which this proof does not exercise).
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;

CREATE TABLE public.account_deactivation_requests (id bigint, user_id bigint, status text, deactivated_at timestamp with time zone, reactivate_after timestamp with time zone, reactivated_at timestamp with time zone, reason_code text, additional_info text, forced boolean, plan_snapshot jsonb, requested_from text);
CREATE TABLE public.copyright_use_restrictions (case_reference text, source_table text, source_id text, object_scope uuid, active boolean, actor_id uuid, assessment_ref text, review_at timestamp with time zone, created_at timestamp with time zone, updated_at timestamp with time zone, purge_generation bigint);
CREATE TABLE public.dm_members (thread_id uuid, subaccount_id bigint, joined_at timestamp with time zone, last_read_at timestamp with time zone);
CREATE TABLE public.dm_messages (id uuid, thread_id uuid, sender_subaccount_id bigint, content text, media_url text, media_type text, reply_to_message_id uuid, created_at timestamp with time zone, attachments jsonb, edited_at timestamp with time zone, media_storage_provider text, media_storage_bucket text, media_storage_object_key text, content_enc text, visible_at timestamp with time zone, media_admission jsonb);
CREATE TABLE public.friends (id integer, user_id integer, friend_id integer, created_at timestamp without time zone);
CREATE TABLE public.main_message_participants (thread_id bigint, user_id bigint, joined_at timestamp with time zone, last_read_at timestamp with time zone, closed_at timestamp with time zone, role text);
CREATE TABLE public.main_messages (id bigint, thread_id bigint, sender_id bigint, body text, meta jsonb, created_at timestamp with time zone, attachments jsonb, edited_at timestamp with time zone, body_enc text, client_operation_id uuid, client_request_hash text, visible_at timestamp with time zone);
CREATE TABLE public.media_delivery_reviews (object_id uuid, public_delivery boolean, shared_cache boolean, rights_basis text, evidence_reference text, reviewed_by text, reviewed_at timestamp with time zone, review_until timestamp with time zone, nonpersonal_stable_asset boolean);
CREATE TABLE public.media_erasure_ledger (bucket text, object_key text, request_id bigint, removed_at timestamp with time zone, review_after timestamp with time zone);
CREATE TABLE public.media_legacy_context_aliases (context_label text, verse_type text, evidence_reference text);
CREATE TABLE public.media_storage_fences (bucket text, object_key text, epoch bigint, state text, started_at timestamp with time zone, updated_at timestamp with time zone);
CREATE TABLE public.moderation_subject_state (id uuid, subject_type text, subject_id text, origin_architecture text, verse_type text, owner_user_id bigint, owner_subaccount_id bigint, visibility_state text, decision_state text, reason_codes jsonb, confidence_scores jsonb, policy_version uuid, actioned_by uuid, created_at timestamp with time zone, updated_at timestamp with time zone, assigned_to uuid, owner_notified_at timestamp with time zone, notification_type text, metadata jsonb);
CREATE TABLE public.owned_media_objects (id uuid, bucket text, object_key text, owner_user_id bigint, audience text, created_at timestamp with time zone, deleted_at timestamp with time zone, provenance text, legacy_urls text[]);
CREATE TABLE public.rora (id integer, username character varying(50), name character varying(100), email character varying(100), password text, role character varying(20), email_verified boolean, created_via text, last_login_at timestamp with time zone, username_changed_at timestamp with time zone, created_at timestamp with time zone, is_backer boolean, backer_badge_tier text, backer_badge_granted_at timestamp with time zone, backer_badge_source text, backer_ads_disabled boolean, birth_date date, eligibility_review_required boolean, eligibility_review_reason text, eligibility_review_started_at timestamp with time zone, eligibility_review_reference uuid, email_enc text, email_bidx text, birth_date_enc text, age_band text, is_minor boolean);
CREATE TABLE public.rora_main_settings (user_id bigint, settings jsonb, updated_at timestamp with time zone);
CREATE TABLE public.rora_posts (id bigint, user_id integer, verse_subaccount_id integer, post_type text, text_content text, media jsonb, hashtags text[], mentions integer[], post_location jsonb, visibility text, metadata jsonb, created_at timestamp without time zone, updated_at timestamp without time zone, like_count bigint, comment_count bigint, share_count bigint, scope text, verse_type text, verse_id text, view_count integer, save_count integer, content_family text, layout_family text, focus_mode text, composition_mode text, video_duration_class text, recipe_instance_id uuid, client_operation_id uuid, client_request_hash text);
CREATE TABLE public.user_blocks (id bigint, user_id bigint, blocked_user_id bigint, created_at timestamp with time zone, kind text);
CREATE TABLE public.user_profiles (id integer, user_id integer, profile_picture character varying(255), banner_picture character varying(255), bio text, background_image text, privacy_settings jsonb);
CREATE TABLE public.verse_boards (id uuid, subaccount_id bigint, verse_type text, name text, description text, cover_media_url text, is_private boolean, sort_index integer, item_count integer, created_at timestamp with time zone, updated_at timestamp with time zone, cover_image_url text, cover_image_object_key text, recipe_instance_id uuid);
CREATE TABLE public.verse_chat_channels (id bigint, room_id bigint, verse_id integer, slug text, name text, kind text, topic text, write_policy text, read_policy text, posting_mode text, sort_index integer, status text, created_by bigint, created_at timestamp with time zone, updated_at timestamp with time zone, slow_mode_seconds integer, pinned_message_ids jsonb, recipe_instance_id uuid, recipe_origin_key text, recipe_origin_kind text);
CREATE TABLE public.verse_chat_memberships (verse_type text, channel_key text, subaccount_id bigint, joined_at timestamp with time zone, role text);
CREATE TABLE public.verse_chat_messages (id uuid, verse_type text, channel_key text, sender_subaccount_id bigint, content text, reply_to_message_id uuid, media_url text, media_type text, created_at timestamp with time zone, room_id bigint, channel_id bigint, recipe_instance_id uuid, edited_at timestamp with time zone, media_storage_provider text, media_storage_bucket text, media_storage_object_key text, content_enc text, visible_at timestamp with time zone, media_admission jsonb);
CREATE TABLE public.verse_chat_room_members (id bigint, room_id bigint, user_id bigint, invited_by bigint, joined_at timestamp with time zone, status text);
CREATE TABLE public.verse_chat_rooms (id bigint, verse_id integer, name text, topic text, is_private boolean, created_by bigint, created_at timestamp with time zone, status text, sort_index integer, recipe_instance_id uuid, recipe_origin_key text, recipe_origin_kind text);
CREATE TABLE public.verse_memberships (id bigint, verse_id bigint, user_id bigint, role text, subaccount_id bigint, status text, joined_at timestamp with time zone, created_at timestamp with time zone, metadata jsonb);
CREATE TABLE public.verse_platform_containment (verse_id bigint, state text, reason text, incident_id uuid, applied_at timestamp with time zone, applied_by_account_id uuid, applied_by_tier text, correlation_id text, updated_at timestamp with time zone);
CREATE TABLE public.verse_sub_accounts (id bigint, user_id bigint, versetype text, profiledata jsonb, acc_settings jsonb, is_default boolean, is_pinned boolean, display_slot integer, deactivated_at timestamp with time zone, last_active_at timestamp with time zone, created_at timestamp with time zone, purge_after timestamp with time zone, purged_at timestamp with time zone, leave_reason text, show_backer_badge boolean, verse_id bigint);
CREATE TABLE public.verse_user_settings (id bigint, user_id bigint, verse_type text, settings jsonb, created_at timestamp with time zone, updated_at timestamp with time zone);
CREATE TABLE public.verses (id integer, verse_id integer, compiled_payload jsonb, owner_user_id bigint, slug text, template_key text, visibility text, status text, builder_config jsonb, payload_version integer, governance jsonb, is_predefined boolean, created_at timestamp with time zone, founding_at timestamp with time zone);

CREATE FUNCTION public.account_content_hidden_v1(p_user bigint) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT false $$;
CREATE FUNCTION public.media_value_references_v1(p_value jsonb, p_object owned_media_objects) RETURNS boolean LANGUAGE sql STABLE
  AS $$ SELECT p_value IS NOT NULL AND position(p_object.id::text in p_value::text) > 0 $$;

CREATE OR REPLACE FUNCTION public.copyright_use_restricted_v1(p_table text, p_id text, p_object uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM copyright_use_restrictions WHERE active AND source_table=p_table AND source_id=p_id
  AND (object_scope='00000000-0000-0000-0000-000000000000' OR object_scope=p_object))
$function$
;
CREATE OR REPLACE FUNCTION public.media_account_unavailable_v1(p_user bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT account_content_hidden_v1(p_user) OR EXISTS(SELECT 1 FROM account_deactivation_requests WHERE user_id=p_user AND status='active')
 OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='user' AND subject_id=p_user::text AND visibility_state<>'visible')
$function$
;
CREATE OR REPLACE FUNCTION public.media_canonical_verse_type_v1(p_value text)
 RETURNS text
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
 SELECT CASE lower(btrim(p_value)) WHEN 'aesthetic' THEN 'aesthetics' ELSE lower(btrim(p_value)) END
$function$
;
CREATE OR REPLACE FUNCTION public.media_jsonb_truthy_v1(p jsonb)
 RETURNS boolean
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
 SELECT CASE jsonb_typeof(p)
   WHEN 'boolean' THEN p = 'true'::jsonb
   WHEN 'string'  THEN (p #>> '{}') <> ''
   WHEN 'number'  THEN (p #>> '{}')::numeric <> 0
   WHEN 'object'  THEN true
   WHEN 'array'   THEN true
   ELSE false END
$function$
;
CREATE OR REPLACE FUNCTION public.media_resolve_verse_v1(p_verse text, p_subaccount bigint, p_owner bigint)
 RETURNS bigint
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE a verse_sub_accounts; candidates bigint[]; context_type text;
BEGIN
 IF p_verse IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO a FROM verse_sub_accounts WHERE id=p_subaccount AND user_id=p_owner AND deactivated_at IS NULL;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF p_verse ~ '^[0-9]+$' THEN
  SELECT array_agg(v.verse_id) INTO candidates FROM verses v WHERE v.verse_id::text=p_verse
   AND (a.verse_id=v.verse_id OR (a.verse_id IS NULL AND v.is_predefined
    AND media_canonical_verse_type_v1(v.template_key)=media_canonical_verse_type_v1(a.versetype)));
 ELSE
  context_type:=media_canonical_verse_type_v1(p_verse);
  SELECT coalesce((SELECT l.verse_type FROM media_legacy_context_aliases l
    WHERE l.context_label=p_verse AND l.verse_type=media_canonical_verse_type_v1(a.versetype)),context_type) INTO context_type;
  SELECT array_agg(v.verse_id) INTO candidates FROM verses v WHERE v.is_predefined
   AND media_canonical_verse_type_v1(v.template_key)=context_type
   AND media_canonical_verse_type_v1(a.versetype)=context_type
   AND (a.verse_id IS NULL OR a.verse_id=v.verse_id);
 END IF;
 IF cardinality(candidates)=1 THEN RETURN candidates[1]; END IF;
 RETURN NULL;
END $function$
;
CREATE OR REPLACE FUNCTION public.media_verse_is_available_v1(p_verse bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT EXISTS(SELECT 1 FROM verses v WHERE v.verse_id=p_verse AND v.status='active' AND (v.is_predefined OR NOT account_content_hidden_v1(v.owner_user_id))
  AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='verse' AND st.subject_id=v.verse_id::text AND st.visibility_state<>'visible')
  AND NOT EXISTS(SELECT 1 FROM verse_platform_containment c WHERE c.verse_id=v.verse_id AND c.state='quarantined'));
$function$
;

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
  IF (r.verse_id IS NOT NULL AND r.verse_status IS DISTINCT FROM 'active') OR EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type='post' AND subject_id=r.id::text AND (visibility_state<>'visible' OR decision_state='pending_review')) THEN RETURN; END IF;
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
 IF allowed OR (NOT bound AND p_viewer=o.owner_user_id AND o.provenance='upload' AND o.created_at>now()-interval '1 hour') THEN RETURN NEXT o; END IF;
 RETURN;
END;
$function$;
