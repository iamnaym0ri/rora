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
       ('verse_visual','verses'), ('verse_visual','verse_engagement_settings'), ('verse_resource','verse_resources'), ('main_group_avatar','main_message_threads')) THEN
    RETURN CASE WHEN tbl IN ('user_profiles','verse_sub_accounts','verse_boards','verses','verse_resources','main_message_threads','verse_engagement_settings')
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
    ELSE
      ok := false;
    END CASE;
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RETURN 'slot_target_invalid';
  END;
  RETURN CASE WHEN ok THEN NULL ELSE 'slot_target_invalid' END;
END $function$

