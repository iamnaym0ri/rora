-- Rollback for MEDIA_SAFETY_2026-10-06_08_automated_decision.sql.
--
-- Drops the worker's decision and job functions. Run after the rollbacks of
-- 14..09. Admission jobs stay queued; nothing is released or refused by this.
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_08_automated_decision.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DROP FUNCTION IF EXISTS public.media_safety_apply_automated_decision_v1(bigint, text, integer, uuid, text, uuid, jsonb);
DROP FUNCTION IF EXISTS public.media_safety_fail_job_v1(bigint, text, integer, text, integer, integer);
DROP FUNCTION IF EXISTS public.media_safety_claim_jobs_v1(text, integer, text[]);
DROP FUNCTION IF EXISTS public.media_safety_sync_envelope_v1(uuid);
DROP FUNCTION IF EXISTS public.media_safety_active_policy_v1();

COMMIT;
