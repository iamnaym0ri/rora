-- Rollback of PLATFORM-SWEEP migration 23 (the L2 prescreen queue).
--
-- It REFUSES while a prescreen is queued or claimed (work in flight: roll back the API and the worker first, which
-- stops new jobs, and let the queue drain). Finished rows (done, failed, skipped) are job bookkeeping: they hold an
-- object location and class, never content, nothing references them, and the provider answers they produced stay
-- in media_screening_results. They go with the table. Re-running refuses.
--
-- Concurrency (the PS-SEC-DB-721/063 rule): the table is locked ACCESS EXCLUSIVE before the guard reads, and held
-- until COMMIT, so an enqueue or claim in flight finishes first (the guard then sees it and refuses) or the lock
-- is not obtained within lock_timeout and nothing changes.

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.media_prescreen_jobs IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.media_prescreen_jobs WHERE status IN ('queued', 'claimed')) THEN
    RAISE EXCEPTION 'migration 23 rollback: prescreens are queued or running; roll back the API and the worker first and let them finish';
  END IF;
END
$$;

DROP FUNCTION public.finish_media_prescreen_v1(bigint, text, text, text);
DROP FUNCTION public.claim_media_prescreen_v1(text, integer, text[]);
DROP FUNCTION public.enqueue_media_prescreen_v1(bigint, text, text, text, text, text, text, timestamptz);
DROP TABLE public.media_prescreen_jobs;

COMMIT;
