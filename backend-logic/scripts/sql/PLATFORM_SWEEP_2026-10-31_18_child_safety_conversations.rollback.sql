-- Rollback of PLATFORM-SWEEP 18 (CS-3). Data-preserving: the triggers and functions go; every preserved conversation,
-- message, failure and access-log row is KEPT (renamed aside), because the preserved conversations are under a
-- one-year legal hold. The cases opened and the media holds written stay (they belong to the existing tables).
-- Apply with: psql -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.rollback.sql   (idempotent)
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP TRIGGER IF EXISTS content_reports_preserve_child_safety_conversation ON public.content_reports;
DROP TRIGGER IF EXISTS known_content_evidence_preserve_conversation ON public.child_safety_known_content_evidence;
DROP FUNCTION IF EXISTS public.child_safety_preserve_reported_conversation_v1();
DROP FUNCTION IF EXISTS public.child_safety_preserve_match_conversation_v1();
DROP FUNCTION IF EXISTS public.retry_child_safety_conversation_preservations_v1(integer);
DROP FUNCTION IF EXISTS public.export_child_safety_conversation_v1(uuid, uuid, uuid, text);
DROP FUNCTION IF EXISTS public.preserve_child_safety_conversation_v1(text, uuid, uuid);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['child_safety_conversation_access_log', 'child_safety_preserved_messages',
                           'child_safety_conversation_preservation_failures', 'child_safety_preserved_conversations'] LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I RENAME TO %I', t, t || '_rolled_back');
      EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon, authenticated, service_role', t || '_rolled_back');
    END IF;
  END LOOP;
END $$;
COMMIT;
