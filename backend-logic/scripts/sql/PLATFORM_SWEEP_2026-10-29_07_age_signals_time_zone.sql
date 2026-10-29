-- PLATFORM-SWEEP 07 — store age signals and the device time zone for minor
-- quiet hours (PS-AGE-API-031, PS-AGE-API-903; owner §4 16-1..16-3, 16-8;
-- 29 Oct). Pre-approved (A3). SENSITIVE: age data about accounts that may be
-- minors (personal data; the lowest-age rule reads it).
--
-- WHAT THIS ADDS (no existing row rewritten, no RLS or grant change on an
-- existing table):
--   1. account_age_signals: the LATEST store signal per account and platform
--      (contract: contracts/age-signal-contract.json). RLS on, nothing for
--      anon/authenticated; service_role SELECT/INSERT/UPDATE/DELETE. Its
--      foreign key to rora is classified PURGE in the account-deletion
--      manifest (roraArch/contracts/accountDeletion.js) in the same change,
--      and ON DELETE CASCADE besides.
--   2. push_installations.time_zone: the device's IANA zone (nullable; an
--      unknown zone suppresses a minor's push, which is the fail-safe side).
--
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.rollback.sql
-- refuses while any signal row exists; it keeps the time_zone column (the old
-- code ignores it).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.account_age_signals (
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  source text NOT NULL CHECK (source IN ('apple_declared_age_range', 'google_play_age_signals')),
  status text NOT NULL CHECK (status IN ('shared', 'declined', 'unavailable', 'error')),
  lower_bound integer CHECK (lower_bound IS NULL OR lower_bound BETWEEN 0 AND 130),
  upper_bound integer CHECK (upper_bound IS NULL OR upper_bound BETWEEN 0 AND 130),
  provenance text CHECK (provenance IS NULL OR provenance IN ('self_declared', 'guardian_declared', 'verified', 'unknown')),
  consent_status text CHECK (consent_status IS NULL OR consent_status IN ('not_required', 'granted', 'pending', 'revoked', 'unknown')),
  observed_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  app_version text CHECK (app_version IS NULL OR length(app_version) <= 40),
  PRIMARY KEY (user_id, platform),
  CONSTRAINT account_age_signals_platform_source CHECK ((platform = 'ios') = (source = 'apple_declared_age_range')),
  CONSTRAINT account_age_signals_bounds_only_shared CHECK (status = 'shared' OR (lower_bound IS NULL AND upper_bound IS NULL)),
  CONSTRAINT account_age_signals_bounds_order CHECK (lower_bound IS NULL OR upper_bound IS NULL OR lower_bound <= upper_bound)
);
ALTER TABLE public.account_age_signals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_age_signals FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_age_signals TO service_role;
COMMENT ON TABLE public.account_age_signals IS
  'Latest store age signal per account and platform (PS-AGE-API-031). Lowest-age rule input; never an adult signal unless shared.';

ALTER TABLE public.push_installations
  ADD COLUMN IF NOT EXISTS time_zone text CHECK (time_zone IS NULL OR length(time_zone) BETWEEN 1 AND 64);
COMMENT ON COLUMN public.push_installations.time_zone IS
  'Device IANA time zone for minor push quiet hours (PS-AGE-API-903). NULL = unknown: a minor''s push is suppressed.';
COMMIT;
