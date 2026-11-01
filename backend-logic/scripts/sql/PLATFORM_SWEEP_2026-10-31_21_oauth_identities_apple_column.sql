-- PLATFORM-SWEEP migration 21 (release 2.1; O-15 / PS-STORE-IOS-703; owner decision 31 Oct 2026,
-- receipt docs/reports/platform-sweep-2026-10/server/evidence/apple-column-and-timers.md @ 95e50ded).
--
-- Why: Sign in with Apple stays unavailable until oauth_identities can keep the sealed Apple refresh
-- token that revocation at account deletion needs (roraArch/contracts/appleReadiness.js). The owner's
-- grant stopped before adding that column because anon and authenticated still hold table-level SELECT
-- (anon: SELECT, MAINTAIN; authenticated: SELECT, DELETE, MAINTAIN) and authenticated has an
-- owner_select policy: a new column would be readable by a signed-in PostgREST session.
--
-- What it does, in one transaction:
--   1. REVOKE ALL on public.oauth_identities FROM anon, authenticated. service_role, postgres and the
--      two RLS policies are unchanged (the policies grant nothing without a table privilege).
--   2. Add the TRACK_B Apple column exactly as backend-logic/scripts/sql/TRACK_B_2026-09-22_apple_revocation_token.sql
--      (sha256 9671efd9…) defines it: provider_refresh_token_enc text, nullable, with its comment.
--      Migration 21 supersedes that file: do not run TRACK_B on its own.
--
-- Nothing in R uses anon or authenticated on this table (evidence/release-2-1/oauth-identities-usage-results.json
-- and the 2.1 report): the backend's client is the service role (live log keyType service_role); the web app,
-- admin portal and embed worker carry no Supabase client; the three functions that read the table are
-- SECURITY DEFINER and not executable by anon or authenticated; no view, trigger or publication references it.
--
-- Sensitivity: SENSITIVE (privileges on an existing table holding provider identities; auth). Pre-approved
-- class (owner A3); the owner approves this file in the release 2.1 grant, after the iMac's review.
-- Locks: ACCESS EXCLUSIVE on oauth_identities for a catalog-only change (no rewrite: a nullable column
-- without a default); lock_timeout 5s. No backfill, no row read or written.
-- Rollback: PLATFORM_SWEEP_2026-10-31_21_oauth_identities_apple_column.rollback.sql (data-preserving: it
-- refuses while any row holds a token, then drops the column and restores the exact prior grants).
-- Proof: tests/migration21OauthIdentities.pgproof.mjs (disposable postgres:17).

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  v_have text[];
  v_expect text[] := ARRAY['anon:MAINTAIN','anon:SELECT','authenticated:DELETE','authenticated:MAINTAIN','authenticated:SELECT'];
BEGIN
  IF to_regclass('public.oauth_identities') IS NULL THEN
    RAISE EXCEPTION 'migration 21: public.oauth_identities is absent';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.oauth_identities'::regclass
              AND attname = 'provider_refresh_token_enc' AND NOT attisdropped) THEN
    RAISE EXCEPTION 'migration 21: provider_refresh_token_enc already exists (already applied?)';
  END IF;
  -- Drift guard: the anon/authenticated table privileges must be exactly those read live on 31 Oct,
  -- so the paired rollback restores exactly what existed.
  SELECT coalesce(array_agg(r.rolname || ':' || a.privilege_type ORDER BY (r.rolname || ':' || a.privilege_type) COLLATE "C"), '{}')
    INTO v_have
    FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid = a.grantee
   WHERE c.oid = 'public.oauth_identities'::regclass AND r.rolname IN ('anon', 'authenticated');
  IF v_have IS DISTINCT FROM v_expect THEN
    RAISE EXCEPTION 'migration 21: anon/authenticated privileges on oauth_identities drifted (%), refusing', v_have;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'public.oauth_identities'::regclass AND attnum > 0 AND attacl IS NOT NULL) THEN
    RAISE EXCEPTION 'migration 21: column-level grants exist on oauth_identities, refusing';
  END IF;
END
$$;

REVOKE ALL ON TABLE public.oauth_identities FROM anon, authenticated;

ALTER TABLE public.oauth_identities
  ADD COLUMN provider_refresh_token_enc text;

COMMENT ON COLUMN public.oauth_identities.provider_refresh_token_enc IS
  'Sealed provider refresh token, Apple only. Purpose apple-refresh-token, AAD <user_id>:apple. '
  'Used once, at account purge, to call appleid.apple.com/auth/revoke. Never read by a client.';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid = a.grantee
              WHERE c.oid = 'public.oauth_identities'::regclass AND r.rolname IN ('anon', 'authenticated')) THEN
    RAISE EXCEPTION 'migration 21: anon/authenticated still hold a privilege on oauth_identities';
  END IF;
  IF NOT (has_table_privilege('service_role', 'public.oauth_identities', 'SELECT')
      AND has_table_privilege('service_role', 'public.oauth_identities', 'INSERT')
      AND has_table_privilege('service_role', 'public.oauth_identities', 'UPDATE')
      AND has_table_privilege('service_role', 'public.oauth_identities', 'DELETE')) THEN
    RAISE EXCEPTION 'migration 21: service_role lost a privilege on oauth_identities';
  END IF;
END
$$;

COMMIT;
