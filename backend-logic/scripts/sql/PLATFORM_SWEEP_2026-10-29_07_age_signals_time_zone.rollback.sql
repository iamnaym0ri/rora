-- Rollback for PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.sql.
-- Data-preserving: refuses while any age signal or installation association is
-- stored (export it under the owner's decision first). The push_installations
-- columns time_zone and time_zone_reported_at are KEPT: the old code ignores
-- them, and dropping them would discard device data for nothing.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF to_regclass('public.account_age_signals') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_age_signals) THEN
    RAISE EXCEPTION 'account_age_signals_not_empty: keep the signals; roll back the code only';
  END IF;
  IF to_regclass('public.account_age_install_ids') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_age_install_ids) THEN
    RAISE EXCEPTION 'account_age_install_ids_not_empty: keep the associations; roll back the code only';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.reset_account_age_signal_v1(bigint, text);
DROP TABLE IF EXISTS public.account_age_install_ids;
DROP TABLE IF EXISTS public.account_age_signals;
COMMIT;
