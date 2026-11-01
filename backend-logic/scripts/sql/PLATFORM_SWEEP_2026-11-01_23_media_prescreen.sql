-- PLATFORM-SWEEP migration 23 (release 2.2; CS6-PRESEND-1 part B, PS-SAFE-API-912 CS-6 item 1; contract
-- cs6-presend-2026-11-01.1 partB_prescreen).
--
-- Why: the owner's CS-6 item 1 asks that both checks start when a file is attached. L1 already runs when a stage
-- is stored. L2 (nudity screening) runs in the media worker only after Send, on the subject. Its provider answers
-- are already kept per owner by content for 30 days (media_screening_results, MEDIA_SAFETY 11), so screening a
-- stored stage's bytes for its owner BEFORE Send lets the subject's own screening reuse the answer at once.
--
-- What it does, in one transaction (additive; nothing existing changes):
--   1. media_prescreen_jobs: one row per (owner, sha256) of a stored, L1-cleared stage (Main DM / Look Into message
--      stages and Channel Hub stages). It holds the object's location and class, never content. Showcase is not a
--      surface: a Work image is a held verse_resource whose own L2 admission is queued when it is selected.
--   2. enqueue_media_prescreen_v1 (service_role): validates and inserts; a second stage of the same bytes for the same
--      owner is 'duplicate' (one prescreen per owner and content).
--   3. claim_media_prescreen_v1 (rora_media_worker, service_role): skips rows whose stage expired, re-queues a stale
--      claim (up to 3 attempts, then failed), prunes finished rows after 7 days, and claims queued rows of the asked
--      classes with SKIP LOCKED. The worker calls it only when its lane has no real work (lowest priority).
--   4. finish_media_prescreen_v1 (rora_media_worker, service_role): only the claiming worker can record the end.
--   The worker stores the provider answer in media_screening_results through its existing store; it DECIDES
--   NOTHING: no admission, subject, moderation state, release, hold or notice is read or written here.
--
-- Sensitivity: low-to-moderate (a new operational table keyed by owner; no content, no grant change on existing
-- objects). Pre-approved class (owner A3).
-- Locks: CREATE only. No backfill.
-- Deletion: PURGE by owner_user_id in roraArch/contracts/accountDeletion.js (same release).
-- Rollback: PLATFORM_SWEEP_2026-11-01_23_media_prescreen.rollback.sql (lock-first; refuses while a job is queued or
-- claimed; finished rows are job bookkeeping with no user content and go with the table).
-- Proof: tests/mediaPrescreen.pgproof.mjs (disposable postgres:17).

BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('public.media_prescreen_jobs') IS NOT NULL THEN
    RAISE EXCEPTION 'migration 23: media_prescreen_jobs already exists (already applied?)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rora_media_worker') THEN
    RAISE EXCEPTION 'migration 23: role rora_media_worker is missing';
  END IF;
END
$$;

CREATE TABLE public.media_prescreen_jobs (
  id bigserial PRIMARY KEY,
  owner_user_id bigint NOT NULL,
  sha256 text NOT NULL CONSTRAINT media_prescreen_jobs_sha256_check CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  bucket text NOT NULL CONSTRAINT media_prescreen_jobs_bucket_check CHECK (length(bucket) BETWEEN 1 AND 120),
  object_key text NOT NULL CONSTRAINT media_prescreen_jobs_object_key_check CHECK (length(object_key) BETWEEN 1 AND 1024),
  mime_type text NOT NULL CONSTRAINT media_prescreen_jobs_mime_check CHECK (length(mime_type) BETWEEN 3 AND 128),
  media_class text NOT NULL CONSTRAINT media_prescreen_jobs_class_check CHECK (media_class IN ('image', 'animated_image', 'video')),
  surface text NOT NULL CONSTRAINT media_prescreen_jobs_surface_check CHECK (surface IN ('message_stage', 'channel_hub')),
  status text NOT NULL DEFAULT 'queued'
    CONSTRAINT media_prescreen_jobs_status_check CHECK (status IN ('queued', 'claimed', 'done', 'failed', 'skipped')),
  attempts integer NOT NULL DEFAULT 0 CONSTRAINT media_prescreen_jobs_attempts_check CHECK (attempts BETWEEN 0 AND 10),
  available_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  stage_expires_at timestamptz NOT NULL,
  claimed_at timestamptz,
  claimed_by text CONSTRAINT media_prescreen_jobs_claimed_by_check CHECK (claimed_by IS NULL OR length(claimed_by) <= 120),
  finished_at timestamptz,
  outcome text CONSTRAINT media_prescreen_jobs_outcome_check CHECK (outcome IS NULL OR outcome ~ '^[a-z_]{1,40}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT media_prescreen_jobs_owner_sha_key UNIQUE (owner_user_id, sha256),
  CONSTRAINT media_prescreen_jobs_claim_shape CHECK ((status = 'claimed') = (claimed_at IS NOT NULL AND claimed_by IS NOT NULL)),
  CONSTRAINT media_prescreen_jobs_finish_shape CHECK ((status IN ('done', 'failed', 'skipped')) = (finished_at IS NOT NULL))
);
CREATE INDEX media_prescreen_jobs_queue ON public.media_prescreen_jobs (available_at, id) WHERE status = 'queued';
CREATE INDEX media_prescreen_jobs_claimed ON public.media_prescreen_jobs (claimed_at) WHERE status = 'claimed';
CREATE INDEX media_prescreen_jobs_finished ON public.media_prescreen_jobs (finished_at) WHERE finished_at IS NOT NULL;
CREATE INDEX media_prescreen_jobs_owner ON public.media_prescreen_jobs (owner_user_id);
COMMENT ON TABLE public.media_prescreen_jobs IS
  'PLATFORM-SWEEP 23 (CS-6 item 1): L2 prescreen of a stored, L1-cleared stage, one per (owner, sha256). Location and class only, never content. The worker stores the provider answer in media_screening_results and decides nothing.';

ALTER TABLE public.media_prescreen_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_prescreen_jobs FROM PUBLIC, anon, authenticated;
-- Reads only (status, the account purge); every write goes through the three functions below.
GRANT SELECT, DELETE ON TABLE public.media_prescreen_jobs TO service_role;
REVOKE ALL ON SEQUENCE public.media_prescreen_jobs_id_seq FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.enqueue_media_prescreen_v1(p_owner bigint, p_sha256 text, p_bucket text, p_object_key text,
  p_mime text, p_class text, p_surface text, p_stage_expires_at timestamptz)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_id bigint;
BEGIN
  IF p_owner IS NULL OR p_owner <= 0 OR p_sha256 IS NULL OR p_sha256 !~ '^[0-9a-f]{64}$'
     OR coalesce(p_bucket, '') = '' OR coalesce(p_object_key, '') = '' OR coalesce(p_mime, '') = ''
     OR p_class IS NULL OR p_class NOT IN ('image', 'animated_image', 'video')
     OR p_surface IS NULL OR p_surface NOT IN ('message_stage', 'channel_hub')
     OR p_stage_expires_at IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_prescreen_invalid';
  END IF;
  IF p_stage_expires_at <= clock_timestamp() THEN
    RETURN 'skipped';
  END IF;
  INSERT INTO public.media_prescreen_jobs (owner_user_id, sha256, bucket, object_key, mime_type, media_class, surface, stage_expires_at)
  VALUES (p_owner, p_sha256, p_bucket, p_object_key, p_mime, p_class, p_surface, p_stage_expires_at)
  ON CONFLICT ON CONSTRAINT media_prescreen_jobs_owner_sha_key DO NOTHING
  RETURNING id INTO v_id;
  RETURN CASE WHEN v_id IS NULL THEN 'duplicate' ELSE 'queued' END;
END
$function$;

CREATE FUNCTION public.claim_media_prescreen_v1(p_worker text, p_limit integer, p_classes text[] DEFAULT NULL)
 RETURNS SETOF jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_now timestamptz := clock_timestamp();
BEGIN
  IF coalesce(p_worker, '') = '' OR length(p_worker) > 120 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_prescreen_worker_invalid';
  END IF;
  -- A stage that expired before its prescreen ran: nothing to screen.
  UPDATE public.media_prescreen_jobs SET status = 'skipped', outcome = 'stage_expired', finished_at = v_now,
         claimed_at = NULL, claimed_by = NULL
   WHERE id IN (SELECT id FROM public.media_prescreen_jobs
                 WHERE status IN ('queued', 'claimed') AND stage_expires_at <= v_now
                 ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED);
  -- A claim that a worker never finished (restart): queued again, or failed after 3 attempts.
  UPDATE public.media_prescreen_jobs
     SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'queued' END,
         outcome = CASE WHEN attempts >= 3 THEN 'claim_abandoned' ELSE outcome END,
         finished_at = CASE WHEN attempts >= 3 THEN v_now ELSE NULL END,
         available_at = v_now, claimed_at = NULL, claimed_by = NULL
   WHERE id IN (SELECT id FROM public.media_prescreen_jobs
                 WHERE status = 'claimed' AND claimed_at < v_now - interval '10 minutes'
                 ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED);
  -- Finished bookkeeping is kept 7 days.
  DELETE FROM public.media_prescreen_jobs
   WHERE id IN (SELECT id FROM public.media_prescreen_jobs
                 WHERE finished_at IS NOT NULL AND finished_at < v_now - interval '7 days'
                 ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED);
  RETURN QUERY
  WITH picked AS (
    SELECT j.id FROM public.media_prescreen_jobs j
     WHERE j.status = 'queued' AND j.available_at <= v_now AND j.stage_expires_at > v_now
       AND (p_classes IS NULL OR j.media_class = ANY (p_classes))
     ORDER BY j.available_at, j.id
     LIMIT greatest(1, least(coalesce(p_limit, 1), 20))
     FOR UPDATE SKIP LOCKED
  ), claimed AS (
    UPDATE public.media_prescreen_jobs j
       SET status = 'claimed', claimed_at = v_now, claimed_by = p_worker, attempts = j.attempts + 1
      FROM picked WHERE j.id = picked.id
    RETURNING j.*
  )
  SELECT jsonb_build_object('jobId', c.id, 'ownerUserId', c.owner_user_id, 'sha256', c.sha256, 'bucket', c.bucket,
           'objectKey', c.object_key, 'mime', c.mime_type, 'class', c.media_class, 'surface', c.surface,
           'attempt', c.attempts, 'createdAt', c.created_at)
    FROM claimed c ORDER BY c.id;
END
$function$;

CREATE FUNCTION public.finish_media_prescreen_v1(p_id bigint, p_worker text, p_status text, p_outcome text)
 RETURNS text LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE v_id bigint;
BEGIN
  IF p_status IS NULL OR p_status NOT IN ('done', 'failed', 'skipped')
     OR (p_outcome IS NOT NULL AND p_outcome !~ '^[a-z_]{1,40}$') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_prescreen_finish_invalid';
  END IF;
  UPDATE public.media_prescreen_jobs SET status = p_status, outcome = p_outcome, finished_at = clock_timestamp(),
         claimed_at = NULL, claimed_by = NULL
   WHERE id = p_id AND status = 'claimed' AND claimed_by = p_worker
  RETURNING id INTO v_id;
  RETURN CASE WHEN v_id IS NULL THEN 'stale' ELSE 'recorded' END;
END
$function$;

REVOKE ALL ON FUNCTION public.enqueue_media_prescreen_v1(bigint, text, text, text, text, text, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_media_prescreen_v1(text, integer, text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.finish_media_prescreen_v1(bigint, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_media_prescreen_v1(bigint, text, text, text, text, text, text, timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_media_prescreen_v1(text, integer, text[]) TO rora_media_worker, service_role;
GRANT EXECUTE ON FUNCTION public.finish_media_prescreen_v1(bigint, text, text, text) TO rora_media_worker, service_role;

COMMIT;
