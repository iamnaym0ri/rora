-- Rollback of PLATFORM-SWEEP 12 (data-preserving): refuses while any parent
-- link or event exists (a link or its log is a record both accounts rely on:
-- end and export first); otherwise drops the function and both tables.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
-- PS-SEC-DB-063 lock-first: begin
-- Every table the guard below reads is locked ACCESS EXCLUSIVE first and held until COMMIT, so a write
-- still in flight must finish before the guard reads (it then sees the row and refuses), or the lock is
-- not obtained within lock_timeout and nothing changes. READ COMMITTED (forced above) gives the guard a
-- fresh snapshot after the locks are held. A table that is absent is skipped, as the guard skips it.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.parent_links', 'public.parent_link_events'] LOOP
    IF to_regclass(t) IS NOT NULL THEN EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', t); END IF;
  END LOOP;
END $$;
-- PS-SEC-DB-063 lock-first: end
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
