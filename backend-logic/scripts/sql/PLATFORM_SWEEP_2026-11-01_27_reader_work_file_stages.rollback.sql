-- Rollback of PLATFORM-SWEEP 27 (R222-READER-RESOURCE-STAGE). DATA-PRESERVING and lock-first (the PS-SEC-DB-063
-- pattern; iMac review of 79172fd4, R2 / PS-FUNC-DB-730: nothing a member picked is destroyed).
--
-- ORDER: run this BEFORE the API rollback, then roll the API back (R2.2.1, API e5fde932), then run 26's rollback.
-- An API without the 'reader.work_file' authority would list a cleared, never-published stage to the Verse's
-- managers, so every stage must be out of reach before such an API runs, and none may appear afterwards.
--
-- 1. Staging is closed: a new 'reader.work_file' row, or one moved back into a Verse, is refused
--    ('reader_work_file_stage_closed'). The 2.2.2 API still running answers its stage route with a retryable
--    error until the API rollback; nothing is stored.
-- 2. Every never-published stage (any status) is FENCED, not deleted: its verse_id becomes the negative of its
--    Verse and metadata.stageFence records the Verse. No Verse has a negative id, so no API route (any version:
--    every read is Verse-scoped), list, reference resolver or the public byte authority (it joins verses) can
--    reach it. The row, its private bytes, its storage stage, its admission and its media reference are left as
--    they are: no status change, no removal queued. An account pending deletion is skipped (the lifecycle filter
--    already hides its rows from every read; its purge erases them with the account). Re-applying 27 puts every
--    fenced stage back in its Verse and reopens staging (27, section 3).
-- 3. Works already published keep everything: consumed files are ordinary library Resources and are untouched.
--    A work still held for its files is decided once more from the current verdicts (released when every file
--    cleared, removed when one was refused); one still waiting stays held for a person (counted below).
-- 4. The consumption rule and the verdict coupling are removed. Two guards STAY until 27 is re-applied: the closing
--    guard (no new stage) and the release guard (reader_work_file_release_guard: no path makes a work published
--    under 2.2.2 readable before every file it claims has cleared), so a work still waiting stays held for a
--    person and that person can release it once its files cleared.
-- Counts are reported (NOTICE) before anything is dropped. No bytes, rows or admissions are deleted, so no
-- backup is needed for this step.
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.rora_posts, public.verse_resources, public.media_admissions, public.moderation_subject_state IN SHARE ROW EXCLUSIVE MODE;

CREATE OR REPLACE FUNCTION public.reader_work_file_stage_closed_v1() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NEW.metadata @> '{"authority": "reader.work_file"}'::jsonb AND NEW.verse_id > 0 THEN
    RAISE EXCEPTION 'reader_work_file_stage_closed' USING ERRCODE = 'P0001',
      HINT = 'Reader work-file staging is rolled back (migration 27 rollback); nothing was stored.';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.reader_work_file_stage_closed_v1() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.reader_work_file_stage_closed_v1() FROM anon, authenticated, service_role;
DROP TRIGGER IF EXISTS reader_work_file_stage_closed ON public.verse_resources;
CREATE TRIGGER reader_work_file_stage_closed BEFORE INSERT OR UPDATE OF verse_id ON public.verse_resources
  FOR EACH ROW EXECUTE FUNCTION public.reader_work_file_stage_closed_v1();

DO $rollback$
DECLARE
  fenced integer := 0;
  skipped integer := 0;
  released integer := 0;
  removed integer := 0;
  waiting integer := 0;
  w record;
  outcome text;
BEGIN
  UPDATE public.verse_resources r
     SET verse_id = -r.verse_id,
         metadata = r.metadata || jsonb_build_object('stageFence',
           jsonb_build_object('verseId', r.verse_id::text, 'fencedAt', to_jsonb(clock_timestamp()), 'by', 'migration 27 rollback')),
         updated_at = clock_timestamp()
   WHERE r.metadata @> '{"authority": "reader.work_file", "bindingStatus": "staged"}'::jsonb
     AND r.verse_id > 0
     AND NOT coalesce(public.account_is_hidden(r.created_by_user_id), false);
  GET DIAGNOSTICS fenced = ROW_COUNT;
  SELECT count(*) INTO skipped FROM public.verse_resources r
   WHERE r.metadata @> '{"authority": "reader.work_file", "bindingStatus": "staged"}'::jsonb AND r.verse_id > 0;

  IF to_regprocedure('public.reader_work_file_parent_v1(bigint)') IS NOT NULL THEN
    FOR w IN
      SELECT s.subject_id::bigint AS id FROM public.moderation_subject_state s
       WHERE s.subject_type = 'post' AND s.subject_id ~ '^[1-9][0-9]{0,18}$'
         AND s.metadata -> 'publicationGate' ->> 'holdReason' = 'awaiting_attached_file'
         AND s.visibility_state = 'soft_hidden'
       ORDER BY 1
    LOOP
      outcome := public.reader_work_file_parent_v1(w.id);
      IF outcome = 'released' THEN released := released + 1;
      ELSIF outcome = 'removed' THEN removed := removed + 1;
      ELSE waiting := waiting + 1;
      END IF;
    END LOOP;
  END IF;
  RAISE NOTICE 'PS-SWEEP 27 rollback: % never-published Reader work-file stage(s) fenced (bytes kept), % left to an account purge; held works: % released, % removed, % still waiting for a person',
    fenced, skipped, released, removed, waiting;
END
$rollback$;

DROP TRIGGER IF EXISTS rora_posts_reader_work_files ON public.rora_posts;
DROP TRIGGER IF EXISTS reader_work_file_verdict ON public.media_admissions;
DROP FUNCTION IF EXISTS public.reader_work_file_stage_consume_v1();
DROP FUNCTION IF EXISTS public.reader_work_file_verdict_v1();
DROP FUNCTION IF EXISTS public.reader_work_file_settle_v1(bigint);
DROP FUNCTION IF EXISTS public.reader_work_file_parent_v1(bigint);
COMMIT;
