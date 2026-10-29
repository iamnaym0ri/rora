-- Rollback for PLATFORM_SWEEP_2026-10-29_06_takedown_requests.sql. Data-preserving:
-- refuses while any notice is recorded (a notice is a legal record; export it
-- under the owner's decision first). On an empty table it drops the table.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF to_regclass('public.takedown_requests') IS NOT NULL AND EXISTS (SELECT 1 FROM public.takedown_requests) THEN
    RAISE EXCEPTION 'takedown_requests_not_empty: keep the records; roll back the code only';
  END IF;
END $$;
DROP TABLE IF EXISTS public.takedown_requests;
DROP FUNCTION IF EXISTS public.takedown_requests_clock_v1();
COMMIT;
