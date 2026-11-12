-- Migration 51 (release 2.2.15, owner brief 12 Nov 2026 "app and website sign-in fixes", root cause D). SENSITIVE
-- (auth semantics, AGENTS.md): applied only with the owner's approval in the 2.2.15 grant.
--
-- Settings → Disconnect failed for Apple with the correct password: the API answered 500 disconnect_failed and the
-- log line was "Disconnect failed" with error code P0001, message "invalid_provider", provider apple (three times on
-- 12 Nov 02:11–02:12Z). The live function (read-only catalog read, 12 Nov) still allows only ('google','discord'):
-- it predates Sign in with Apple (migration 21, release 2.1), and nothing updated its provider list when Apple was
-- added. The backend's own allowlist (oauthContracts.isValidProvider) already accepts apple, so the password check
-- passed and the database refused after it.
--
-- The change: 'apple' joins the provider list. Nothing else. The body is the live body verbatim otherwise: the same
-- identity delete (one row, by account and provider), the same derived social-connector delete (none exist for
-- apple today; the statement is unchanged), the same return value, SECURITY DEFINER, the same pinned search_path, the
-- same owner. EXECUTE stays with service_role (the API) only; PUBLIC, anon and authenticated have none.
-- No table, column, constraint, index, RLS or table-grant change; no existing row is read or rewritten by this file.
-- Apple's stored refresh token (oauth_identities.provider_refresh_token_enc) goes with the row, as Google's and
-- Discord's identities do; this file does not call Apple (see the 2.2.15 report on revocation at disconnect).
--
-- Runtime identity (D-066): no table is created. The verify file calls the function AS service_role on an account id
-- that cannot exist (-1), inside a transaction it rolls back; tests/disconnectAppleIdentity.pgproof.mjs proves the
-- behaviour on PostgreSQL 17 (before: apple refused; after: apple removed, everything else unchanged; rollback).
-- Verify: ..._51_disconnect_apple_identity.verify.sql. Rollback: ..._51_disconnect_apple_identity.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regprocedure('public.disconnect_oauth_identity_v1(bigint, text)') IS NULL THEN
    RAISE EXCEPTION 'migration_51_function_absent';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.disconnect_oauth_identity_v1(p_user_id bigint, p_provider text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE removed integer;
BEGIN
  IF p_provider NOT IN ('google','discord','apple') THEN RAISE EXCEPTION 'invalid_provider'; END IF;
  DELETE FROM public.oauth_identities WHERE user_id=p_user_id AND provider=p_provider;
  GET DIAGNOSTICS removed=ROW_COUNT;
  DELETE FROM public.user_connectors WHERE user_id=p_user_id AND connector_type='social' AND connector_key=p_provider;
  RETURN removed;
END $function$;
REVOKE ALL ON FUNCTION public.disconnect_oauth_identity_v1(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.disconnect_oauth_identity_v1(bigint, text) TO service_role;
COMMIT;
