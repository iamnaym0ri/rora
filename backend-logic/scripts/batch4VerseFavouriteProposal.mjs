// MAIN-B4 operator proposal ONLY. Applied to disposable PostgreSQL in tests.
// No CLI execution or production application; include in the combined release.
export const batch4FavouriteSql = `
CREATE OR REPLACE FUNCTION public.set_verse_favourite_v1(
  p_user_id bigint, p_verse_type text, p_verse_id bigint DEFAULT NULL,
  p_favourited boolean DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  doc jsonb; prefs jsonb; ids jsonb; keys jsonb; ordering jsonb;
  timestamps jsonb; token text; wanted boolean; existing boolean; eligible boolean;
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR coalesce(length(trim(p_verse_type)),0) = 0
     OR (p_verse_id IS NOT NULL AND p_verse_id <= 0) THEN
    RAISE EXCEPTION 'invalid_favourite' USING ERRCODE='22023';
  END IF;
  p_verse_type := lower(trim(p_verse_type));
  -- Lock preference writes for one user, across processes and browser tabs.
  INSERT INTO public.rora_main_settings(user_id,settings) VALUES(p_user_id,'{}')
    ON CONFLICT (user_id) DO NOTHING;
  SELECT settings INTO doc FROM public.rora_main_settings WHERE user_id=p_user_id FOR UPDATE;
  prefs := coalesce(doc->'verses','{}');
  ids := coalesce(prefs->'favouriteVerseIds','[]');
  keys := coalesce(prefs->'favouriteVerses','[]');
  ordering := coalesce(prefs->'favouriteVerseOrder','[]');
  timestamps := coalesce(prefs->'favouriteVerseTimestamps','{}');
  token := CASE WHEN p_verse_id IS NULL THEN p_verse_type ELSE 'verse:'||p_verse_id END;
  existing := CASE WHEN p_verse_id IS NULL THEN keys ? p_verse_type
    ELSE ids @> jsonb_build_array(p_verse_id) END;
  wanted := coalesce(p_favourited,NOT existing); -- legacy toggle remains compatible
  IF wanted THEN
    IF p_verse_id IS NOT NULL THEN
      SELECT EXISTS(SELECT 1 FROM public.verses v WHERE v.verse_id=p_verse_id AND v.status='active'
        AND (v.owner_user_id=p_user_id OR EXISTS(
          SELECT 1 FROM public.verse_memberships m JOIN public.verse_sub_accounts s ON s.id=m.subaccount_id
          WHERE m.verse_id=v.verse_id AND m.user_id=p_user_id AND m.status='active'
          AND s.user_id=p_user_id AND s.deactivated_at IS NULL AND s.purged_at IS NULL))) INTO eligible;
    ELSE
      SELECT EXISTS(SELECT 1 FROM public.verse_sub_accounts s
        JOIN public.verse_memberships m ON m.subaccount_id=s.id
        JOIN public.verses v ON v.verse_id=m.verse_id
        WHERE s.user_id=p_user_id AND m.user_id=p_user_id AND m.status='active'
        AND v.status='active' AND v.is_predefined=true AND lower(s.versetype)=p_verse_type
        AND s.deactivated_at IS NULL AND s.purged_at IS NULL) INTO eligible;
    END IF;
    IF NOT eligible THEN RAISE EXCEPTION 'favourite_not_eligible' USING ERRCODE='42501'; END IF;
  END IF;
  -- Numeric preferences never leak onto another instance of the same template.
  IF p_verse_id IS NULL THEN
    SELECT coalesce(jsonb_agg(value ORDER BY value),'[]') INTO keys FROM
      (SELECT DISTINCT value FROM jsonb_array_elements(keys || CASE WHEN wanted THEN jsonb_build_array(p_verse_type) ELSE '[]' END)
       WHERE wanted OR value <> to_jsonb(p_verse_type)) q;
  ELSE
    SELECT coalesce(jsonb_agg(value ORDER BY value),'[]') INTO ids FROM
      (SELECT DISTINCT value FROM jsonb_array_elements(ids || CASE WHEN wanted THEN jsonb_build_array(p_verse_id) ELSE '[]' END)
       WHERE wanted OR value <> to_jsonb(p_verse_id)) q;
  END IF;
  IF wanted AND NOT existing THEN
    ordering := jsonb_build_array(token) || ordering;
    timestamps := timestamps || jsonb_build_object(CASE WHEN p_verse_id IS NULL THEN 'predefined:'||p_verse_type ELSE token END, clock_timestamp());
  ELSIF NOT wanted THEN
    timestamps := timestamps - token - (CASE WHEN p_verse_id IS NULL THEN 'predefined:'||p_verse_type ELSE token END);
    SELECT coalesce(jsonb_agg(value ORDER BY n),'[]') INTO ordering
      FROM jsonb_array_elements(ordering) WITH ORDINALITY q(value,n) WHERE value<>to_jsonb(token);
  END IF;
  prefs := prefs || jsonb_build_object('favouriteVerses',keys,'favouriteVerseIds',ids,'favouriteVerseOrder',ordering,'favouriteVerseTimestamps',timestamps);
  UPDATE public.rora_main_settings SET settings=jsonb_set(coalesce(doc,'{}'),'{verses}',prefs),updated_at=clock_timestamp()
    WHERE user_id=p_user_id;
  RETURN jsonb_build_object('favourited',wanted,'favouriteVerses',keys,'favouriteVerseIds',ids,'favouriteVerseOrder',ordering,'favouriteVerseTimestamps',timestamps);
END $$;
REVOKE ALL ON FUNCTION public.set_verse_favourite_v1(bigint,text,bigint,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_verse_favourite_v1(bigint,text,bigint,boolean) TO service_role;
`;

