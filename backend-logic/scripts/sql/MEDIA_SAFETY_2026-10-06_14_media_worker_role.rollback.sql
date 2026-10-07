-- Rollback for MEDIA_SAFETY_2026-10-06_14_media_worker_role.sql.
--
-- Revokes everything granted to rora_media_worker, drops its policy, the two
-- helper functions and the role. Point the worker back at its previous
-- DATABASE_URL first (operator step); if a login role was created IN ROLE
-- rora_media_worker at cutover, the operator drops it before this runs
-- (DROP ROLE refuses while members or owned objects exist).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_14_media_worker_role.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
BEGIN
  IF to_regclass('public.media_screening_results') IS NOT NULL THEN
    DROP POLICY IF EXISTS media_screening_results_worker ON public.media_screening_results;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_media_worker') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM rora_media_worker';
    EXECUTE 'REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM rora_media_worker';
    EXECUTE 'REVOKE ALL ON SCHEMA public FROM rora_media_worker';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.media_safety_record_worker_run_v1(text, text, timestamptz, text, integer, integer, jsonb, text);
DROP FUNCTION IF EXISTS public.media_safety_worker_legal_documents_v1();
DROP ROLE IF EXISTS rora_media_worker;

COMMIT;
