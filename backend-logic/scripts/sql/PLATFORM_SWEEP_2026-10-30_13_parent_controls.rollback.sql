-- Rollback of PLATFORM-SWEEP 13 (data-preserving): refuses while any controls or
-- usage row exists (end the links first: ending removes both); otherwise drops
-- the two cleanup triggers, the functions and the three tables. Migration 12 stays.
-- The teen settings documents and privacy choice records the functions wrote stay as
-- they are (a rollback rewrites no row).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF (to_regclass('public.parent_link_controls') IS NOT NULL AND EXISTS (SELECT 1 FROM public.parent_link_controls))
     OR (to_regclass('public.account_usage_days') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_usage_days))
     OR (to_regclass('public.account_usage_sessions') IS NOT NULL AND EXISTS (SELECT 1 FROM public.account_usage_sessions)) THEN
    RAISE EXCEPTION 'parent controls or usage rows exist: end the links before rolling back';
  END IF;
  IF to_regclass('public.parent_links') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS parent_link_closed_cleanup ON public.parent_links';
    EXECUTE 'DROP TRIGGER IF EXISTS parent_link_purged_cleanup ON public.parent_links';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.parent_link_closed_cleanup_v1();
DROP FUNCTION IF EXISTS public.parent_link_controls_v1(bigint, uuid, text, uuid, integer, jsonb, integer, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.parent_link_record_v1(bigint, uuid, text, uuid, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.record_usage_beat_v1(bigint, uuid, text);
DROP FUNCTION IF EXISTS public.parent_link_usage_retention_v1();
DROP FUNCTION IF EXISTS public.parent_link_delete_usage_v1(bigint, uuid);
DROP FUNCTION IF EXISTS public.parent_link_delete_data_v1(bigint, uuid, text, uuid, text[]);
DROP FUNCTION IF EXISTS public.parent_link_operation_v1(bigint, uuid);
DROP FUNCTION IF EXISTS public.parent_link_release_v1(uuid, bigint, boolean);
DROP FUNCTION IF EXISTS public.parent_link_settings_write_v1(bigint, jsonb, jsonb, text[], boolean);
DROP TABLE IF EXISTS public.account_usage_sessions;
DROP TABLE IF EXISTS public.account_usage_days;
DROP TABLE IF EXISTS public.parent_link_controls;
COMMIT;
