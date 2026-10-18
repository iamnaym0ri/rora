-- MAIN-B5 §1.5 rollback: drop only the new index. No report is touched.
-- Not needed to roll the backend back to Railway 19ff295a.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP INDEX IF EXISTS public.bug_reports_failure_operation_uidx;
COMMIT;
