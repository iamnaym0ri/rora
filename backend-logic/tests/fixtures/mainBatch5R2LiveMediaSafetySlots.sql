-- MAIN-B5 round 2, D10 proof fixture: the LIVE media-safety slot functions,
-- captured read-only on 2026-10-19 from production (pg_get_functiondef, and the
-- catalog's column types for the tables they use). Load AFTER
-- mainBatch5R2LiveMediaAuthority.sql. Used only by
-- tests/mainBatch5R2AnonymousPicture.pgproof.mjs on disposable PostgreSQL.
CREATE TABLE public.media_admissions (id uuid, subject_type text, subject_id text, revision text, owner_user_id bigint, state text, origin text, required_capabilities text[], objects jsonb, policy_version_id uuid, mapping_version text, assessment jsonb, hold_reason text, human_decision jsonb, pending_target jsonb, admitted_at timestamp with time zone, decided_at timestamp with time zone, released_at timestamp with time zone, updated_at timestamp with time zone);
CREATE TABLE public.media_upload_stages (id uuid, request_key text, object_id uuid, bucket text, object_key text, owner_user_id bigint, authority text, intended_use text, intended_audience text, rights_status text, sha256 text, size_bytes bigint, mime_type text, status text, created_at timestamp with time zone, expires_at timestamp with time zone, published_at timestamp with time zone);
CREATE TABLE public.verse_configs (verse_id bigint, schema_version integer, config jsonb, config_revision bigint, config_hash text, effective_hash text, config_authority text, updated_by bigint, updated_at timestamp with time zone, compiled_config_revision bigint, compiled_payload_version integer);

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
       ('verse_visual','verses'), ('verse_resource','verse_resources'), ('main_group_avatar','main_message_threads')) THEN
    RETURN CASE WHEN tbl IN ('user_profiles','verse_sub_accounts','verse_boards','verses','verse_resources','main_message_threads')
                THEN 'slot_target_invalid' ELSE 'slot_target_unsupported' END;
  END IF;
  key_text := k ->> CASE tbl WHEN 'user_profiles' THEN 'user_id' WHEN 'verses' THEN 'verse_id' ELSE 'id' END;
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
  key_text text := t -> 'key' ->> CASE t ->> 'table' WHEN 'user_profiles' THEN 'user_id' WHEN 'verses' THEN 'verse_id' ELSE 'id' END;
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
  WHEN 'main_message_threads' THEN
    UPDATE public.main_message_threads SET meta = public.media_safety_jsonb_set_path_v1(meta, path, v), updated_at = now()
     WHERE id = key_text::bigint AND kind = 'group';
    GET DIAGNOSTICS n = ROW_COUNT;
  WHEN 'verse_resources' THEN
    EXECUTE format('UPDATE public.verse_resources SET %I = $1 WHERE id = $2 AND created_by_user_id = $3', col)
      USING v #>> '{}', key_text::uuid, owner;
    GET DIAGNOSTICS n = ROW_COUNT;
  END CASE;
  IF n <> 1 THEN RAISE EXCEPTION 'slot_target_missing'; END IF;
  RETURN jsonb_build_object('table', tbl, 'column', col, 'path', to_jsonb(path), 'installed', NOT canonical,
    'canonicalWriter', canonical, 'stagesPublished', published);
END $function$;
