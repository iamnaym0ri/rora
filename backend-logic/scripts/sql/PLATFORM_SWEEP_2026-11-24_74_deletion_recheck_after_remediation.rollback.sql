-- Rollback of 74 (re-check after a recorded remediation). The API rolled back first no longer calls these. Drops the
-- three functions; recorded outcomes, the reopened items and their audit entries stay as recorded.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.record_system_deletion_recheck_v1(bigint,bigint,text,jsonb,timestamptz,jsonb);
DROP FUNCTION IF EXISTS public.record_deletion_remediation_v1(bigint,bigint,jsonb);
DROP FUNCTION IF EXISTS public.deletion_verification_last_decision_v1(bigint);
NOTIFY pgrst,'reload schema';
COMMIT;
