-- PLATFORM-SWEEP 29 proof fixture: the LIVE media_admissions write guard, captured read-only on 2026-11-02
-- (pg_get_functiondef inside a READ ONLY transaction as rora_audit_ro; docs/.../evidence/release-2-2-3/guard-fixture.mjs).
--   media_safety_admission_write_guard_v1() md5 48e02fa463eacf1b54258b3112ddc2e7
CREATE OR REPLACE FUNCTION public.media_safety_admission_write_guard_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  IF writer IN ('release','hold','decision') THEN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.state NOT IN ('checking','awaiting_review') OR NEW.human_decision IS NOT NULL OR NEW.assessment IS NOT NULL
       OR NEW.released_at IS NOT NULL OR NEW.decided_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
        DETAIL = 'A new admission starts checking or awaiting_review; decisions and release belong to the database functions.';
    END IF;
    -- Message admissions come only from the insert-hold trigger.
    IF NEW.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
        DETAIL = 'message admissions are created by the database when the message is inserted';
    END IF;
    -- Slot admissions name an allowlisted live field the owner owns; other subjects carry none.
    IF NEW.subject_type IN ('user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar') THEN
      IF NEW.pending_target IS NULL OR public.media_safety_slot_target_check_v1(NEW.subject_type, NEW.subject_id, NEW.pending_target, NEW.owner_user_id) IS NOT NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
          DETAIL = coalesce(public.media_safety_slot_target_check_v1(NEW.subject_type, NEW.subject_id, NEW.pending_target, NEW.owner_user_id), 'slot_target_required');
      END IF;
    ELSIF NEW.pending_target IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden', DETAIL = 'pending_target is for slot subjects only';
    END IF;
    NEW.origin := 'api';
    NEW.admitted_at := clock_timestamp();
    NEW.updated_at := NEW.admitted_at;
    RETURN NEW;
  END IF;
  IF NEW.state IS DISTINCT FROM OLD.state OR NEW.revision IS DISTINCT FROM OLD.revision OR NEW.objects IS DISTINCT FROM OLD.objects
     OR NEW.subject_type IS DISTINCT FROM OLD.subject_type OR NEW.subject_id IS DISTINCT FROM OLD.subject_id
     OR NEW.human_decision IS DISTINCT FROM OLD.human_decision OR NEW.assessment IS DISTINCT FROM OLD.assessment
     OR NEW.released_at IS DISTINCT FROM OLD.released_at OR NEW.decided_at IS DISTINCT FROM OLD.decided_at
     OR NEW.required_capabilities IS DISTINCT FROM OLD.required_capabilities OR NEW.pending_target IS DISTINCT FROM OLD.pending_target THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden';
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $function$
;
