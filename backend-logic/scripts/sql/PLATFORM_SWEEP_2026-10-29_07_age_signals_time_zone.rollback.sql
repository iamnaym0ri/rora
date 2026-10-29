-- Rollback for PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.sql.
-- Data-preserving: refuses while any age signal is stored (export it under the
-- owner's decision first). push_installations.time_zone is KEPT: the old code
-- ignores it, and dropping it would discard device data for nothing.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF to_regclass('public.account_age_signals') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_age_signals) THEN
    RAISE EXCEPTION 'account_age_signals_not_empty: keep the signals; roll back the code only';
  END IF;
END $$;
DROP TABLE IF EXISTS public.account_age_signals;
COMMIT;
