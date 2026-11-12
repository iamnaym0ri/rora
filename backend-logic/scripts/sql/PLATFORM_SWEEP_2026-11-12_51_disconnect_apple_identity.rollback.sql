-- Rollback of migration 51 (release 2.2.15): the live definition of 12 Nov 2026 before the migration, verbatim
-- (google and discord only). After it, Settings → Disconnect for Apple answers 500 disconnect_failed again (the
-- defect the migration fixed); Google and Discord are unaffected. No row is touched by this file.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE OR REPLACE FUNCTION public.disconnect_oauth_identity_v1(p_user_id bigint, p_provider text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE removed integer;
BEGIN
  IF p_provider NOT IN ('google','discord') THEN RAISE EXCEPTION 'invalid_provider'; END IF;
  DELETE FROM public.oauth_identities WHERE user_id=p_user_id AND provider=p_provider;
  GET DIAGNOSTICS removed=ROW_COUNT;
  DELETE FROM public.user_connectors WHERE user_id=p_user_id AND connector_type='social' AND connector_key=p_provider;
  RETURN removed;
END $function$;
REVOKE ALL ON FUNCTION public.disconnect_oauth_identity_v1(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.disconnect_oauth_identity_v1(bigint, text) TO service_role;
COMMIT;
