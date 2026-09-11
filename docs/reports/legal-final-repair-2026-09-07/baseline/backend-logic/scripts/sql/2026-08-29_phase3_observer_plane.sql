-- Rora Admin Control Plane — Phase 3 observability and resident observer plane.
--
-- This is an additive, high-impact monitoring-plane migration. It creates the
-- durable evidence chain used for launch health, anomaly history, intelligence
-- provenance, reports and advisory recommendations. Keeping the DDL in the
-- repository is required because these rows may later be used during incident
-- reconstruction. No product table or existing policy is relaxed.
--
-- Rollback intentionally requires explicit table names. Dropping this plane
-- destroys operational history and must never be hidden behind a broad script.

BEGIN;

CREATE TABLE IF NOT EXISTS public.platform_observations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  observer_id         text NOT NULL,
  sweep_id            uuid,
  system_id           text NOT NULL,
  source_id           text NOT NULL,
  mechanism           text NOT NULL CHECK (mechanism IN ('poll','event','log','heartbeat','probe','derived')),
  kind                text NOT NULL CHECK (kind IN ('reachability','latency','saturation','error','configuration','liveness')),
  observed_at         timestamptz NOT NULL,
  value               jsonb,
  health_implication  text CHECK (health_implication IS NULL OR health_implication IN ('healthy','degraded','unavailable','stale','unknown','never_observed')),
  freshness_seconds   integer CHECK (freshness_seconds IS NULL OR freshness_seconds > 0),
  evidence_ref        text,
  detail              jsonb,
  source_status       text NOT NULL CHECK (source_status IN ('implemented','declared_for_phase_3')),
  evidence_hash       text NOT NULL,
  dedupe_key          text NOT NULL UNIQUE,
  created_at          timestamptz NOT NULL DEFAULT now(),
  retain_until        timestamptz NOT NULL DEFAULT (now() + interval '30 days')
);

CREATE INDEX IF NOT EXISTS platform_observations_system_time_idx
  ON public.platform_observations (system_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS platform_observations_source_time_idx
  ON public.platform_observations (source_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS platform_observations_retain_idx
  ON public.platform_observations (retain_until);

CREATE TABLE IF NOT EXISTS public.platform_observer_runs (
  id                    uuid PRIMARY KEY,
  observer_id           text NOT NULL,
  runtime_version       text,
  lifecycle_state       text NOT NULL CHECK (lifecycle_state IN ('started','completed','partial','failed')),
  started_at            timestamptz NOT NULL,
  completed_at          timestamptz,
  heartbeat_at          timestamptz NOT NULL,
  next_sweep_at         timestamptz,
  behind                boolean NOT NULL DEFAULT false,
  sources_expected      integer NOT NULL DEFAULT 0,
  sources_succeeded     integer NOT NULL DEFAULT 0,
  sources_failed        integer NOT NULL DEFAULT 0,
  observations_written  integer NOT NULL DEFAULT 0,
  intelligence_used     boolean NOT NULL DEFAULT false,
  highest_tier          text CHECK (highest_tier IS NULL OR highest_tier IN ('fast','reasoning','critical')),
  intelligence_calls    jsonb NOT NULL DEFAULT '{}'::jsonb,
  failure_summary       jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at            timestamptz NOT NULL DEFAULT now(),
  retain_until          timestamptz NOT NULL DEFAULT (now() + interval '90 days')
);

CREATE INDEX IF NOT EXISTS platform_observer_runs_time_idx
  ON public.platform_observer_runs (started_at DESC);
CREATE INDEX IF NOT EXISTS platform_observer_runs_retain_idx
  ON public.platform_observer_runs (retain_until);

CREATE TABLE IF NOT EXISTS public.platform_observer_state (
  observer_id             text PRIMARY KEY,
  status                  text NOT NULL CHECK (status IN ('alive','behind','unavailable','never_observed')),
  heartbeat_at            timestamptz,
  last_sweep_id           uuid,
  last_sweep_started_at   timestamptz,
  last_sweep_completed_at timestamptz,
  runtime_version         text,
  sources_expected        integer NOT NULL DEFAULT 0,
  sources_succeeded       integer NOT NULL DEFAULT 0,
  sources_failed          integer NOT NULL DEFAULT 0,
  intelligence_used       boolean NOT NULL DEFAULT false,
  highest_tier            text CHECK (highest_tier IS NULL OR highest_tier IN ('fast','reasoning','critical')),
  next_sweep_at           timestamptz,
  behind                  boolean NOT NULL DEFAULT false,
  updated_at              timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_anomalies (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint           text NOT NULL,
  classification        text NOT NULL,
  status                text NOT NULL CHECK (status IN ('candidate','confirmed','resolved','suppressed')),
  severity              text NOT NULL CHECK (severity IN ('low','moderate','high','critical')),
  system_id             text NOT NULL,
  source_id             text,
  reason                text NOT NULL,
  first_observed_at     timestamptz NOT NULL,
  last_observed_at      timestamptz NOT NULL,
  confirmed_at          timestamptz,
  resolved_at           timestamptz,
  occurrence_count      integer NOT NULL DEFAULT 1,
  consecutive_bad       integer NOT NULL DEFAULT 1,
  consecutive_good      integer NOT NULL DEFAULT 0,
  transition_count      integer NOT NULL DEFAULT 0,
  flapping              boolean NOT NULL DEFAULT false,
  evidence_refs         jsonb NOT NULL DEFAULT '[]'::jsonb,
  correlation           jsonb,
  analysis_ids          jsonb NOT NULL DEFAULT '[]'::jsonb,
  recommendation_ids    jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_evidence_hash    text NOT NULL,
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  retain_until          timestamptz NOT NULL DEFAULT (now() + interval '365 days')
);

CREATE UNIQUE INDEX IF NOT EXISTS platform_anomalies_open_fingerprint_idx
  ON public.platform_anomalies (fingerprint)
  WHERE status IN ('candidate','confirmed','suppressed');
CREATE INDEX IF NOT EXISTS platform_anomalies_status_time_idx
  ON public.platform_anomalies (status, last_observed_at DESC);
CREATE INDEX IF NOT EXISTS platform_anomalies_system_time_idx
  ON public.platform_anomalies (system_id, last_observed_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_analyses (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anomaly_id            uuid REFERENCES public.platform_anomalies(id) ON DELETE SET NULL,
  report_id             uuid,
  tier                  text NOT NULL CHECK (tier IN ('fast','reasoning','critical')),
  provider              text,
  model                 text,
  status                text NOT NULL CHECK (status IN ('completed','unavailable','failed','refused','cached')),
  started_at            timestamptz NOT NULL,
  completed_at          timestamptz,
  wall_ms               integer,
  result                jsonb,
  evidence_refs         jsonb NOT NULL DEFAULT '[]'::jsonb,
  confidence            numeric CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  escalation_depth      integer NOT NULL DEFAULT 0,
  input_fingerprint     text NOT NULL,
  failure_reason        text,
  usage                 jsonb,
  created_at            timestamptz NOT NULL DEFAULT now(),
  retain_until          timestamptz NOT NULL DEFAULT (now() + interval '180 days'),
  UNIQUE (input_fingerprint, tier)
);

CREATE INDEX IF NOT EXISTS platform_analyses_anomaly_time_idx
  ON public.platform_analyses (anomaly_id, started_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_observer_reports (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_type           text NOT NULL CHECK (report_type IN ('routine','change','anomaly','recovery')),
  status                text NOT NULL CHECK (status IN ('nothing_unusual','attention','unavailable')),
  title                 text NOT NULL,
  summary               text NOT NULL,
  window_started_at     timestamptz NOT NULL,
  window_ended_at       timestamptz NOT NULL,
  evidence_refs         jsonb NOT NULL DEFAULT '[]'::jsonb,
  anomaly_ids           jsonb NOT NULL DEFAULT '[]'::jsonb,
  analysis_ids          jsonb NOT NULL DEFAULT '[]'::jsonb,
  health_counts         jsonb NOT NULL DEFAULT '{}'::jsonb,
  intelligence_used     boolean NOT NULL DEFAULT false,
  created_at            timestamptz NOT NULL DEFAULT now(),
  retain_until          timestamptz NOT NULL DEFAULT (now() + interval '180 days')
);

CREATE INDEX IF NOT EXISTS platform_observer_reports_time_idx
  ON public.platform_observer_reports (created_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_recommendations (
  id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fingerprint              text NOT NULL UNIQUE,
  anomaly_id               uuid REFERENCES public.platform_anomalies(id) ON DELETE SET NULL,
  analysis_id              uuid REFERENCES public.platform_analyses(id) ON DELETE SET NULL,
  recommended_operation_id text,
  operation_risk           text,
  operation_requirements   jsonb,
  scope_ref                text NOT NULL,
  rationale                text NOT NULL,
  confidence               numeric NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
  evidence_refs            jsonb NOT NULL DEFAULT '[]'::jsonb,
  analysis_tier            text,
  recommended_by           jsonb NOT NULL,
  recommended_at           timestamptz NOT NULL,
  status                   text NOT NULL CHECK (status IN ('proposed','acknowledged','dismissed','approved','acted_upon')),
  approved_by              jsonb,
  resolved_at              timestamptz,
  resolution_reason        text,
  executable               boolean NOT NULL DEFAULT false CHECK (executable = false),
  authorizes               text CHECK (authorizes IS NULL),
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  retain_until             timestamptz NOT NULL DEFAULT (now() + interval '365 days')
);

CREATE INDEX IF NOT EXISTS platform_recommendations_status_time_idx
  ON public.platform_recommendations (status, recommended_at DESC);

-- Service-only tables. The observer writes through the authenticated backend
-- API; Admin reads through its existing session/capability gate. Neither role
-- receives a direct database credential.
ALTER TABLE public.platform_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_observer_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_observer_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_anomalies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_analyses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_observer_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_recommendations ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.platform_observations FROM anon, authenticated;
REVOKE ALL ON public.platform_observer_runs FROM anon, authenticated;
REVOKE ALL ON public.platform_observer_state FROM anon, authenticated;
REVOKE ALL ON public.platform_anomalies FROM anon, authenticated;
REVOKE ALL ON public.platform_analyses FROM anon, authenticated;
REVOKE ALL ON public.platform_observer_reports FROM anon, authenticated;
REVOKE ALL ON public.platform_recommendations FROM anon, authenticated;
REVOKE ALL ON public.platform_observations FROM service_role;
REVOKE ALL ON public.platform_observer_runs FROM service_role;
REVOKE ALL ON public.platform_observer_state FROM service_role;
REVOKE ALL ON public.platform_anomalies FROM service_role;
REVOKE ALL ON public.platform_analyses FROM service_role;
REVOKE ALL ON public.platform_observer_reports FROM service_role;
REVOKE ALL ON public.platform_recommendations FROM service_role;
GRANT SELECT, INSERT, DELETE ON public.platform_observations TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_observer_runs TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.platform_observer_state TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_anomalies TO service_role;
GRANT SELECT, INSERT, DELETE ON public.platform_analyses TO service_role;
GRANT SELECT, INSERT, DELETE ON public.platform_observer_reports TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.platform_recommendations TO service_role;

-- Aggregate-only, read-only PostgreSQL diagnostics. No query text, role name,
-- client address or relation name leaves the function.
CREATE OR REPLACE FUNCTION public.control_plane_postgres_stats()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
  SELECT jsonb_build_object(
    'captured_at', clock_timestamp(),
    'database_size_bytes', pg_database_size(current_database()),
    'max_connections', current_setting('max_connections')::integer,
    'connections_total', (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()),
    'connections_active', (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND state = 'active' AND pid <> pg_backend_pid()),
    'long_running_queries', (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND state = 'active' AND pid <> pg_backend_pid() AND query_start < clock_timestamp() - interval '30 seconds'),
    'waiting_on_lock', (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'),
    'transactions_committed', COALESCE((SELECT xact_commit FROM pg_stat_database WHERE datname = current_database()), 0),
    'transactions_rolled_back', COALESCE((SELECT xact_rollback FROM pg_stat_database WHERE datname = current_database()), 0),
    'deadlocks', COALESCE((SELECT deadlocks FROM pg_stat_database WHERE datname = current_database()), 0)
  );
$$;

REVOKE ALL ON FUNCTION public.control_plane_postgres_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.control_plane_postgres_stats() TO service_role;

COMMENT ON TABLE public.platform_observations IS 'Normalized, bounded-retention Phase 3 platform evidence. Never stores product content.';
COMMENT ON TABLE public.platform_observer_runs IS 'Durable resident-observer sweep history and source/call accounting.';
COMMENT ON TABLE public.platform_observer_state IS 'Singleton-style current heartbeat projection for each non-human observer identity.';
COMMENT ON TABLE public.platform_anomalies IS 'Deduplicated observation episodes. Separate from future Phase 5 incidents.';
COMMENT ON TABLE public.platform_analyses IS 'Provider/model-attributed, non-executable infrastructure intelligence results and failures.';
COMMENT ON TABLE public.platform_observer_reports IS 'Evidence-backed routine, change, anomaly and recovery reports.';
COMMENT ON TABLE public.platform_recommendations IS 'Advisory-only proposals. Database checks structurally forbid executable authority.';

COMMIT;
