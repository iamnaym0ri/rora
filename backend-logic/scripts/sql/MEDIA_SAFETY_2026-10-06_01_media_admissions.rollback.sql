-- Rollback for MEDIA_SAFETY_2026-10-06_01_media_admissions.sql.
--
-- Drops the admission ledger and its helpers. Run only after the rollbacks of
-- 13..02 (reverse order). The ledger is the record of what was held and why,
-- so this refuses while it holds any row, unless the operator says otherwise
-- for this transaction:   SET rora.media_safety_rollback_discard = 'yes';
-- (Held messages stay held either way: their moderation_subject_state rows
-- are not touched by any rollback.)
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_01_media_admissions.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE present boolean := false;
BEGIN
  -- Dynamic: the table may already be gone (a second run), and a static
  -- reference would fail at parse time.
  IF to_regclass('public.media_admissions') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.media_admissions)' INTO present;
  END IF;
  IF present AND coalesce(current_setting('rora.media_safety_rollback_discard', true), '') <> 'yes' THEN
    RAISE EXCEPTION 'media_admissions_not_empty: the ledger holds rows; set rora.media_safety_rollback_discard=yes to discard them';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.media_safety_revision_v1(jsonb, text);
DROP FUNCTION IF EXISTS public.media_safety_restricted_codes_v1();
DROP FUNCTION IF EXISTS public.media_safety_required_capabilities_v1(text[]);
DROP FUNCTION IF EXISTS public.media_safety_media_class_v1(text);
DROP TABLE IF EXISTS public.media_admissions;

COMMIT;
