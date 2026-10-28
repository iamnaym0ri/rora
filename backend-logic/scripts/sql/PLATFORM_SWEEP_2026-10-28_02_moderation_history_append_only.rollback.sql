-- Rollback of PLATFORM_SWEEP 02: restores exactly the privileges the live
-- catalog showed on 28 Oct (evidence/catalog/l1-catalog-results.json). Grants
-- only; no row is touched.
BEGIN;
GRANT UPDATE, DELETE, TRUNCATE ON public.moderation_events TO anon, authenticated, service_role;
GRANT UPDATE, DELETE, TRUNCATE ON public.privilege_audit_log TO service_role;
GRANT UPDATE, DELETE, TRUNCATE ON public.verse_moderation_actions TO service_role;
COMMIT;
