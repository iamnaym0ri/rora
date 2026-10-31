-- Rollback of PLATFORM-SWEEP 17 (CS-2 report call details). Data-preserving: the function is dropped and the table
-- is RENAMED aside (its rows, the call details already attached to reports, are kept for the owner to export or
-- drop later as a separate decision). After this, POST /moderation/report answers callContext 'unavailable' for a
-- report filed from a call; the report itself is filed as before.
-- Apply with: psql -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-31_17_report_call_context.rollback.sql   (idempotent)
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.record_report_call_context_v1(uuid, bigint);
DO $$
BEGIN
  IF to_regclass('public.content_report_call_contexts') IS NOT NULL THEN
    ALTER TABLE public.content_report_call_contexts RENAME TO content_report_call_contexts_rolled_back;
    REVOKE ALL ON public.content_report_call_contexts_rolled_back FROM PUBLIC, anon, authenticated, service_role;
  END IF;
END $$;
COMMIT;
