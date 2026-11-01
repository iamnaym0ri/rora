-- Rollback for PLATFORM_SWEEP_2026-10-29_06_takedown_requests.sql. Data-preserving:
-- refuses while any notice, removal run, hash or work item is recorded (each is a legal record;
-- export it under the owner's decision first). On empty tables it drops them.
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
  FOREACH t IN ARRAY ARRAY['public.takedown_requests', 'public.takedown_removal_runs', 'public.takedown_removal_work', 'public.takedown_removal_hashes'] LOOP
    IF to_regclass(t) IS NOT NULL THEN EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', t); END IF;
  END LOOP;
END $$;
-- PS-SEC-DB-063 lock-first: end
DO $$
BEGIN
  IF to_regclass('public.takedown_requests') IS NOT NULL AND EXISTS (SELECT 1 FROM public.takedown_requests) THEN
    RAISE EXCEPTION 'takedown_requests_not_empty: keep the records; roll back the code only';
  END IF;
  IF to_regclass('public.takedown_removal_runs') IS NOT NULL AND EXISTS (SELECT 1 FROM public.takedown_removal_runs) THEN
    RAISE EXCEPTION 'takedown_removal_runs_not_empty: keep the records; roll back the code only';
  END IF;
  IF (to_regclass('public.takedown_removal_work') IS NOT NULL AND EXISTS (SELECT 1 FROM public.takedown_removal_work))
     OR (to_regclass('public.takedown_removal_hashes') IS NOT NULL AND EXISTS (SELECT 1 FROM public.takedown_removal_hashes)) THEN
    RAISE EXCEPTION 'takedown_removal_work_not_empty: keep the records; roll back the code only';
  END IF;
END $$;
DROP FUNCTION IF EXISTS public.record_takedown_removal_v1(text, uuid, boolean, jsonb, text);
DROP FUNCTION IF EXISTS public.record_takedown_removal_v1(text, uuid, jsonb, jsonb, text);
DROP FUNCTION IF EXISTS public.plan_takedown_removal_v1(text, text[], jsonb);
DROP TABLE IF EXISTS public.takedown_removal_work;
DROP TABLE IF EXISTS public.takedown_removal_hashes;
DROP FUNCTION IF EXISTS public.takedown_removal_work_guard_v1();
DROP TABLE IF EXISTS public.takedown_removal_runs;
DROP FUNCTION IF EXISTS public.takedown_removal_runs_append_only_v1();
DROP TABLE IF EXISTS public.takedown_requests;
-- The copy-lookup indexes hold no data of their own.
DROP INDEX IF EXISTS public.media_upload_stages_sha256_object_idx;
DROP INDEX IF EXISTS public.channel_hub_message_attachments_sha256_idx;
DROP FUNCTION IF EXISTS public.takedown_requests_clock_v1();
COMMIT;
