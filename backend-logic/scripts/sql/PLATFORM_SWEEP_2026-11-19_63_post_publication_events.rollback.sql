-- Release 2.2.19k (owner brief H2, client contract S5), migration 63: an event when a post's screening finishes (rollback).
--
-- Removes the two triggers on moderation_subject_state, the five functions and the outbox: exactly what migration 63
-- created; moderation_subject_state and its rows are unchanged. Undelivered rows go with the outbox: each was a doorbell
-- (the app refetches on the next open or pull-to-refresh), never a decision. The API need not be rolled back first: its
-- drainer reads a missing schema object as "not installed" and backs off quietly (postPublicationEvents.js).
-- Lock-first (the PS-SEC-DB-063 rule): moderation_subject_state and then the outbox, in the order a moderation write
-- takes them, held until COMMIT; or the locks are not obtained within lock_timeout and nothing changes. DROP TRIGGER
-- needs ACCESS EXCLUSIVE on moderation_subject_state (measured on PostgreSQL 17), so it is taken at once rather than
-- upgraded later: moderation reads and writes wait for the few milliseconds the drops take, at most lock_timeout.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m63r$ BEGIN
  IF to_regclass('public.post_publication_events') IS NULL THEN RAISE EXCEPTION 'm63_rollback_precondition: migration 63 is not installed'; END IF;
END $m63r$;
LOCK TABLE public.moderation_subject_state IN ACCESS EXCLUSIVE MODE;
LOCK TABLE public.post_publication_events IN ACCESS EXCLUSIVE MODE;
DROP TRIGGER post_publication_event_on_update ON public.moderation_subject_state;
DROP TRIGGER post_publication_event_on_insert ON public.moderation_subject_state;
DROP FUNCTION public.post_publication_event_record_v1();
DROP FUNCTION public.claim_post_publication_events_v1(text, integer, integer);
DROP FUNCTION public.complete_post_publication_events_v1(text, bigint[]);
DROP FUNCTION public.prune_post_publication_events_v1(integer);
DROP FUNCTION public.post_publication_state_v1(text, text);
DROP TABLE public.post_publication_events;
DO $m63r$ BEGIN
  IF to_regclass('public.post_publication_events') IS NOT NULL
     OR to_regprocedure('public.post_publication_state_v1(text,text)') IS NOT NULL
     OR to_regprocedure('public.post_publication_event_record_v1()') IS NOT NULL
     OR to_regprocedure('public.claim_post_publication_events_v1(text,integer,integer)') IS NOT NULL
     OR to_regprocedure('public.complete_post_publication_events_v1(text,bigint[])') IS NOT NULL
     OR to_regprocedure('public.prune_post_publication_events_v1(integer)') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.moderation_subject_state'::regclass
                  AND tgname IN ('post_publication_event_on_insert', 'post_publication_event_on_update')) THEN
    RAISE EXCEPTION 'm63_rollback_postcondition: still installed';
  END IF;
  RAISE NOTICE 'm63_rollback_ok';
END $m63r$;
COMMIT;
