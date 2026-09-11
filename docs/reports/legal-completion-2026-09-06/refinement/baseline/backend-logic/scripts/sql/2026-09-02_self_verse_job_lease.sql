-- =====================================================================
-- 2026-09-02 — Aesthetic + Self-Verse Data Pipeline Reconstruction,
--              Phase 6: Self-Verse feature job lease, backoff, dead-letter
-- =====================================================================
--
-- THE STATE THIS FIXES
--
-- The Self-Verse feature pipeline is enqueue-only in production. Live at the
-- time of writing:
--
--     self_verse_target_feature_jobs   2 rows, both 'pending',
--                                      oldest created 2026-07-09  (~54 days)
--     self_verse_target_features       0 rows
--     self_verse_media_clusters        0 rows
--
-- Post create/update enqueues correctly. Nothing drains the queue: the only
-- consumers are a manual CLI and a manager route with zero callers anywhere in
-- the repository, and none of the schedulers in server.js touch it.
--
-- Three durability defects sit underneath that, and they matter the moment a
-- drain DOES exist — shipping a consumer without fixing them would turn a
-- stalled queue into a silently lossy one:
--
--   1. NO STUCK-JOB RECLAIM. claimFeatureJobs only ever queries
--      status='pending'. A worker that dies between claim and complete leaves
--      the row at 'processing' with locked_at set, and nothing ever looks at it
--      again. There is no TTL reclaim anywhere in the codebase.
--
--   2. NO DEAD-LETTER. `attempts` is incremented on claim and NEVER READ. A job
--      that fails forever is retried forever, and nothing distinguishes
--      "transient" from "will never succeed".
--
--   3. NO BACKOFF. `available_at` exists and is honoured by the claim query,
--      but no failure path ever sets it, so a failing job is immediately
--      re-claimable.
--
-- WHAT THIS ARTIFACT CHANGES
--
-- The status CHECK constraint is widened to admit 'dead_letter'. That is a
-- deliberate, load-bearing change and the ONLY alteration to an existing
-- object: the live constraint is
--     CHECK (status = ANY (ARRAY['pending','processing','done','failed','skipped']))
-- so writing 'dead_letter' would be rejected at the database. The repository's
-- own history records this exact class of trap — a vocabulary widened in code
-- while a live CHECK still refused it — so the constraint is widened here
-- rather than discovered later by a failing write.
--
-- Everything else is additive: two functions and one index.
--
-- Apply:
--     psql "$DATABASE_URL" -f backend-logic/scripts/sql/2026-09-02_self_verse_job_lease.sql
--
-- Rollback: see the block at the foot of this file.
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- 1. Widen the status vocabulary
-- ---------------------------------------------------------------------
ALTER TABLE public.self_verse_target_feature_jobs
  DROP CONSTRAINT IF EXISTS self_verse_target_feature_jobs_status_chk;

ALTER TABLE public.self_verse_target_feature_jobs
  ADD CONSTRAINT self_verse_target_feature_jobs_status_chk
  CHECK (status = ANY (ARRAY[
    'pending'::text,
    'processing'::text,
    'done'::text,
    'failed'::text,
    'skipped'::text,
    'dead_letter'::text
  ]));

-- Finding wedged rows without scanning the queue.
CREATE INDEX IF NOT EXISTS self_verse_target_feature_jobs_lease_idx
  ON public.self_verse_target_feature_jobs (status, locked_at)
  WHERE status = 'processing';

-- ---------------------------------------------------------------------
-- 2. Lease reclaim
-- ---------------------------------------------------------------------
--
-- A claim is a LEASE, not a permanent transfer. A row still 'processing' after
-- the lease expires is presumed abandoned and returned to 'pending' so some
-- other worker can take it.
--
-- Reclaim does NOT reset `attempts`. A job that repeatedly wedges its worker is
-- exactly the kind that should eventually dead-letter rather than crash-loop a
-- consumer forever, and preserving the count is what makes that possible.
--
-- Returns the reclaimed ids so a caller can log precisely what it recovered.
CREATE OR REPLACE FUNCTION public.self_verse_reclaim_expired_jobs(
  p_lease_seconds integer DEFAULT 900,
  p_limit         integer DEFAULT 50
)
RETURNS TABLE (
  out_id       uuid,
  out_verse_id bigint,
  out_attempts integer,
  out_locked_by text
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  WITH expired AS (
    SELECT j.id
    FROM public.self_verse_target_feature_jobs j
    WHERE j.status = 'processing'
      AND j.locked_at IS NOT NULL
      AND j.locked_at < now() - make_interval(secs => greatest(60, coalesce(p_lease_seconds, 900)))
    ORDER BY j.locked_at ASC
    LIMIT greatest(1, least(coalesce(p_limit, 50), 500))
    FOR UPDATE SKIP LOCKED
  )
  UPDATE public.self_verse_target_feature_jobs AS t
     SET status       = 'pending',
         locked_at    = NULL,
         locked_by    = NULL,
         -- Reclaimed work waits a moment before being re-offered, so a worker
         -- crashing on one specific job cannot spin on it.
         available_at = now() + interval '30 seconds',
         last_error   = COALESCE(t.last_error, 'lease expired; reclaimed'),
         updated_at   = now()
    FROM expired e
   WHERE t.id = e.id
  RETURNING t.id, t.verse_id, t.attempts, e.id::text;
END;
$$;

-- ---------------------------------------------------------------------
-- 3. Failure with backoff, and dead-lettering at the attempt ceiling
-- ---------------------------------------------------------------------
--
-- One function so the decision "retry or give up" lives in exactly one place.
-- `attempts` is finally READ here — it was incremented on every claim and
-- never consulted, which is why nothing could ever stop retrying.
--
-- Backoff is exponential in the attempt count and capped, so a permanently
-- broken job degrades to occasional rather than constant.
CREATE OR REPLACE FUNCTION public.self_verse_fail_job(
  p_job_id       uuid,
  p_error        text,
  p_max_attempts integer DEFAULT 5,
  p_base_backoff_seconds integer DEFAULT 60
)
RETURNS TABLE (
  out_id       uuid,
  out_status   text,
  out_attempts integer,
  out_available_at timestamptz
)
LANGUAGE plpgsql
AS $$
DECLARE
  v_attempts integer;
  v_status   text;
  v_delay    integer;
BEGIN
  SELECT j.attempts INTO v_attempts
  FROM public.self_verse_target_feature_jobs j
  WHERE j.id = p_job_id;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_attempts >= greatest(1, coalesce(p_max_attempts, 5)) THEN
    v_status := 'dead_letter';
    v_delay := 0;
  ELSE
    v_status := 'pending';
    -- 60s, 120s, 240s, ... capped at one hour.
    v_delay := least(3600, greatest(1, coalesce(p_base_backoff_seconds, 60)) * power(2, greatest(0, v_attempts - 1))::integer);
  END IF;

  RETURN QUERY
  UPDATE public.self_verse_target_feature_jobs AS t
     SET status       = v_status,
         locked_at    = NULL,
         locked_by    = NULL,
         available_at = now() + make_interval(secs => v_delay),
         last_error   = left(coalesce(p_error, 'unspecified failure'), 2000),
         updated_at   = now()
   WHERE t.id = p_job_id
  RETURNING t.id, t.status, t.attempts, t.available_at;
END;
$$;

-- ---------------------------------------------------------------------
-- 4. Queue health, for the coverage metric
-- ---------------------------------------------------------------------
--
-- `oldest_pending_age_seconds` is the number that would have surfaced this
-- entire problem: the queue's oldest pending job is ~54 days old, which no
-- count-based check would have flagged as unusual.
CREATE OR REPLACE FUNCTION public.self_verse_job_health(
  p_verse_id bigint DEFAULT NULL
)
RETURNS TABLE (
  status                     text,
  job_count                  bigint,
  oldest_created_at          timestamptz,
  oldest_pending_age_seconds double precision
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    j.status,
    count(*)::bigint,
    min(j.created_at),
    CASE WHEN j.status = 'pending'
      THEN extract(epoch FROM (now() - min(j.created_at)))::double precision
      ELSE NULL
    END
  FROM public.self_verse_target_feature_jobs j
  WHERE (p_verse_id IS NULL OR j.verse_id = p_verse_id)
  GROUP BY j.status;
$$;

-- ---------------------------------------------------------------------
-- 5. Exposure posture
-- ---------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.self_verse_reclaim_expired_jobs(integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.self_verse_fail_job(uuid, text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.self_verse_job_health(bigint) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.self_verse_reclaim_expired_jobs(integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.self_verse_fail_job(uuid, text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.self_verse_job_health(bigint) TO service_role;

COMMIT;

-- =====================================================================
-- ROLLBACK
-- =====================================================================
-- The CHECK widening is the only change to an existing object. Reverting it
-- requires that no row is sitting in 'dead_letter', because the narrower
-- constraint would refuse to validate — so the rollback moves those rows back
-- to 'failed' first, which is where they would have been under the old
-- vocabulary.
--
-- BEGIN;
--   DROP FUNCTION IF EXISTS public.self_verse_job_health(bigint);
--   DROP FUNCTION IF EXISTS public.self_verse_fail_job(uuid, text, integer, integer);
--   DROP FUNCTION IF EXISTS public.self_verse_reclaim_expired_jobs(integer, integer);
--   DROP INDEX IF EXISTS public.self_verse_target_feature_jobs_lease_idx;
--
--   UPDATE public.self_verse_target_feature_jobs
--      SET status = 'failed'
--    WHERE status = 'dead_letter';
--
--   ALTER TABLE public.self_verse_target_feature_jobs
--     DROP CONSTRAINT IF EXISTS self_verse_target_feature_jobs_status_chk;
--   ALTER TABLE public.self_verse_target_feature_jobs
--     ADD CONSTRAINT self_verse_target_feature_jobs_status_chk
--     CHECK (status = ANY (ARRAY['pending','processing','done','failed','skipped']));
-- COMMIT;
-- =====================================================================
