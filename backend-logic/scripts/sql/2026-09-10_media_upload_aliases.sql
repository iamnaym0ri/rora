BEGIN;
-- The indexed parent matcher needs the exact server-minted CDN URL before a
-- bare profile/decoration URL can finalize. This is identity, not clearance.
CREATE FUNCTION public.register_media_upload_alias_v1(p_object uuid,p_owner bigint,p_url text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_url IS NULL OR length(p_url)>2048 OR p_url !~ '^https?://[a-zA-Z0-9.:-]+/media/v1/o/[a-zA-Z0-9._-]+$' THEN RAISE EXCEPTION 'media_alias_invalid'; END IF;
 IF NOT EXISTS(SELECT 1 FROM media_upload_stages WHERE object_id=p_object AND owner_user_id=p_owner AND authority='owned' AND status IN ('stored','published')) THEN RAISE EXCEPTION 'media_upload_not_ready'; END IF;
 UPDATE owned_media_objects SET legacy_urls=array_append(coalesce(legacy_urls,ARRAY[]::text[]),p_url)
 WHERE id=p_object AND owner_user_id=p_owner AND audience<>'independent' AND deleted_at IS NULL AND NOT p_url=ANY(coalesce(legacy_urls,ARRAY[]::text[]));
END $$;
REVOKE ALL ON FUNCTION register_media_upload_alias_v1(uuid,bigint,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION register_media_upload_alias_v1(uuid,bigint,text) TO service_role;
COMMIT;
