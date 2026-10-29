-- PLATFORM-SWEEP 07 — store age signals and the device time zone for minor
-- quiet hours (PS-AGE-API-031, PS-AGE-API-903; owner §4 16-1..16-3, 16-8;
-- 29 Oct). Pre-approved (A3). SENSITIVE: age data about accounts that may be
-- minors (personal data; the lowest-age rule reads it).
--
-- WHAT THIS ADDS (no existing row rewritten, no RLS or grant change on an
-- existing table):
--   1. account_age_signals: the RETAINED store record per account and
--      platform (contract: contracts/age-signal-contract.json). The backend
--      merges each report into it (roraArch/contracts/storeAgeSignal.js
--      mergeAgeSignal) under the `revision` check, so concurrent reports both
--      apply: a report without age evidence keeps the established evidence,
--      a revoked consent stays revoked, an older report cannot weaken a newer
--      one; only newer 18+ evidence lifts a 16-17 record. received_at,
--      last_report_status and app_version describe the latest report.
--   2. account_age_install_ids: Play's installId (Google Play Age Signals
--      0.0.4), one association per account and installation, kept ONLY to
--      correlate Play's revoked-app-approval notices (Play Console "Revoked
--      app approvals" CSV) to accounts. Android only by construction; several
--      devices per account; retired beyond the 20 most recently seen per
--      account (the backend), and with the account (cascade + purge
--      manifest). Never logged, never returned by an endpoint, never used for
--      anything else (Google's terms).
--   3. reset_account_age_signal_v1(user, platform): the OPERATOR's resolution
--      (owner-granted direct session or a root portal action): clears that
--      record's retained protection and revocation. No client path reaches it.
--   4. push_installations.time_zone and time_zone_reported_at: the device's
--      IANA zone and when a registration last recorded it. A zone is current
--      only while no later registration refreshed the installation without
--      recording one (dispatch compares it with last_seen_at); an unknown or
--      stale zone suppresses a minor's push.
-- Amended before any application (the iMac's reviews of bd51af75 and
-- 65d3093d): the Play 0.0.4 fields, then the retained record, the separate
-- installation associations, the reset and the zone stamp.
--
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-29_07_age_signals_time_zone.rollback.sql
-- refuses while any signal or installation association exists; it keeps both
-- push_installations columns (the old code ignores them).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.account_age_signals (
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  platform text NOT NULL CHECK (platform IN ('ios', 'android')),
  source text NOT NULL CHECK (source IN ('apple_declared_age_range', 'google_play_age_signals')),
  -- The retained evidence (shared or verification_required); when none was
  -- ever established, the latest no-evidence status.
  status text NOT NULL CHECK (status IN ('shared', 'declined', 'verification_required', 'unavailable', 'error')),
  lower_bound integer CHECK (lower_bound IS NULL OR lower_bound BETWEEN 0 AND 130),
  upper_bound integer CHECK (upper_bound IS NULL OR upper_bound BETWEEN 0 AND 130),
  provenance text CHECK (provenance IS NULL OR provenance IN ('self_declared', 'guardian_declared', 'verified', 'unknown')),
  consent_status text CHECK (consent_status IS NULL OR consent_status IN ('not_required', 'granted', 'pending', 'revoked', 'unknown')),
  -- When the retained evidence was observed (never later than its receipt).
  observed_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_report_status text NOT NULL CHECK (last_report_status IN ('shared', 'declined', 'verification_required', 'unavailable', 'error')),
  app_version text CHECK (app_version IS NULL OR length(app_version) <= 40),
  age_range_source text CHECK (age_range_source IS NULL OR age_range_source IN ('TIER_A', 'TIER_B', 'TIER_C', 'TIER_D')),
  significant_change_status text CHECK (significant_change_status IS NULL OR significant_change_status IN ('approved', 'pending', 'declined')),
  significant_change_approved_on date,
  revision integer NOT NULL DEFAULT 1 CHECK (revision >= 1),
  PRIMARY KEY (user_id, platform),
  CONSTRAINT account_age_signals_play_fields_android CHECK (platform = 'android'
    OR (age_range_source IS NULL AND significant_change_status IS NULL AND significant_change_approved_on IS NULL)),
  CONSTRAINT account_age_signals_platform_source CHECK ((platform = 'ios') = (source = 'apple_declared_age_range')),
  CONSTRAINT account_age_signals_bounds_only_shared CHECK (status = 'shared' OR (lower_bound IS NULL AND upper_bound IS NULL)),
  CONSTRAINT account_age_signals_bounds_order CHECK (lower_bound IS NULL OR upper_bound IS NULL OR lower_bound <= upper_bound)
);
ALTER TABLE public.account_age_signals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_age_signals FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_age_signals TO service_role;
COMMENT ON TABLE public.account_age_signals IS
  'Retained store age record per account and platform (PS-AGE-API-031): merged, never overwritten; revocation sticky. Lowest-age rule input.';

CREATE TABLE IF NOT EXISTS public.account_age_install_ids (
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  provider_install_id text NOT NULL CHECK (provider_install_id ~ '^[A-Za-z0-9._:-]{1,128}$'),
  first_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (user_id, provider_install_id)
);
-- Revocation correlation: Play lists a revoked installId; find its accounts.
CREATE INDEX IF NOT EXISTS account_age_install_ids_install_idx ON public.account_age_install_ids (provider_install_id);
ALTER TABLE public.account_age_install_ids ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_age_install_ids FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.account_age_install_ids TO service_role;
COMMENT ON TABLE public.account_age_install_ids IS
  'Play installId per account and installation (PS-AGE-API-031), solely to match Play revoked-app-approval notices. Never returned or logged.';

CREATE OR REPLACE FUNCTION public.reset_account_age_signal_v1(p_user_id bigint, p_platform text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  UPDATE account_age_signals
     SET status = CASE WHEN last_report_status IN ('declined', 'unavailable', 'error') THEN last_report_status ELSE 'unavailable' END,
         lower_bound = NULL, upper_bound = NULL, provenance = NULL, consent_status = NULL,
         age_range_source = NULL, significant_change_status = NULL, significant_change_approved_on = NULL,
         observed_at = clock_timestamp(), revision = revision + 1
   WHERE user_id = p_user_id AND platform = p_platform;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.reset_account_age_signal_v1(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reset_account_age_signal_v1(bigint, text) TO service_role;
COMMENT ON FUNCTION public.reset_account_age_signal_v1(bigint, text) IS
  'Operator resolution only (PS-AGE-API-031): clears one record''s retained age evidence and revocation. Lifting a hold stays the operator review.';

ALTER TABLE public.push_installations
  ADD COLUMN IF NOT EXISTS time_zone text CHECK (time_zone IS NULL OR length(time_zone) BETWEEN 1 AND 64),
  ADD COLUMN IF NOT EXISTS time_zone_reported_at timestamptz;
COMMENT ON COLUMN public.push_installations.time_zone IS
  'Device IANA time zone for minor push quiet hours (PS-AGE-API-903). NULL, or older than last_seen_at = unknown: a minor''s push is suppressed.';
COMMENT ON COLUMN public.push_installations.time_zone_reported_at IS
  'When a registration last recorded time_zone (PS-AGE-API-903).';
COMMIT;
