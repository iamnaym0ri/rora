-- MAIN-B5 §1.5 (C5-1.5, review finding R1): ONE BUG REPORT PER FAILED OPERATION
--
-- WRITTEN, NOT APPLIED TO PRODUCTION. Proven on disposable PostgreSQL 17.6
-- (tests/mainBatch5BugReportDedup.pgproof.mjs). Applied only by the owner or
-- the owner's granted operator session, as one step of the MAIN-B5 release
-- proposal, BEFORE the backend that files failure reports is deployed.
--
-- SENSITIVITY: low-moderate. One new partial unique index on bug_reports. No
-- row is rewritten or deleted; RLS, grants and existing indexes unchanged.
-- Live catalog 2026-10-18: 4 rows, none carrying attachments.failure.
--
-- THE GAP. "Report bug" sends `attachments.failure.operationId`, and the
-- controller answers a second tap with the first report. That lookup and the
-- insert are separate statements, so two concurrent submissions of the same
-- failure both inserted (iMac review R1: two 201s, two rows, four events).
-- This index makes the write itself refuse the second one (23505); the
-- backend then answers with the existing report.
--
-- LOCKING. CREATE UNIQUE INDEX (not CONCURRENTLY, which cannot run inside a
-- transaction) holds a SHARE lock on bug_reports until COMMIT: reads continue,
-- inserts and updates wait for the build. With a handful of rows that is a
-- few milliseconds; on a large table use CONCURRENTLY outside a transaction.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $b5_preflight$
DECLARE dupes bigint;
BEGIN
  SELECT count(*) INTO dupes FROM (
    SELECT reporter_user_id, attachments->'failure'->>'operationId'
    FROM public.bug_reports
    WHERE reporter_user_id IS NOT NULL AND (attachments->'failure'->>'operationId') IS NOT NULL
    GROUP BY 1, 2 HAVING count(*) > 1) d;
  IF dupes > 0 THEN
    RAISE EXCEPTION 'MAIN-B5: % duplicate failure report group(s) exist; no row is changed, decide with the owner', dupes;
  END IF;
END
$b5_preflight$;

CREATE UNIQUE INDEX IF NOT EXISTS bug_reports_failure_operation_uidx
  ON public.bug_reports (reporter_user_id, ((attachments->'failure'->>'operationId')))
  WHERE reporter_user_id IS NOT NULL AND (attachments->'failure'->>'operationId') IS NOT NULL;

COMMENT ON INDEX public.bug_reports_failure_operation_uidx IS
  'MAIN-B5 C5-1.5: one bug report per account per failed operation (attachments.failure.operationId).';

COMMIT;
