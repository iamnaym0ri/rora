-- Rollback for MEDIA_SAFETY_2026-10-06_15_stage_lifetime.sql.
--
-- Restores production's claim_expired_media_uploads_v1 exactly. Run first
-- (before 14..01). After it, a stage whose slot admission is still open is
-- reclaimed 24 hours after reservation again -- the item stays held, but its
-- bytes can be cleaned before a person reviews it.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_15_stage_lifetime.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION "public"."claim_expired_media_uploads_v1"("p_limit" integer DEFAULT 10) RETURNS SETOF "public"."media_upload_stages"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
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


COMMIT;
