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
  END CASE;
  IF n <> 1 THEN RAISE EXCEPTION 'slot_target_missing'; END IF;
  RETURN jsonb_build_object('table', tbl, 'column', col, 'path', to_jsonb(path), 'installed', NOT canonical,
    'canonicalWriter', canonical, 'stagesPublished', published);
END $function$
