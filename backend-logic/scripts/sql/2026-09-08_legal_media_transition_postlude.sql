-- Apply last, after the original ten transition files. The original media
-- transition defines v1; restore the reviewed v2 entry point without editing it.
BEGIN;
CREATE OR REPLACE FUNCTION public.authorize_owned_media(p_id uuid,p_viewer bigint DEFAULT NULL)
RETURNS SETOF public.owned_media_objects LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT * FROM authorize_owned_media_v2(p_id,p_viewer)
$$;
REVOKE ALL ON FUNCTION public.authorize_owned_media(uuid,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.authorize_owned_media(uuid,bigint) TO service_role;
CREATE OR REPLACE FUNCTION public.authorize_public_resource_media(p_bucket text,p_key text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT authorize_public_resource_media_v2(p_bucket,p_key)
$$;
COMMIT;
