-- Release 2.2.19k, migration 62 rollback: the reference walker as it was (byte for byte, captured from production on
-- 19 Nov 2026) and the listing-picture rule removed. Roll the API back first: 2.2.19k's gateway calls
-- verse_listing_visual_ok_v1 (it fails closed when the function is missing).
BEGIN;
SET LOCAL lock_timeout = '5s';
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
       node.key ~* '^(url|src|uri|media|media_url|attachments|image|images|avatar|pfp|banner|background|poster|thumbnail|logo|cover|profile_picture|banner_picture|background_image|.*ImageUrl|.*MediaUrl|.*Picture|.*Image|.*Images)$')
      AND media_value_references_v1(node.value,p_object) THEN RETURN true; END IF;
  END LOOP;
 END IF;
 RETURN false;
END $function$;
DROP FUNCTION IF EXISTS public.verse_listing_visual_ok_v1(bigint,uuid);
COMMIT;
