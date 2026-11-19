-- Release 2.2.19k (owner brief P1–P4), migration 61: pinned profile Verse posts (rollback).
--
-- Removes exactly what 61 added: the two profile_verse_pin_drop triggers (on verses and profile_verse_publications),
-- the pins table with its guard trigger, and the five functions. The pins themselves are lost (a profile shows its
-- Verse posts newest first again). The 2.2.19k API reads pins fail-soft (a profile then shows no pins) but its pin and
-- unpin routes answer 500 without the functions, so roll the API back first. No other table, row or grant changes.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m61r$ BEGIN
  IF to_regclass('public.profile_verse_pins') IS NULL THEN RAISE EXCEPTION 'm61_rollback_precondition: migration 61 is not installed'; END IF;
END $m61r$;
DROP TRIGGER profile_verse_pin_drop ON public.verses;
DROP TRIGGER profile_verse_pin_drop ON public.profile_verse_publications;
DROP FUNCTION public.pin_profile_verse_v1(bigint, integer);
DROP FUNCTION public.unpin_profile_verse_v1(bigint, integer);
DROP FUNCTION public.profile_verse_pins_v1(bigint);
DROP TABLE public.profile_verse_pins;
DROP FUNCTION public.profile_verse_pin_guard();
DROP FUNCTION public.drop_profile_verse_pin_v1();
DO $m61r$ BEGIN
  IF to_regclass('public.profile_verse_pins') IS NOT NULL
     OR to_regprocedure('public.pin_profile_verse_v1(bigint,integer)') IS NOT NULL
     OR to_regprocedure('public.unpin_profile_verse_v1(bigint,integer)') IS NOT NULL
     OR to_regprocedure('public.profile_verse_pins_v1(bigint)') IS NOT NULL
     OR to_regprocedure('public.profile_verse_pin_guard()') IS NOT NULL
     OR to_regprocedure('public.drop_profile_verse_pin_v1()') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('profile_verse_pin_guard', 'profile_verse_pin_drop')) THEN
    RAISE EXCEPTION 'm61_rollback_postcondition: still installed';
  END IF;
  RAISE NOTICE 'm61_rollback_ok';
END $m61r$;
COMMIT;
