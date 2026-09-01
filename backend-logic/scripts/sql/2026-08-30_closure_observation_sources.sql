-- ════════════════════════════════════════════════════════════════════════════
-- RORA ADMIN CONTROL PLANE — FINAL CLOSURE
-- Durable evidence for the three observation sources Phase 3 left declared.
-- ════════════════════════════════════════════════════════════════════════════
--
-- Phase 3 declared 38 observation sources and implemented 35, leaving three
-- honest gaps:
--
--     frontend.main       : frontend.error_stream
--     worker.retention_jobs : retention.logs
--     worker.embed        : embed.worker_heartbeat
--
-- All three had the same cause: the thing to be observed writes to a LOGGER and
-- nothing else, so there was nothing durable for a collector to read. §15 asks
-- for every declared source to be implemented or explicitly unsupported, and a
-- log line is neither.
--
-- Two tables, and the split is deliberate. A process RUN and a client ERROR are
-- different shapes of evidence — a run is a bounded episode with an outcome and
-- a duration; an error is an unbounded stream that must be folded into counts
-- before it is stored at all — and forcing them together would make both worse.
--
-- ─── §14's RULE FOR THE WORKER HEARTBEAT, ENCODED IN THE SCHEMA ─────────────
--
-- "A healthy heartbeat means the worker process RAN, not that all jobs
-- succeeded. Keep job success/error evidence separately."
--
-- So `platform_process_runs` records that a pass happened and how it ended, and
-- says NOTHING about the individual jobs inside it. Job outcomes stay where
-- they already are, in `verse_embedding_jobs.status`, and the two are read as
-- two different observations of two different facts.
--
-- ROLLBACK
--   DROP TABLE IF EXISTS public.platform_client_errors;
--   DROP TABLE IF EXISTS public.platform_process_runs;

-- ════════════════════════════════════════════════════════════════════════════
-- 1. Process runs — "this out-of-band process ran, and here is how it ended"
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.platform_process_runs (
  process_key     text NOT NULL,
  -- Caller-supplied and part of the key, so a retried report is idempotent
  -- rather than a second unit of evidence. The same discipline
  -- `platform_heartbeats` uses for its slots.
  run_id          text NOT NULL,
  started_at      timestamptz NOT NULL DEFAULT now(),
  finished_at     timestamptz,
  outcome         text NOT NULL DEFAULT 'running'
    CHECK (outcome IN ('running', 'succeeded', 'failed')),
  duration_ms     integer CHECK (duration_ms IS NULL OR duration_ms >= 0),
  -- §14 asks for rows affected "where safe". NULL means the process did not
  -- report one, which is different from zero and must stay different.
  rows_affected   integer CHECK (rows_affected IS NULL OR rows_affected >= 0),
  -- What the process EXPECTS its own cadence to be. Without it a collector
  -- cannot tell a job that runs weekly and is 2 days idle (healthy) from one
  -- that runs every 5 minutes and is 2 days idle (dead).
  cadence_seconds integer CHECK (cadence_seconds IS NULL OR cadence_seconds > 0),
  -- Bounded operational detail. Never user content: the writers are the
  -- backend's own schedulers and the embed worker, and both report counts and
  -- error classes only.
  detail          jsonb NOT NULL DEFAULT '{}'::jsonb,
  release_id      text,
  retain_until    timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (process_key, run_id),
  -- A run that claims to have finished must say when. Without this, a writer
  -- that crashed between setting the outcome and setting the timestamp would
  -- leave a row that reads as an instantaneous success.
  CONSTRAINT platform_process_runs_finish_shape CHECK (
    outcome = 'running' OR finished_at IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS platform_process_runs_recent_idx
  ON public.platform_process_runs (process_key, started_at DESC);
-- The collector's real question is "when did this last SUCCEED", which is a
-- different row from "when did this last run" and deserves its own index.
CREATE INDEX IF NOT EXISTS platform_process_runs_success_idx
  ON public.platform_process_runs (process_key, finished_at DESC)
  WHERE outcome = 'succeeded';

-- ════════════════════════════════════════════════════════════════════════════
-- 2. Client errors — folded to counts before storage, never raw events
-- ════════════════════════════════════════════════════════════════════════════
--
-- §14 is explicit about what must never arrive here: private user content,
-- tokens, cookies, credentials, Verse internals. The schema enforces the shape
-- that makes those hard to send by accident — there is no `payload`, no
-- `context`, no free-form object, and `message` is a bounded sanitized string
-- the intake truncates and strips before it is ever seen.
--
-- Stored as an AGGREGATE keyed by (fingerprint, release, surface): one row per
-- distinct error per release, with a count and a first/last seen. An unbounded
-- event table would make a single bad deploy write a million rows and turn an
-- operational aid into an outage of its own.

CREATE TABLE IF NOT EXISTS public.platform_client_errors (
  fingerprint   text NOT NULL,
  release_id    text NOT NULL DEFAULT 'unknown',
  surface       text NOT NULL,
  error_class   text NOT NULL,
  message       text NOT NULL CHECK (length(message) <= 500),
  occurrences   integer NOT NULL DEFAULT 1 CHECK (occurrences > 0),
  first_seen_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at  timestamptz NOT NULL DEFAULT now(),
  retain_until  timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  PRIMARY KEY (fingerprint, release_id, surface)
);

CREATE INDEX IF NOT EXISTS platform_client_errors_recent_idx
  ON public.platform_client_errors (last_seen_at DESC);

-- ════════════════════════════════════════════════════════════════════════════
-- 3. Closure — service-only, exactly as every operational plane before them
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.platform_process_runs  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_client_errors ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.platform_process_runs  FROM anon, authenticated;
REVOKE ALL ON public.platform_client_errors FROM anon, authenticated;

-- The embed worker connects as `service_role`, so it needs the write. Nothing
-- else does: the client error intake is an authenticated backend route, and the
-- browser never reaches PostgREST.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_process_runs  TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_client_errors TO service_role;

COMMENT ON TABLE public.platform_process_runs IS
  'Durable evidence that an out-of-band process ran and how it ended. Closes the Phase 3 gaps retention.logs and embed.worker_heartbeat. A succeeded run means THE PROCESS RAN, never that every job inside it succeeded — job outcomes live in verse_embedding_jobs.';

COMMENT ON TABLE public.platform_client_errors IS
  'Bounded, aggregated frontend error evidence. Closes the Phase 3 gap frontend.error_stream. Contains no user content, no tokens, no cookies and no Verse internals by construction: the intake accepts only a fingerprint, a surface, an error class and a sanitized bounded message.';

-- ════════════════════════════════════════════════════════════════════════════
-- 4. ACL tidy-up on the three Phase 1 tables, before the final dump
-- ════════════════════════════════════════════════════════════════════════════
--
-- The closure's database inventory found 42 residual `anon` / `authenticated`
-- grants on three tables:
--
--     privileged_accounts · privilege_audit_log · privileged_ops_runs
--
-- None is REACHABLE. All three have RLS enabled with zero policies, so the
-- grants confer nothing: PostgREST authenticates as `anon` or `authenticated`
-- and RLS refuses every row. That is why the hardening pass's exposure count is
-- still zero, and why this is a tidy-up rather than a fix.
--
-- It is worth doing anyway, and doing NOW rather than after the cutover:
--
--   1. Every table Phase 4, Phase 5 and this closure added revokes these
--      explicitly. Three tables carrying the default grant make the ACL
--      inconsistent, and an inconsistent ACL is one somebody has to reason
--      about at 3am.
--   2. A grant that is safe only because a policy is absent is one `CREATE
--      POLICY` away from being live. Defence in depth means not relying on the
--      absence of something.
--   3. The next step in this program is a database DUMP and a restore into
--      self-hosted Supabase. Whatever the ACL says at dump time is what the new
--      deployment inherits — this is the last moment it is free to fix.
--
-- Safe: the backend connects as `service_role`, which is untouched, and the
-- browser never issues a PostgREST request against these tables.

REVOKE ALL ON public.privileged_accounts  FROM anon, authenticated;
REVOKE ALL ON public.privilege_audit_log  FROM anon, authenticated;
REVOKE ALL ON public.privileged_ops_runs  FROM anon, authenticated;
