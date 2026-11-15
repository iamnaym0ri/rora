-- Release 2.2.19e (owner brief B3), migration 57: a discarded Verse gives its address back (rollback).
--
-- Removes release_verse_address_v1. The API then cannot free an address again (a failed creation still discards its
-- Verse, and the address stays held, as before 2.2.19e); roll the API back to 2a46aab1 first. Addresses already
-- released stay released: those rows are discarded, and nothing is deleted or rewritten by the rollback.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m57r$ BEGIN
  IF to_regprocedure('public.release_verse_address_v1(bigint)') IS NULL THEN RAISE EXCEPTION 'm57_rollback_precondition: migration 57 is not installed'; END IF;
END $m57r$;
DROP FUNCTION public.release_verse_address_v1(bigint);
DO $m57r$ BEGIN
  IF to_regprocedure('public.release_verse_address_v1(bigint)') IS NOT NULL THEN RAISE EXCEPTION 'm57_rollback_postcondition: still installed'; END IF;
  RAISE NOTICE 'm57_rollback_ok';
END $m57r$;
COMMIT;
