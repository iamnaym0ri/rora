-- Rollback of PLATFORM_SWEEP 01 (CHILD-SAFETY-L1 evidence). Data-preserving:
-- it REFUSES while any evidence or access-log row exists (evidence under a
-- legal hold is never dropped by a rollback; removing it is a deliberate owner
-- decision after preserve_until). With no rows it removes the functions and
-- tables and narrows the subject_type CHECK back only if no case uses
-- 'upload_admission'. The `child-safety-evidence` bucket is kept (it may hold
-- sealed objects, and storage objects are removed only through the fenced gate).
-- Before rolling back the CODE, note: the admission stage expects these
-- functions; roll the API back to the previous deployment first. While any
-- evidence exists this rollback refuses, so the database-level hold guard
-- (rora_child_safety_hold_guard) stays in force for every code version.
-- Order: 04's rollback first (this one refuses while 04's table exists).
BEGIN ISOLATION LEVEL READ COMMITTED;
SET LOCAL lock_timeout = '5s';
-- PS-SEC-DB-063 lock-first: begin
-- Every table the guard below reads is locked ACCESS EXCLUSIVE first and held until COMMIT, so a write
-- still in flight must finish before the guard reads (it then sees the row and refuses), or the lock is
-- not obtained within lock_timeout and nothing changes. READ COMMITTED (forced above) gives the guard a
-- fresh snapshot after the locks are held. A table that is absent is skipped, as the guard skips it.
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['public.child_safety_known_content_evidence', 'public.child_safety_evidence_access_log', 'public.child_safety_cases'] LOOP
    IF to_regclass(t) IS NOT NULL THEN EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', t); END IF;
  END LOOP;
END $$;
-- PS-SEC-DB-063 lock-first: end
DO $$
BEGIN
  IF to_regclass('public.child_safety_known_content_pending') IS NOT NULL THEN
    RAISE EXCEPTION 'migration_04_present: roll back 04 (the database evidence fallback) first';
  END IF;
  IF to_regclass('public.child_safety_known_content_evidence') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.child_safety_known_content_evidence) THEN
    RAISE EXCEPTION 'known_content_evidence_present: refusing to drop evidence under legal hold';
  END IF;
  IF to_regclass('public.child_safety_evidence_access_log') IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.child_safety_evidence_access_log) THEN
    RAISE EXCEPTION 'evidence_access_log_present: refusing to drop the access record';
  END IF;
  IF EXISTS (SELECT 1 FROM public.child_safety_cases WHERE subject_type = 'upload_admission') THEN
    RAISE EXCEPTION 'upload_admission_cases_present: refusing to narrow the subject_type check';
  END IF;
END $$;
DROP TRIGGER IF EXISTS rora_child_safety_hold_guard ON public.rora;
DROP FUNCTION IF EXISTS public.child_safety_hold_guard_v1();
DROP FUNCTION IF EXISTS public.known_content_alert_states_v1(text[]);
DROP FUNCTION IF EXISTS public.finish_known_content_alert_v1(bigint, boolean, text);
DROP FUNCTION IF EXISTS public.claim_known_content_alerts_v1(integer);
DROP FUNCTION IF EXISTS public.mark_known_content_bytes_preserved_v1(uuid, text);
DROP FUNCTION IF EXISTS public.known_content_match_status_v1(uuid);
DROP FUNCTION IF EXISTS public.export_known_content_evidence_v1(uuid, uuid, uuid, text);
DROP FUNCTION IF EXISTS public.account_child_safety_hold_v1(bigint);
DROP FUNCTION IF EXISTS public.record_known_content_match_v1(uuid, bigint, jsonb, jsonb);
DROP TABLE IF EXISTS public.child_safety_known_content_alerts;
DROP TABLE IF EXISTS public.child_safety_evidence_access_log;
DROP TABLE IF EXISTS public.child_safety_known_content_evidence;
-- The seal validators (iMac review PS-SAFE-API-714) go after the tables whose CHECKs use them.
DROP FUNCTION IF EXISTS public.known_content_seal_digest_v1(jsonb);
DROP FUNCTION IF EXISTS public.known_content_seal_envelope_valid_v1(jsonb);
ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_subject_type_check;
ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_subject_type_check
  CHECK (subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text,
    'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text,
    'board_cover'::text, 'verse_visual'::text, 'verse_resource'::text, 'main_group_avatar'::text]));
COMMIT;
