-- Rollback for MEDIA_SAFETY_2026-10-06_13_child_safety.sql.
--
-- Drops the reporting outbox and its functions, the one-open-case index and
-- the three provenance columns, and restores production's subject-type CHECK. Run after the rollback of 14. Refuses
-- while the outbox holds any row or a case has a provenance value recorded,
-- unless the operator says so for this transaction:
--   SET rora.media_safety_rollback_discard = 'yes';
-- (these are child-safety records; discarding them is a person's decision).
--
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_13_child_safety.rollback.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE present boolean := false; recorded boolean := false;
BEGIN
  -- A case on a slot surface cannot survive the narrower CHECK: never discarded silently.
  IF EXISTS (SELECT 1 FROM public.child_safety_cases WHERE subject_type IN ('board_cover','verse_visual','verse_resource','main_group_avatar')) THEN
    RAISE EXCEPTION 'child_safety_cases_on_slot_surfaces: cases exist on board_cover/verse_visual/verse_resource/main_group_avatar; they must be resolved and kept, so this rollback cannot narrow the subject types';
  END IF;
  IF to_regclass('public.child_safety_report_submissions') IS NOT NULL THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.child_safety_report_submissions)' INTO present;
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'child_safety_cases' AND column_name = 'origin') THEN
    EXECUTE 'SELECT EXISTS (SELECT 1 FROM public.child_safety_cases WHERE origin IS NOT NULL OR resolved_by IS NOT NULL OR acknowledged_by IS NOT NULL)' INTO recorded;
  END IF;
  IF coalesce(current_setting('rora.media_safety_rollback_discard', true), '') <> 'yes' AND (present OR recorded) THEN
    RAISE EXCEPTION 'child_safety_records_present: set rora.media_safety_rollback_discard=yes to discard them';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.transition_child_safety_report_submission_v1(uuid, text[], text, uuid, uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.prepare_child_safety_report_submission_v1(text, uuid, uuid, uuid, jsonb, text);
DROP FUNCTION IF EXISTS public.transition_child_safety_report_submission_v1(uuid, text[], text, uuid, text, jsonb);
DROP FUNCTION IF EXISTS public.prepare_child_safety_report_submission_v1(text, uuid, uuid, jsonb, text);
DROP FUNCTION IF EXISTS public.child_safety_operator_session_v1(uuid, uuid);
DROP TABLE IF EXISTS public.child_safety_report_submissions;
DROP INDEX IF EXISTS public.child_safety_cases_one_open_per_subject;
ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_acknowledged_by_fkey;
ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_resolved_by_fkey;
ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_origin_check;
ALTER TABLE public.child_safety_cases DROP COLUMN IF EXISTS acknowledged_by;
ALTER TABLE public.child_safety_cases DROP COLUMN IF EXISTS resolved_by;
ALTER TABLE public.child_safety_cases DROP COLUMN IF EXISTS origin;

-- production's subject-type CHECK, exactly (refused above if a case uses a new type).
ALTER TABLE public.child_safety_cases DROP CONSTRAINT IF EXISTS child_safety_cases_subject_type_check;
ALTER TABLE public.child_safety_cases ADD CONSTRAINT child_safety_cases_subject_type_check
  CHECK (subject_type = ANY (ARRAY['post'::text, 'comment'::text, 'seed_asset'::text, 'main_dm_message'::text, 'verse_dm_message'::text,
    'verse_chat_message'::text, 'user_profile'::text, 'verse_profile'::text]));

COMMIT;
