-- Rollback of 73 (automatic deletion verification). The API rolled back first ignores the new columns. Removes the
-- system paths and the backup listing; keeps the three columns so verification evidence is preserved (rows the system
-- verified stay verified, with verified_at, and their audit entries stay).
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.record_system_deletion_verification_v1(bigint,bigint,text,jsonb,timestamptz,jsonb);
DROP FUNCTION IF EXISTS public.deletion_system_evidence_v1(bigint,jsonb);
DROP INDEX IF EXISTS public.account_deletion_verifications_system_due;
DROP TABLE IF EXISTS public.recovery_point_listing;
NOTIFY pgrst,'reload schema';
COMMIT;
