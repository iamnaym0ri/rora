-- Rollback of PLATFORM-SWEEP 12 (data-preserving): refuses while any parent
-- link or event exists (a link or its log is a record both accounts rely on:
-- end and export first); otherwise drops the function and both tables.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
BEGIN
  IF (to_regclass('public.parent_links') IS NOT NULL AND EXISTS (SELECT 1 FROM public.parent_links))
     OR (to_regclass('public.parent_link_events') IS NOT NULL AND EXISTS (SELECT 1 FROM public.parent_link_events)) THEN
    RAISE EXCEPTION 'parent_links has rows: end and export them before rolling back';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.parent_link_apply_v1(bigint, uuid, text, text, uuid, jsonb, jsonb, integer);
DROP TABLE IF EXISTS public.parent_link_events;
DROP TABLE IF EXISTS public.parent_links;
COMMIT;
