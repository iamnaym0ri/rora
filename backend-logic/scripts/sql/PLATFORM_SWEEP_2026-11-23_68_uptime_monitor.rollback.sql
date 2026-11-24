-- Release 2.2.19z, migration 68: the uptime monitor (rollback).
--
-- Removes exactly what 68 added: the two tables with their indexes and identity sequences, and the five functions.
-- Every recorded check and incident is lost. Stop the checker first (`systemctl disable --now rora-uptime.timer` on
-- the data VPS), or its runs fail until the timer is stopped (they write nothing else). The 2.2.19z API's Uptime page
-- answers 503 uptime_unavailable without these objects. No other table, row or grant changes.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m68r$ BEGIN
  IF to_regclass('public.uptime_checks') IS NULL THEN RAISE EXCEPTION 'm68_rollback_precondition: migration 68 is not installed'; END IF;
END $m68r$;
DROP FUNCTION public.uptime_overview_v1();
DROP FUNCTION public.uptime_prune_v1();
DROP FUNCTION public.uptime_mark_alert_v1(bigint, text, boolean);
DROP FUNCTION public.uptime_alerts_due_v1();
DROP FUNCTION public.uptime_record_check_v1(text, timestamptz, boolean, integer, integer, text, boolean);
DROP TABLE public.uptime_incidents;
DROP TABLE public.uptime_checks;
DO $m68r$ BEGIN
  IF to_regclass('public.uptime_checks') IS NOT NULL OR to_regclass('public.uptime_incidents') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_proc WHERE pronamespace = 'public'::regnamespace
                  AND proname IN ('uptime_record_check_v1', 'uptime_alerts_due_v1', 'uptime_mark_alert_v1', 'uptime_prune_v1', 'uptime_overview_v1')) THEN
    RAISE EXCEPTION 'm68_rollback_postcondition: still installed';
  END IF;
  RAISE NOTICE 'm68_rollback_ok';
END $m68r$;
COMMIT;
