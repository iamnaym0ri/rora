BEGIN;
-- Preserve the strict legacy matcher and its recursive contradiction checks.
-- The only added case is a server-registered CDN alias for an ordinary stage.
ALTER FUNCTION media_value_references_v1(jsonb,owned_media_objects) RENAME TO media_value_references_before_upload_alias_v1;
CREATE FUNCTION public.media_value_references_v1(p_value jsonb,p_object public.owned_media_objects) RETURNS boolean
LANGUAGE plpgsql STABLE SET search_path=public AS $$
DECLARE value text; base text; url_origin text;
BEGIN
 IF jsonb_typeof(p_value)='string' THEN
  value:=p_value#>>'{}';base:=split_part(value,'?',1);url_origin:=substring(base from '^(https://[^/]+)');
  IF value NOT LIKE '%#%' AND value !~ '[[:cntrl:]]'
   AND base LIKE url_origin||'/media/v1/o/%' AND base=ANY(p_object.legacy_urls)
   AND EXISTS(SELECT 1 FROM media_trusted_origins WHERE media_trusted_origins.origin=url_origin AND api_origin)
   AND EXISTS(SELECT 1 FROM media_upload_stages WHERE object_id=p_object.id AND owner_user_id=p_object.owner_user_id AND authority='owned' AND status IN ('stored','published'))
   AND NOT EXISTS(SELECT 1 FROM owned_media_objects WHERE id<>p_object.id AND base=ANY(legacy_urls))
  THEN RETURN true; END IF;
 END IF;
 RETURN media_value_references_before_upload_alias_v1(p_value,p_object);
END $$;
REVOKE ALL ON FUNCTION media_value_references_v1(jsonb,owned_media_objects) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION media_value_references_v1(jsonb,owned_media_objects) TO service_role;
COMMIT;
