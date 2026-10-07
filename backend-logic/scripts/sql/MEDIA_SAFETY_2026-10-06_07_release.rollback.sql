-- Rollback for MEDIA_SAFETY_2026-10-06_07_release.sql.
--
-- Drops the release function and its helpers. Run after the rollbacks of
-- 14..08. Nothing is released or un-released: held subjects stay held (with
-- this function gone, nothing can release them until it is re-applied or a
-- person uses the pre-existing paths after 04 is rolled back too).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_07_release.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP FUNCTION IF EXISTS public.media_safety_release_v1(uuid, text, jsonb);
DO $$ BEGIN
  IF to_regtype('public.media_admissions') IS NOT NULL THEN
    DROP FUNCTION IF EXISTS public.media_safety_install_slot_v1(public.media_admissions);
    DROP FUNCTION IF EXISTS public.media_safety_assessment_releasable_v1(public.media_admissions);
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.media_safety_admission_restricted_v1(uuid);
DROP FUNCTION IF EXISTS public.media_safety_restricted_subject_v1(text, text);
DROP FUNCTION IF EXISTS public.media_safety_jsonb_set_path_v1(jsonb, text[], jsonb);

COMMIT;
