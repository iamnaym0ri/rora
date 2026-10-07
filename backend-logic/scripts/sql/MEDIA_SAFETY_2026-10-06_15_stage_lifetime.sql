-- Media safety 15 ★ STOP-AND-ASK (changes the cleanup semantics of an existing
-- function, claim_expired_media_uploads_v1 from 2026-09-10_user_media_staging):
-- an upload stage waiting for screening or review keeps its bytes.
--
-- The stage cleaner reclaims reserved/stored stages 24 hours after reservation
-- unless a live row references the object (media_storage_references). A held
-- MESSAGE is such a row (its insert published the stage), but a SLOT admission
-- (profile picture, banner, Verse picture, board cover, Verse visual,
-- Resource, Main group avatar) deliberately leaves the live field unchanged
-- until release -- so after a day of human review its bytes would be deleted
-- under it.
--
-- What changes: a reserved/stored stage referenced by an OPEN admission
-- (state checking | awaiting_review) -- by objectId = the stage's object_id,
-- or by bucket + objectKey -- is not claimed for cleanup. It is skipped in the
-- selection itself (so it neither starves the batch nor gets its expiry
-- rewritten); the moment its admission is released (the release publishes the
-- stage), refused, cancelled or superseded, the stage is subject to the normal
-- rule again. Everything else in the function is production's body unchanged:
-- the 30-day purge of cleaned rows, the publish-if-referenced branch, the
-- 'cleanup' re-claim after 5 minutes, the batch bounds.
--
-- Rollback: MEDIA_SAFETY_2026-10-06_15_stage_lifetime.rollback.sql (restores
-- production's body exactly). Apply after 01 (reads media_admissions).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_15_stage_lifetime.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.claim_expired_media_uploads_v1(p_limit integer DEFAULT 10)
 RETURNS SETOF public.media_upload_stages
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE s media_upload_stages;
BEGIN
 DELETE FROM media_upload_stages WHERE status='cleaned' AND expires_at<clock_timestamp()-interval '30 days';
 FOR s IN SELECT st.* FROM media_upload_stages st WHERE st.status IN ('reserved','stored','cleanup') AND st.expires_at<=clock_timestamp()
  -- media safety: bytes an open admission is still screening or waiting on a person for are kept.
  AND NOT (st.status IN ('reserved','stored') AND EXISTS(SELECT 1 FROM media_admissions a CROSS JOIN LATERAL jsonb_array_elements(a.objects) o
   WHERE a.state IN ('checking','awaiting_review')
     AND ((st.object_id IS NOT NULL AND o->>'objectId'=st.object_id::text)
       OR (o->>'objectKey'=st.object_key AND coalesce(o->>'bucket',st.bucket)=st.bucket))))
  ORDER BY st.expires_at LIMIT greatest(1,least(20,p_limit)) FOR UPDATE OF st SKIP LOCKED LOOP
  IF EXISTS(SELECT 1 FROM media_storage_references WHERE bucket=s.bucket AND object_key=s.object_key AND active) THEN
   UPDATE media_upload_stages SET status='published',published_at=clock_timestamp() WHERE id=s.id;
  ELSE
   UPDATE media_upload_stages SET status='cleanup',expires_at=clock_timestamp()+interval '5 minutes' WHERE id=s.id RETURNING * INTO s;
   RETURN NEXT s;
  END IF;
 END LOOP;
END $$;

REVOKE ALL ON FUNCTION public.claim_expired_media_uploads_v1(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_expired_media_uploads_v1(integer) FROM anon, authenticated;

COMMIT;
