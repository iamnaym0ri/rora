BEGIN;
-- Additive: old application uploads keep their existing authority. Only new
-- stages opt into the readiness/finalization check. No rights-review changes.
CREATE TABLE public.media_upload_stages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), request_key text NOT NULL UNIQUE,
 object_id uuid REFERENCES owned_media_objects(id) ON DELETE SET NULL, bucket text NOT NULL, object_key text NOT NULL,
 owner_user_id bigint NOT NULL REFERENCES rora(id) ON DELETE CASCADE, authority text NOT NULL CHECK(authority IN ('owned','resource')),
 intended_use text NOT NULL, intended_audience text NOT NULL,
 rights_status text NOT NULL DEFAULT 'unknown' CHECK(rights_status='unknown'),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'), size_bytes bigint NOT NULL CHECK(size_bytes>=0), mime_type text NOT NULL,
 status text NOT NULL DEFAULT 'reserved' CHECK(status IN ('reserved','stored','published','cleanup','cleaned')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '24 hours',
 published_at timestamptz, UNIQUE(bucket,object_key)
);
CREATE INDEX media_upload_expiry ON media_upload_stages(expires_at) WHERE status IN ('reserved','stored','cleanup');
ALTER TABLE media_upload_stages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON media_upload_stages FROM PUBLIC,anon,authenticated;
GRANT SELECT ON media_upload_stages TO service_role;

CREATE FUNCTION public.reserve_media_upload_v1(p_request_key text,p_owner bigint,p_bucket text,p_key text,p_authority text,p_audience text,p_sha256 text,p_size bigint,p_mime text,p_intent text)
RETURNS public.media_upload_stages LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s media_upload_stages; oid uuid;
BEGIN
 IF p_request_key !~ '^[a-f0-9]{64}$' OR p_sha256 !~ '^[a-f0-9]{64}$' OR p_size<0 OR length(p_intent)>300
  OR p_authority NOT IN ('owned','resource') OR (p_authority='owned' AND p_audience NOT IN ('owner','profile'))
  OR (p_authority='resource' AND p_audience NOT IN ('public','private')) THEN RAISE EXCEPTION 'media_upload_invalid'; END IF;
 IF media_account_unavailable_v1(p_owner) OR NOT EXISTS(SELECT 1 FROM rora WHERE id=p_owner) THEN RAISE EXCEPTION 'media_owner_unavailable'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id=p_bucket AND NOT public) THEN RAISE EXCEPTION 'private_origin_required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('upload:'||p_request_key,0));
 SELECT * INTO s FROM media_upload_stages WHERE request_key=p_request_key FOR UPDATE;
 IF FOUND THEN
  IF s.owner_user_id<>p_owner OR s.bucket<>p_bucket OR s.authority<>p_authority OR s.intended_use<>p_intent OR s.intended_audience<>p_audience
   OR s.sha256<>p_sha256 OR s.size_bytes<>p_size OR s.mime_type<>p_mime THEN RAISE EXCEPTION 'media_upload_key_conflict'; END IF;
  IF s.status IN ('cleanup','cleaned') OR (s.status<>'published' AND s.expires_at<=clock_timestamp()) THEN RAISE EXCEPTION 'media_upload_expired'; END IF;
  RETURN s;
 END IF;
 IF p_authority='owned' THEN
  INSERT INTO owned_media_objects(bucket,object_key,owner_user_id,audience,provenance)
   VALUES(p_bucket,p_key,p_owner,p_audience,'upload') RETURNING id INTO oid;
 END IF;
 INSERT INTO media_upload_stages(request_key,object_id,bucket,object_key,owner_user_id,authority,intended_use,intended_audience,sha256,size_bytes,mime_type)
 VALUES(p_request_key,oid,p_bucket,p_key,p_owner,p_authority,p_intent,p_audience,p_sha256,p_size,p_mime) RETURNING * INTO s;
 RETURN s;
END $$;

CREATE FUNCTION public.finish_media_upload_v1(p_id uuid,p_sha256 text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s media_upload_stages;
BEGIN
 SELECT * INTO s FROM media_upload_stages WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR s.sha256<>p_sha256 OR s.status NOT IN ('reserved','stored','published') THEN RAISE EXCEPTION 'media_upload_not_ready'; END IF;
 IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=s.bucket AND name=s.object_key AND (metadata->>'size')::bigint=s.size_bytes) THEN RAISE EXCEPTION 'media_upload_bytes_missing'; END IF;
 IF s.status<>'published' THEN UPDATE media_upload_stages SET status='stored' WHERE id=p_id; END IF;
END $$;

-- Every supported parent uses the existing exact-reference extractor and fence.
-- This trigger validates new stages only; registration alone grants no audience.
CREATE FUNCTION public.finalize_media_upload_reference_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r jsonb; s media_upload_stages;
BEGIN
 r:=media_reference_row_v1(TG_TABLE_NAME,to_jsonb(NEW));
 IF NOT coalesce((r->>'active')::boolean,false) THEN RETURN NEW; END IF;
 FOR s IN SELECT st.* FROM media_reference_keys_v1(r->'media') k JOIN media_upload_stages st USING(bucket,object_key) ORDER BY st.id FOR UPDATE OF st LOOP
  IF s.status IN ('cleanup','cleaned') THEN RAISE EXCEPTION 'media_upload_expired'; END IF;
  IF s.status='published' THEN CONTINUE; END IF;
  IF s.status<>'stored' OR s.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'media_upload_not_ready'; END IF;
  IF (r->>'owner')::bigint IS DISTINCT FROM s.owner_user_id THEN RAISE EXCEPTION 'media_upload_owner_mismatch'; END IF;
  IF (s.authority='resource') IS DISTINCT FROM (TG_TABLE_NAME='verse_resources') THEN RAISE EXCEPTION 'media_upload_parent_mismatch'; END IF;
  IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=s.bucket AND name=s.object_key AND (metadata->>'size')::bigint=s.size_bytes) THEN RAISE EXCEPTION 'media_upload_bytes_missing'; END IF;
  UPDATE media_upload_stages SET status='published',published_at=clock_timestamp() WHERE id=s.id;
 END LOOP;
 RETURN NEW;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['rora_posts','user_profiles','verse_sub_accounts','main_messages','dm_messages','verse_chat_messages','verse_boards','verses','verse_resources'] LOOP
  EXECUTE format('CREATE TRIGGER media_upload_finalize AFTER INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.finalize_media_upload_reference_v1()',t);
 END LOOP;
END $$;

CREATE FUNCTION public.claim_expired_media_uploads_v1(p_limit integer DEFAULT 10) RETURNS SETOF public.media_upload_stages
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s media_upload_stages;
BEGIN
 DELETE FROM media_upload_stages WHERE status='cleaned' AND expires_at<clock_timestamp()-interval '30 days';
 FOR s IN SELECT * FROM media_upload_stages WHERE status IN ('reserved','stored','cleanup') AND expires_at<=clock_timestamp()
  ORDER BY expires_at LIMIT greatest(1,least(20,p_limit)) FOR UPDATE SKIP LOCKED LOOP
  IF EXISTS(SELECT 1 FROM media_storage_references WHERE bucket=s.bucket AND object_key=s.object_key AND active) THEN
   UPDATE media_upload_stages SET status='published',published_at=clock_timestamp() WHERE id=s.id;
  ELSE
   UPDATE media_upload_stages SET status='cleanup',expires_at=clock_timestamp()+interval '5 minutes' WHERE id=s.id RETURNING * INTO s;
   RETURN NEXT s;
  END IF;
 END LOOP;
END $$;
CREATE FUNCTION public.complete_expired_media_upload_v1(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE s media_upload_stages;
BEGIN
 SELECT * INTO s FROM media_upload_stages WHERE id=p_id FOR UPDATE;
 IF NOT FOUND OR s.status<>'cleanup' THEN RAISE EXCEPTION 'media_upload_cleanup_not_claimed'; END IF;
 IF EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id=s.bucket AND name=s.object_key) THEN RAISE EXCEPTION 'media_storage_bytes_remain'; END IF;
 UPDATE media_upload_stages SET status='cleaned' WHERE id=p_id;
 UPDATE owned_media_objects SET deleted_at=coalesce(deleted_at,clock_timestamp()) WHERE id=s.object_id;
END $$;
REVOKE ALL ON FUNCTION reserve_media_upload_v1(text,bigint,text,text,text,text,text,bigint,text,text),finish_media_upload_v1(uuid,text),finalize_media_upload_reference_v1(),claim_expired_media_uploads_v1(integer),complete_expired_media_upload_v1(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION reserve_media_upload_v1(text,bigint,text,text,text,text,text,bigint,text,text),finish_media_upload_v1(uuid,text),claim_expired_media_uploads_v1(integer),complete_expired_media_upload_v1(uuid) TO service_role;
COMMIT;
