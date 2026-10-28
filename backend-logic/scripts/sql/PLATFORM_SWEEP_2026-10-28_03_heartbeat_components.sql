-- PLATFORM-SWEEP 03 — CHILD-SAFETY-L1: the platform heartbeat carries component
-- summaries (brief Part 3 §5: "add the Shield call's success rate and latency to
-- /health and the platform heartbeat").
--
-- Adds one NULLABLE jsonb column, `components`, to public.platform_heartbeats,
-- constrained to a JSON object. No backfill, no default, no rewrite (adding a
-- nullable column without a default is a catalog-only change in PostgreSQL 11+).
-- The writer (verseArch/platformHeartbeat/platformHeartbeatWriter.js) puts the
-- known-content check's public-safe summary there: readiness, success rate,
-- p95 latency, hold counts. Never a match count, an id or a value.
--
-- Compatibility: readers select named columns and are unaffected. The model
-- retries a tick WITHOUT the summary if the column is missing, so applying this
-- before or after the API, or rolling it back, never costs a heartbeat slot.
-- Sensitivity: low (additive column on a telemetry table; no grant or RLS change).
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-28_03_heartbeat_components.rollback.sql
-- leaves the column in place (the old code ignores it); dropping it is a separate,
-- destructive owner decision.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.platform_heartbeats ADD COLUMN IF NOT EXISTS components jsonb;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.platform_heartbeats'::regclass
                  AND conname = 'platform_heartbeats_components_object') THEN
    ALTER TABLE public.platform_heartbeats ADD CONSTRAINT platform_heartbeats_components_object
      CHECK (components IS NULL OR jsonb_typeof(components) = 'object');
  END IF;
END $$;
COMMENT ON COLUMN public.platform_heartbeats.components IS
  'CHILD-SAFETY-L1: public-safe component summaries carried on each tick (knownContent: state, successRate, p95Ms, holds). Never a match count, id or value.';
COMMIT;
