-- Rollback for MEDIA_SAFETY_2026-10-06_06_release_outbox.sql.
--
-- Drops the outbox functions and table. Run after the rollbacks of 14..07.
-- Refuses while an undelivered row exists (a released message whose delivery
-- effects have not run yet), unless the operator says so for this transaction:
--   SET rora.media_safety_rollback_discard = 'yes';
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_06_release_outbox.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE present boolean := false;
BEGIN
  IF to_regclass('public.media_safety_release_outbox') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.media_safety_release_outbox WHERE done_at IS NULL)' INTO present;
  END IF;
  IF present AND coalesce(current_setting('rora.media_safety_rollback_discard', true), '') <> 'yes' THEN
    RAISE EXCEPTION 'media_safety_release_outbox_not_drained: undelivered releases remain; set rora.media_safety_rollback_discard=yes to discard them';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.media_safety_fail_release_outbox_v1(bigint, text, text, integer);
DROP FUNCTION IF EXISTS public.media_safety_complete_release_outbox_v1(bigint, text);
DROP FUNCTION IF EXISTS public.media_safety_record_release_effect_v1(bigint, text, text);
DROP FUNCTION IF EXISTS public.media_safety_claim_release_outbox_v1(text, integer, integer);
DROP TABLE IF EXISTS public.media_safety_release_outbox;

COMMIT;
