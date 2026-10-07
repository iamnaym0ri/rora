-- Rollback for MEDIA_SAFETY_2026-10-06_11_screening_results.sql.
--
-- Drops media_screening_results. Run after the rollback of 14 (its grant and
-- policy name this table). Losing the table loses persisted video operation
-- names: a worker would submit those clips again (billable). It refuses while
-- a pending operation is recorded, unless
--   SET rora.media_safety_rollback_discard = 'yes';
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_11_screening_results.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE present boolean := false;
BEGIN
  IF to_regclass('public.media_screening_results') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.media_screening_results WHERE status = ''pending'' AND operation_name IS NOT NULL)' INTO present;
  END IF;
  IF present AND coalesce(current_setting('rora.media_safety_rollback_discard', true), '') <> 'yes' THEN
    RAISE EXCEPTION 'media_screening_results_has_pending_operations: set rora.media_safety_rollback_discard=yes to discard them';
  END IF;
END $$;

DROP TABLE IF EXISTS public.media_screening_results;
DROP FUNCTION IF EXISTS public.media_screening_results_touch_v1();

COMMIT;
