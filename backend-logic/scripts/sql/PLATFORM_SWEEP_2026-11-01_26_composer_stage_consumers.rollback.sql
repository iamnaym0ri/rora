-- Rollback of PLATFORM-SWEEP 26 (PS-FUNC-API-728). Data-preserving and lock-first (the PS-SEC-DB-063 pattern):
-- run it only after the API is rolled back to a version without composer stages (R2.2.1, API e5fde932), because
-- without 26 a stage can be consumed twice under a race. It removes the two triggers and the function, then drops
-- the table ONLY if it is empty; if any consumption is recorded the table is kept (the record stays, the guard is
-- off) and that is reported. Taking the parent and table locks first means no consumption can be in flight
-- between the emptiness check and the drop.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.rora_posts, public.verse_chat_messages IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.composer_stage_consumers IN ACCESS EXCLUSIVE MODE;
DROP TRIGGER IF EXISTS composer_stage_single_parent ON public.rora_posts;
DROP TRIGGER IF EXISTS composer_stage_single_parent ON public.verse_chat_messages;
DROP FUNCTION IF EXISTS public.composer_stage_single_parent_v1();
DO $rollback$
BEGIN
  IF EXISTS (SELECT 1 FROM public.composer_stage_consumers) THEN
    RAISE NOTICE 'PS-SWEEP 26 rollback: composer_stage_consumers holds rows; the table is kept (guard removed)';
  ELSE
    DROP TABLE public.composer_stage_consumers;
  END IF;
END
$rollback$;
COMMIT;
