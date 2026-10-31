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
DROP FUNCTION IF EXISTS public.preserve_child_safety_conversation_v1(text, uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.preserve_child_safety_conversation_v1(text, uuid, uuid);
DROP FUNCTION IF EXISTS public.complete_child_safety_preservation_media_v1(uuid);
DROP FUNCTION IF EXISTS public.child_safety_hold_conversation_media_v1(text, text, text, timestamptz, timestamptz);
DROP FUNCTION IF EXISTS public.child_safety_message_case_v1(text, text, uuid);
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
-- The child_grooming reason: the restricted set returns to its live definition exactly (md5 feff0b11...). The
-- report constraint returns to its live list only when no report uses the code (rows are never rewritten): with
-- such reports present it keeps 'child_grooming' and says how many.
CREATE OR REPLACE FUNCTION public.media_safety_restricted_codes_v1()
 RETURNS text[]
 LANGUAGE sql
 IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $function$ SELECT ARRAY['csam','csam_match','csam_uncertain','csam_suspected_derived','child_safety_review_priority']::text[] $function$;
DO $$
DECLARE n int;
BEGIN
  SELECT count(*) INTO n FROM public.content_reports WHERE reason_code = 'child_grooming';
  IF n > 0 THEN
    RAISE NOTICE 'PS-SWEEP 18 rollback: % report(s) use child_grooming; the reason constraint keeps it (no row is rewritten)', n;
  ELSIF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.content_reports'::regclass
                 AND conname = 'content_reports_reason_code_check' AND pg_get_constraintdef(oid) LIKE '%''child_grooming''%') THEN
    ALTER TABLE public.content_reports DROP CONSTRAINT content_reports_reason_code_check;
    ALTER TABLE public.content_reports ADD CONSTRAINT content_reports_reason_code_check CHECK (reason_code IN (
      'illegal_content','csam','credible_threat','doxxing','targeted_harassment','spam','coordinated_abuse',
      'self_harm','misinformation','adult_policy_violation','impersonation','copyright','hate_speech','violent_content','other'));
  END IF;
END $$;
COMMIT;
