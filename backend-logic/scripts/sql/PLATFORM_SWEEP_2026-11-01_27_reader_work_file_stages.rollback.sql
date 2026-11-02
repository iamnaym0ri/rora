-- Rollback of PLATFORM-SWEEP 27 (R222-READER-RESOURCE-STAGE). Lock-first (the PS-SEC-DB-063 pattern). Run it only
-- AFTER the API is rolled back to a version without Reader work-file stages (R2.2.1, API e5fde932): that API has no
-- stage routes, so no new stage can appear meanwhile.
--
-- 1. Works already published keep their files: a consumed stage is an ordinary library Resource and is untouched.
-- 2. A stage that was never published (still 'reader.work_file' / 'staged', status 'active') is NOT known to the
--    older API as a managed row, so its library listing would show it to the Verse's managers once its check
--    cleared. Those rows are therefore retired the way their owner's Remove retires them: status 'deleted' (the
--    row is kept; the existing queue_deleted_resource_media_v1 trigger queues the byte removal) with
--    cleanupStatus 'pending'. This is the one non-preserving effect: only never-published picks lose their bytes,
--    and the draft that held one adds the file again (the older client uploads at Publish). Their count is
--    reported first. Rows of an account pending deletion are left to the account purge. Backup: the daily database
--    backup taken before the 2.2.2 grant (036) holds the rows as they were.
-- 3. The trigger and the function are removed.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.rora_posts, public.verse_resources IN SHARE ROW EXCLUSIVE MODE;
DO $rollback$
DECLARE
  retired integer;
BEGIN
  UPDATE public.verse_resources r
     SET status = 'deleted',
         deleted_at = coalesce(r.deleted_at, clock_timestamp()),
         metadata = r.metadata || '{"cleanupStatus": "pending"}'::jsonb,
         updated_at = clock_timestamp()
   WHERE r.metadata @> '{"authority": "reader.work_file", "bindingStatus": "staged"}'::jsonb
     AND r.status = 'active'
     AND NOT coalesce(public.account_is_hidden(r.created_by_user_id), false);
  GET DIAGNOSTICS retired = ROW_COUNT;
  RAISE NOTICE 'PS-SWEEP 27 rollback: % never-published Reader work-file stage(s) retired', retired;
END
$rollback$;
DROP TRIGGER IF EXISTS reader_work_file_stage_consume ON public.rora_posts;
DROP FUNCTION IF EXISTS public.reader_work_file_stage_consume_v1();
COMMIT;
