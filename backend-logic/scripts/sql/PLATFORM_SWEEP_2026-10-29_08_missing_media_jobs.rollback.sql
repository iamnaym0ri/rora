-- Rollback of PLATFORM-SWEEP 08 (PS-SAFE-API-002). Data-preserving: the
-- function stores nothing. The backend falls back to its bounded rotating scan
-- (moderationArch/moderation/mediaReviewRecovery.js) when the function is absent.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.held_subjects_missing_media_jobs_v1(text, text, integer);
COMMIT;
