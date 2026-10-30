-- Rollback of PLATFORM-SWEEP 11 (data-preserving): refuses while any held text
-- or decision record exists (export or decide them first); otherwise drops the
-- table and its indexes.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF to_regclass('public.held_texts') IS NOT NULL AND EXISTS (SELECT 1 FROM public.held_texts) THEN
    RAISE EXCEPTION 'held_texts has rows: decide or export them before rolling back';
  END IF;
END $$;
DROP TABLE IF EXISTS public.held_texts;
COMMIT;
