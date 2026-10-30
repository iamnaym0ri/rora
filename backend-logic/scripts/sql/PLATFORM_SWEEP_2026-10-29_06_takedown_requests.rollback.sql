-- Rollback for PLATFORM_SWEEP_2026-10-29_06_takedown_requests.sql. Data-preserving:
-- refuses while any notice, removal run, hash or work item is recorded (each is a legal record;
-- export it under the owner's decision first). On empty tables it drops them.
BEGIN;
SET LOCAL lock_timeout = '5s';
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
