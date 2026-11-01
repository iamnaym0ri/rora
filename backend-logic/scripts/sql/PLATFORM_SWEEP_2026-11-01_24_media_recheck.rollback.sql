-- Rollback of PLATFORM-SWEEP migration 24 (the rolling re-check of stored media).
--
-- It REFUSES while the switch is on, while a claim is in flight, once any object has been withheld (the object
-- fence's record stays), and once the switch has ever been used (the mode
-- log has a row). After first use, the off path is the switch itself: SELECT public.set_media_recheck_mode_v1('off',
-- '<reason>'); which keeps the log of the owner's approvals. Before first use, nothing has been checked: the
-- inventory rows are object locations only (no content, no outcome worth keeping) and go with the table. Matches
-- found by a re-check live in the child-safety records (migration 01), never here.
--
-- Concurrency (the PS-SEC-DB-721/063 rule): every table is locked ACCESS EXCLUSIVE before the guard reads, and held
-- until COMMIT, so a tick or switch in flight finishes first (the guard then sees it and refuses) or the lock is
-- not obtained within lock_timeout and nothing changes.

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.media_recheck_control, public.media_recheck_mode_log, public.media_recheck_items, public.media_object_withholds,
  public.media_object_withhold_events IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.media_recheck_control WHERE mode <> 'off') THEN
    RAISE EXCEPTION 'migration 24 rollback: the re-check is on; switch it off first (set_media_recheck_mode_v1(''off'', reason))';
  END IF;
  IF EXISTS (SELECT 1 FROM public.media_recheck_items WHERE claimed_at IS NOT NULL) THEN
    RAISE EXCEPTION 'migration 24 rollback: a re-check is in flight; roll back the API first and let it finish';
  END IF;
  IF EXISTS (SELECT 1 FROM public.media_object_withholds) OR EXISTS (SELECT 1 FROM public.media_object_withhold_events) THEN
    RAISE EXCEPTION 'migration 24 rollback: an object has been withheld; its record (and, while active, the fence) must stay';
  END IF;
  IF EXISTS (SELECT 1 FROM public.media_recheck_mode_log) THEN
    RAISE EXCEPTION 'migration 24 rollback: the switch has been used; keep its log and use set_media_recheck_mode_v1(''off'', reason) instead';
  END IF;
END
$$;

DROP FUNCTION public.media_recheck_status_v1();
DROP FUNCTION public.request_media_recheck_v1(text, text);
DROP FUNCTION public.release_media_withhold_v1(text, text, text);
DROP FUNCTION public.media_object_withholds_v1();
DROP FUNCTION public.finish_media_recheck_v1(text, text, text, integer, text, text);
DROP FUNCTION public.media_recheck_tick_v1(text[], text);
DROP FUNCTION public.set_media_recheck_mode_v1(text, text, integer, interval);
DROP TABLE public.media_object_withhold_events;
DROP FUNCTION public.media_object_withhold_events_append_only_v1();
DROP TABLE public.media_object_withholds;
DROP TABLE public.media_recheck_items;
DROP TABLE public.media_recheck_mode_log;
DROP TABLE public.media_recheck_control;

COMMIT;
