-- Release 2.2.19g (owner brief B1.4), migration 58b: ARM routing revision 3 (Verse setup on the Claude API).
-- Run after the API and the website both carry release 2.2.19g (the legal provider boundary and About AI setup name
-- Anthropic). The API reads the active revision within 30 s. Supersedes revision 2 (translation -> OpenAI); from here
-- Verse setup text goes to Anthropic, or nowhere if the Anthropic credential is not accepted.
-- Rollback: PLATFORM_SWEEP_2026-11-16_58b_activate_routing_seq3.rollback.sql (re-arms revision 2, which the 2.2.19g
-- boundary refuses for translation: setup then fails closed until the API is rolled back too).
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m58b$
DECLARE root uuid; r2 uuid; r3 uuid;
BEGIN
  SELECT id INTO r3 FROM public.intelligence_routing_revisions WHERE revision_seq = 3 AND status = 'draft';
  IF r3 IS NULL THEN RAISE EXCEPTION 'm58b_precondition: routing seq 3 is not a draft (apply migration 58, or already armed)'; END IF;
  SELECT id INTO r2 FROM public.intelligence_routing_revisions WHERE revision_seq = 2 AND status = 'active';
  IF r2 IS NULL THEN RAISE EXCEPTION 'm58b_precondition: routing seq 2 is not the active revision'; END IF;
  SELECT id INTO root FROM public.privileged_accounts
   WHERE tier = 'root' AND status = 'active' AND revoked_at IS NULL ORDER BY created_at LIMIT 1;
  IF root IS NULL THEN RAISE EXCEPTION 'm58b_precondition: no active root privileged account'; END IF;
  UPDATE public.intelligence_routing_revisions SET status = 'superseded', superseded_at = clock_timestamp() WHERE id = r2;
  UPDATE public.intelligence_routing_revisions
     SET status = 'active', activated_at = clock_timestamp(), activated_by_privileged_account_id = root
   WHERE id = r3;
  RAISE NOTICE 'migration_58b_applied routing_seq=3 active';
END $m58b$;
COMMIT;
