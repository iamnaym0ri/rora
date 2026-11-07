-- Rollback of migration 44: remove the three automated-report functions. DATA-PRESERVING: the ncmec_* columns and
-- every recorded report id, state and detail stay on child_safety_cases (a recorded NCMEC report id is part of the
-- case's legal record). With the functions gone the automated reporter cannot claim, so every match falls back to
-- the manual CyberTipline path. Nothing is deleted.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.claim_ncmec_report_v1(text,text,integer);
DROP FUNCTION IF EXISTS public.advance_ncmec_report_v1(text,uuid,text,text,jsonb,integer);
DROP FUNCTION IF EXISTS public.list_stale_ncmec_reports_v1(integer);
COMMIT;
