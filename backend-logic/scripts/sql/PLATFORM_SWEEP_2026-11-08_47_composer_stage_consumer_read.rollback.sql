-- Rollback of migration 47 (PLATFORM-SWEEP round 2.2.7). Drops the read function only; no row exists to keep. After it,
-- the API's stage status omits `consumer` (composer-stage .2 behaviour: a retry with the same stages is still refused
-- 409 media_upload_already_used by migration 26, never a second post).
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.composer_stage_consumer_v1(bigint, text[]);
COMMIT;
