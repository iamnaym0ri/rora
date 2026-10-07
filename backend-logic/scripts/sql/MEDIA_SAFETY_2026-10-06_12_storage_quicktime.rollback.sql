-- Rollback for MEDIA_SAFETY_2026-10-06_12_storage_quicktime.sql.
--
-- Removes video/quicktime from the `rora-media` bucket's allowlist (only that
-- value; the rest of the list is untouched). Existing QuickTime objects stay;
-- new QuickTime uploads are refused by storage again (the API maps that to a
-- typed 400 unsupported_media_type, source "storage").
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_12_storage_quicktime.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

UPDATE storage.buckets
   SET allowed_mime_types = array_remove(allowed_mime_types, 'video/quicktime'), updated_at = now()
 WHERE id = 'rora-media' AND 'video/quicktime' = ANY (allowed_mime_types);

COMMIT;
