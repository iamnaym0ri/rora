-- Release 2.2.19k (owner brief S4, G1-G4), migration 62: Verse pictures for everyone who can see the listing (forward).
--
-- Measured 19 Nov 2026 (A16 and a production read-only audit of every active Verse):
--   1. Banners of 317, 335, 336, 337 and 339 answer 404 to everyone. They are owned media objects; the media authority
--      only grants an owned object to the audience of a parent that REFERENCES it, and the reference walker
--      (media_value_references_before_upload_alias_v1) only descends into keys matching url|src|…|.*ImageUrl|… —
--      `browseAnimationUrl` (the banner's key) matched none, so a Verse never referenced its own banner. Fix: the key
--      list gains `browseAnimationUrl`. Nothing else in the walker changes.
--   2. Invite-only Verses' pictures (323, 330) answer 404 to signed-in non-members. Owner, 19 Nov: "show them" — listed
--      Verses show their hero, background and banner to anyone who can see the listing; posts, rooms and members stay
--      private. The API now admits a signed-in viewer to an object that is one of an active Verse's CURRENT three
--      pictures (mediaArch/verseListingVisuals.js); verse_listing_visual_ok_v1 is that rule's database half: the Verse
--      is active, not predefined, available (media_verse_is_available_v1: owner not hidden, not held, not quarantined)
--      and the object is not under a copyright use restriction.
-- No table, column, index, trigger, grant on existing objects, or data changes. Execute: service_role only.
-- Verify: …_62_verse_listing_pictures.verify.sql. Rollback: …_62_verse_listing_pictures.rollback.sql (restores the
-- walker byte for byte).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m62$ BEGIN
  IF to_regprocedure('public.media_value_references_before_upload_alias_v1(jsonb,public.owned_media_objects)') IS NULL THEN
    RAISE EXCEPTION 'm62_precondition: the reference walker is missing';
  END IF;
  IF strpos(pg_get_functiondef('public.media_value_references_before_upload_alias_v1(jsonb,public.owned_media_objects)'::regprocedure), 'browseAnimationUrl') > 0 THEN
    RAISE EXCEPTION 'm62_precondition: the walker already names browseAnimationUrl';
  END IF;
  IF strpos(pg_get_functiondef('public.media_value_references_before_upload_alias_v1(jsonb,public.owned_media_objects)'::regprocedure), '|background_image|.*ImageUrl|') = 0 THEN
    RAISE EXCEPTION 'm62_precondition: the walker is not the version this migration replaces';
  END IF;
  IF to_regprocedure('public.verse_listing_visual_ok_v1(bigint,uuid)') IS NOT NULL THEN RAISE EXCEPTION 'm62_precondition: verse_listing_visual_ok_v1 exists'; END IF;
  IF to_regprocedure('public.media_verse_is_available_v1(bigint)') IS NULL OR to_regprocedure('public.copyright_use_restricted_v1(text,text,uuid)') IS NULL THEN
    RAISE EXCEPTION 'm62_precondition: availability/copyright rules are missing';
  END IF;
END $m62$;

CREATE OR REPLACE FUNCTION public.media_value_references_before_upload_alias_v1(p_value jsonb, p_object owned_media_objects)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE
 SET search_path TO 'public'
AS $function$
DECLARE node record; v text; base text; v_origin text; keys text[]; buckets text[];
BEGIN
 -- Only a negative prefilter: candidates still pass all exact URL/key checks.
 -- This avoids recursively scanning unrelated media documents for every image.
 IF p_value IS NOT NULL AND strpos(p_value::text,p_object.id::text)=0
  AND strpos(p_value::text,p_object.object_key)=0
  AND NOT EXISTS(SELECT 1 FROM unnest(p_object.legacy_urls) u WHERE strpos(p_value::text,u)>0)
 THEN RETURN false; END IF;
 IF p_value IS NULL THEN RETURN false; END IF;
 IF jsonb_typeof(p_value)='string' THEN
  v:=p_value#>>'{}';
  IF v LIKE '%#%' OR v ~ '[[:cntrl:]]' THEN RETURN false; END IF;
  base:=split_part(v,'?',1);
  IF base='/media/owned/'||p_object.id::text THEN RETURN true; END IF;
  v_origin:=substring(base from '^(https://[^/]+)');
  IF v_origin IS NULL THEN RETURN false; END IF;
  IF base=v_origin||'/media/owned/'||p_object.id::text
   AND EXISTS(SELECT 1 FROM media_trusted_origins t WHERE t.origin=v_origin AND t.api_origin) THEN RETURN true; END IF;
  RETURN base=ANY(p_object.legacy_urls)
   AND EXISTS(SELECT 1 FROM media_trusted_origins t WHERE t.origin=v_origin AND t.storage_origin)
   AND base LIKE v_origin||'/storage/v1/object/public/'||p_object.bucket||'/%'
   AND NOT EXISTS(SELECT 1 FROM owned_media_objects x WHERE x.id<>p_object.id AND base=ANY(x.legacy_urls));
 ELSIF jsonb_typeof(p_value)='array' THEN
  FOR node IN SELECT value FROM jsonb_array_elements(p_value) LOOP
   IF media_value_references_v1(node.value,p_object) THEN RETURN true; END IF;
  END LOOP;
 ELSIF jsonb_typeof(p_value)='object' THEN
  SELECT array_agg(DISTINCT value) INTO keys FROM jsonb_each_text(p_value)
   WHERE key IN ('storageObjectKey','storage_object_key','storagePath','objectKey') AND value IS NOT NULL AND btrim(value)<>'';
  SELECT array_agg(DISTINCT value) INTO buckets FROM jsonb_each_text(p_value)
   WHERE key IN ('storageBucket','storage_bucket') AND value IS NOT NULL AND btrim(value)<>'';
  IF coalesce(cardinality(keys),0)>1 OR coalesce(cardinality(buckets),0)>1 THEN RETURN false; END IF;
  IF cardinality(keys)=1 THEN
   IF keys[1]<>p_object.object_key OR coalesce(buckets[1],'rora-media')<>p_object.bucket THEN RETURN false; END IF;
   -- A contradictory explicit URL must not be laundered by a matching key.
   FOR node IN SELECT key,value FROM jsonb_each(p_value) WHERE key IN ('url','media_url','src') AND jsonb_typeof(value)='string' LOOP
    IF NOT media_value_references_v1(node.value,p_object) THEN RETURN false; END IF;
   END LOOP;
   RETURN true;
  END IF;
  FOR node IN SELECT key,value FROM jsonb_each(p_value) LOOP
   IF (jsonb_typeof(node.value) IN ('object','array') OR
       node.key ~* '^(url|src|uri|media|media_url|attachments|image|images|avatar|pfp|banner|background|poster|thumbnail|logo|cover|profile_picture|banner_picture|background_image|browseAnimationUrl|.*ImageUrl|.*MediaUrl|.*Picture|.*Image|.*Images)$')
      AND media_value_references_v1(node.value,p_object) THEN RETURN true; END IF;
  END LOOP;
 END IF;
 RETURN false;
END $function$;

CREATE FUNCTION public.verse_listing_visual_ok_v1(p_verse_id bigint, p_object_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT coalesce((
    SELECT NOT coalesce(v.is_predefined, false)
       AND v.status = 'active'
       AND public.media_verse_is_available_v1(v.verse_id)
       AND (p_object_id IS NULL OR NOT public.copyright_use_restricted_v1('verses', v.verse_id::text, p_object_id))
    FROM public.verses v WHERE v.verse_id = p_verse_id), false);
$function$;
COMMENT ON FUNCTION public.verse_listing_visual_ok_v1(bigint,uuid) IS
 'Release 2.2.19k migration 62: may a listed Verse''s picture be shown to a signed-in viewer (the API checks it is a current picture)';
REVOKE ALL ON FUNCTION public.verse_listing_visual_ok_v1(bigint,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verse_listing_visual_ok_v1(bigint,uuid) TO service_role;
COMMIT;
