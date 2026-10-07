-- Media safety 12 (listed separately in the release package): the private
-- bucket accepts QuickTime.
--
-- iPhone videos are video/quicktime. The API, the byte validator and the
-- picker accept it; the `rora-media` bucket's allowed_mime_types did not, so
-- the storage write failed (the 2026-10-06 iPhone incident). Adding it is safe
-- ONLY together with database-enforced admission (04): before that, an
-- accepted QuickTime upload could be published first. This migration refuses
-- to run unless 04's hold triggers are installed.
--
-- A bucket with allowed_mime_types NULL already accepts every type; nothing
-- changes there. Idempotent. No other bucket is touched.
-- Rollback: MEDIA_SAFETY_2026-10-06_12_storage_quicktime.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_12_storage_quicktime.sql

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_trigger WHERE tgname = 'a_media_admission' AND NOT tgisinternal
        AND tgrelid IN ('public.main_messages'::regclass, 'public.dm_messages'::regclass, 'public.verse_chat_messages'::regclass)) <> 3 THEN
    RAISE EXCEPTION 'apply MEDIA_SAFETY_2026-10-06_04_admission_holds.sql first: QuickTime is admitted only behind database-enforced admission';
  END IF;
END $$;

UPDATE storage.buckets
   SET allowed_mime_types = array_append(allowed_mime_types, 'video/quicktime'), updated_at = now()
 WHERE id = 'rora-media' AND allowed_mime_types IS NOT NULL AND NOT ('video/quicktime' = ANY (allowed_mime_types));

COMMIT;
