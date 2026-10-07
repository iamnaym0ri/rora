-- Media safety 11: provider answers and in-flight video operations (contract §3.8).
--
--   media_screening_results, primary key
--     (sha256, capability, provider, model, rendition_version, owner_user_id)
--   * A Google Video Intelligence operation name is stored the moment it is
--     returned, so a restarted worker resumes polling instead of submitting a
--     second billable operation (embed-worker/screening_store.py, PgScreeningStore).
--   * Raw signals only for complete answers: CHECK (signals IS NULL OR status = 'completed').
--   * Reuse is per owner by construction (owner_user_id is in the key: no
--     cross-user existence or timing oracle) and only for `completed` rows;
--     the worker recomputes the decision under the current mapping and limits
--     reuse to 30 days.
--   * status: pending | completed | failed.
--
-- Access: RLS on, no policy for API roles; service_role SELECT/INSERT/UPDATE
-- (the worker connects as the table owner today; migration 14's
-- rora_media_worker gets its own grant and policy).
-- Rollback: MEDIA_SAFETY_2026-10-06_11_screening_results.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_11_screening_results.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.media_screening_results (
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  capability text NOT NULL CHECK (capability IN ('suitability.image','suitability.video','child_safety.known_image',
    'child_safety.known_video','child_safety.priority')),
  provider text NOT NULL CHECK (length(provider) BETWEEN 1 AND 80),
  model text NOT NULL CHECK (length(model) BETWEEN 1 AND 120),
  rendition_version text NOT NULL CHECK (length(rendition_version) BETWEEN 1 AND 80),
  owner_user_id bigint NOT NULL,
  status text NOT NULL CHECK (status IN ('pending','completed','failed')),
  operation_name text CHECK (operation_name IS NULL OR length(operation_name) <= 512),
  signals jsonb,
  coverage jsonb,
  submitted_at timestamptz,
  completed_at timestamptz,
  error jsonb,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT media_screening_results_pkey PRIMARY KEY (sha256, capability, provider, model, rendition_version, owner_user_id),
  CONSTRAINT media_screening_results_signals_complete CHECK (signals IS NULL OR status = 'completed'),
  CONSTRAINT media_screening_results_completed_has_time CHECK (status <> 'completed' OR completed_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS media_screening_results_pending_idx ON public.media_screening_results (submitted_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS media_screening_results_owner_idx ON public.media_screening_results (owner_user_id);

CREATE OR REPLACE FUNCTION public.media_screening_results_touch_v1()
 RETURNS trigger LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $$ BEGIN NEW.updated_at := clock_timestamp(); RETURN NEW; END $$;
REVOKE ALL ON FUNCTION public.media_screening_results_touch_v1() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS media_screening_results_touch ON public.media_screening_results;
CREATE TRIGGER media_screening_results_touch BEFORE UPDATE ON public.media_screening_results
  FOR EACH ROW EXECUTE FUNCTION public.media_screening_results_touch_v1();

ALTER TABLE public.media_screening_results ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_screening_results FROM PUBLIC;
REVOKE ALL ON TABLE public.media_screening_results FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.media_screening_results TO service_role;

COMMIT;
