-- Release 2.2.19k, migration 62 verify, as the API's runtime identity (service_role), rolled back. Expect NOTICE
-- migration_62_verify_ok. Reads only.
BEGIN;
SET LOCAL ROLE service_role;
DO $m62v$ DECLARE o public.owned_media_objects; ok boolean; n int := 0; granted int := 0; r record; BEGIN
  IF to_regprocedure('public.verse_listing_visual_ok_v1(bigint,uuid)') IS NULL THEN RAISE EXCEPTION 'migration_62_verify: no listing rule'; END IF;
  -- The walker now follows browseAnimationUrl: a value naming an object's own URL under that key references it.
  SELECT * INTO o FROM public.owned_media_objects WHERE coalesce(cardinality(legacy_urls),0) > 0 AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1;
  IF o.id IS NOT NULL THEN
    ok := public.media_value_references_before_upload_alias_v1(jsonb_build_object('browseAnimationUrl', o.legacy_urls[1]), o);
    IF ok IS DISTINCT FROM public.media_value_references_before_upload_alias_v1(jsonb_build_object('heroImageUrl', o.legacy_urls[1]), o) THEN
      RAISE EXCEPTION 'migration_62_verify: browseAnimationUrl is not walked like heroImageUrl';
    END IF;
  END IF;
  -- Every active public Verse's owned banner is now granted to a signed-out viewer, as its hero is.
  FOR r IN SELECT v.verse_id, x.id FROM public.verses v
    JOIN public.owned_media_objects x ON x.owner_user_id = v.owner_user_id AND x.deleted_at IS NULL
     AND strpos(coalesce(v.compiled_payload->'manifest'->'builderSurface'->'showcase'->>'browseAnimationUrl',''), x.legacy_urls[1]) > 0
    WHERE v.status = 'active' AND v.visibility = 'public' AND coalesce(cardinality(x.legacy_urls),0) > 0 LOOP
    n := n + 1;
    IF EXISTS(SELECT 1 FROM public.authorize_owned_media_v4(r.id, NULL)) THEN granted := granted + 1; END IF;
  END LOOP;
  RAISE NOTICE 'migration_62_verify: public owned banners granted % of %', granted, n;
  IF granted < n THEN RAISE EXCEPTION 'migration_62_verify: % public owned banners still refused', n - granted; END IF;
  -- An unknown Verse is never a listing.
  IF public.verse_listing_visual_ok_v1(-1, NULL) THEN RAISE EXCEPTION 'migration_62_verify: an unknown Verse passed'; END IF;
END $m62v$;
ROLLBACK;
DO $m62v$ BEGIN
  IF has_function_privilege('anon', 'public.verse_listing_visual_ok_v1(bigint,uuid)', 'EXECUTE')
  OR has_function_privilege('authenticated', 'public.verse_listing_visual_ok_v1(bigint,uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'migration_62_verify: a client role can execute the listing rule';
  END IF;
  RAISE NOTICE 'migration_62_verify_ok';
END $m62v$;
