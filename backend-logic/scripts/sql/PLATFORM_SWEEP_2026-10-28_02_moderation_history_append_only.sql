-- PLATFORM-SWEEP 02 — moderation history append-only (SR-MODHIST-GRANT-01;
-- CHILD-SAFETY-L1 brief §4.7: "the moderation-history table must be
-- append-only for this to mean anything"). Pre-approved by the owner (28 Oct,
-- A3); SENSITIVE: changes grants on existing audit tables.
--
-- Live catalog read 28 Oct (read-only, evidence/catalog/l1-catalog-results.json):
--   moderation_events         anon, authenticated, service_role: full DML + TRUNCATE
--   privilege_audit_log       service_role: full DML + TRUNCATE
--   verse_moderation_actions  service_role: full DML + TRUNCATE
-- RLS is on for all three, but TRUNCATE is not subject to RLS, and the API's
-- own role could rewrite or delete history.
--
-- WHAT CHANGES: UPDATE, DELETE and TRUNCATE are revoked on the three tables
-- from anon, authenticated and service_role. INSERT and SELECT stay exactly as
-- they are (the API records and reads history as before).
--
-- WHY NOTHING LEGITIMATE BREAKS (source evidence, 28 Oct, report §SR-MODHIST):
--   - the API only INSERTs and SELECTs these tables (moderationArch/shared/audit.js,
--     privilegeAuditService.js, privilegeRouter.js; no update/delete chain anywhere
--     under backend-logic outside a manual smoke script);
--   - the legal retention and erasure paths that DELETE or UPDATE
--     privilege_audit_log, and the account purge that anonymises
--     verse_moderation_actions.actor_user_id, are SECURITY DEFINER functions
--     owned by postgres: they do not use the caller's table grants;
--   - decide_verse_moderation_report_v1 (SECURITY INVOKER) only inserts actions.
--   - purge_user_mod_records (SECURITY INVOKER, mutates moderation history) is
--     no longer called by the API and its EXECUTE was revoked from PUBLIC, anon,
--     authenticated and service_role on 7 Sep (2026-09-07_legal_admin_transition.sql);
--     only the database owner can run it, which these grants do not affect.
--   The block below refuses (changing nothing) if any SECURITY INVOKER function
--   that an API role can execute mutates these tables.
--
-- Rollback (data-preserving; grants only):
--   PLATFORM_SWEEP_2026-10-28_02_moderation_history_append_only.rollback.sql
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(p.proname, ', ') INTO bad
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND NOT p.prosecdef AND p.prokind = 'f'
     AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE')
          OR has_function_privilege('service_role', p.oid, 'EXECUTE'))
     AND pg_get_functiondef(p.oid) ~* '(update|delete\s+from|truncate)\s+(public\.)?(moderation_events|privilege_audit_log|verse_moderation_actions)\M';
  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'invoker_function_mutates_history: %', bad;
  END IF;
END $$;

REVOKE UPDATE, DELETE, TRUNCATE ON public.moderation_events FROM anon, authenticated, service_role;
REVOKE UPDATE, DELETE, TRUNCATE ON public.privilege_audit_log FROM anon, authenticated, service_role;
REVOKE UPDATE, DELETE, TRUNCATE ON public.verse_moderation_actions FROM anon, authenticated, service_role;

COMMIT;
