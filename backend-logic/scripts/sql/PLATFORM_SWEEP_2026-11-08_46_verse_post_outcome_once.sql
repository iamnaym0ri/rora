-- Migration 46 (PLATFORM-SWEEP round 2.2.7; iMac #2219/#2224 PS-FUNC-API-767 and PS-FUNC-API-768; pre-approved):
-- Verse Logs post outcomes (contract verse-post-outcome-log-2026-11-08.3) are recorded ONCE, by the database, on every
-- path.
--
-- 767 (once, atomically): two partial unique indexes on the existing owner log. The API's writer no longer reads before
--   it writes: it inserts, and a duplicate (23505 on one of these indexes) means the entry already exists.
--     verse_owner_audit_post_removed_once    one `verse.post.removed` entry per (Verse, post)
--     verse_owner_audit_post_operation_once  one `verse.post.refused` / `verse.post.failed` entry per (Verse, outcome,
--                                            author operation); rows without an operation (an unkeyed attempt) are
--                                            outside the index, so each such attempt stays its own entry
-- 768 (every path): an AFTER trigger on moderation_subject_state records a post (subject_type 'post', which is also how
--   Showcase and Reader works are moderated) whose visibility becomes `removed`, whoever wrote it: the API's
--   moderation repository, a moderator, the media worker, or a SQL function such as migration 27's
--   reader_work_file_parent_v1. It replaces the API-side hook, so there is one writer for removals. Generic wording
--   only: the entry never carries a reason code, matcher, score or any detection detail; the summary text equals the
--   API's VERSE_POST_OUTCOME_SUMMARIES.removed (the proof checks it).
--   The log is best effort: any failure inside the trigger is a WARNING and never fails or delays the removal.
--   Posts outside a numbered Verse (a predefined Verse's text key, or a Verse that no longer exists) have no owner log
--   and are skipped.
-- Sensitivity: SENSITIVE (owner audit log + a trigger on the moderation state table). Existing tables: two new partial
--   unique indexes on verse_owner_audit_events (no existing row is in their scope: the verse.post.* entries were never
--   deployed) and one new trigger on moderation_subject_state. No column, constraint, RLS or grant change; no backfill;
--   no existing row is rewritten. Locks: SHARE on verse_owner_audit_events while the indexes build (about 1,000 rows),
--   SHARE ROW EXCLUSIVE on moderation_subject_state for CREATE TRIGGER. lock_timeout 5 s.
-- Runtime identity (D-066): no table is created. The removal entries are written by the SECURITY DEFINER trigger
--   function, whatever role removes the post; the refused/failed entries by the API's service_role, as today.
-- Rollback (..._46_verse_post_outcome_once.rollback.sql): drops the trigger, its function and the two indexes. Every
--   owner-log row stays.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$ BEGIN
  IF to_regclass('public.verse_owner_audit_events') IS NULL OR to_regclass('public.moderation_subject_state') IS NULL
     OR to_regclass('public.rora_posts') IS NULL OR to_regclass('public.verses') IS NULL THEN
    RAISE EXCEPTION 'migration_46_requires_owner_log_and_moderation_tables';
  END IF;
  IF to_regclass('public.verse_owner_audit_post_removed_once') IS NOT NULL
     OR to_regclass('public.verse_owner_audit_post_operation_once') IS NOT NULL
     OR EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'verse_post_outcome_removed'
                  AND tgrelid = 'public.moderation_subject_state'::regclass) THEN
    RAISE EXCEPTION 'migration_46_already_applied';
  END IF;
END $$;

CREATE UNIQUE INDEX verse_owner_audit_post_removed_once
  ON public.verse_owner_audit_events (verse_id, target_id)
  WHERE action_type = 'verse.post.removed';

CREATE UNIQUE INDEX verse_owner_audit_post_operation_once
  ON public.verse_owner_audit_events (verse_id, action_type, (metadata ->> 'operation'))
  WHERE action_type IN ('verse.post.refused', 'verse.post.failed') AND metadata ? 'operation';

CREATE FUNCTION public.verse_post_outcome_note_removed_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public' AS $$
DECLARE
  p record;
  v_verse bigint;
  v_surface text;
  v_user bigint;
  v_persona bigint;
BEGIN
  IF NEW.subject_type IS DISTINCT FROM 'post' OR NEW.visibility_state IS DISTINCT FROM 'removed' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND OLD.visibility_state IS NOT DISTINCT FROM 'removed' THEN RETURN NULL; END IF;
  IF NEW.subject_id IS NULL OR NEW.subject_id !~ '^[1-9][0-9]{0,17}$' THEN RETURN NULL; END IF;
  BEGIN
    SELECT r.id, r.verse_id, r.user_id, r.verse_subaccount_id, r.metadata INTO p
      FROM public.rora_posts r WHERE r.id = NEW.subject_id::bigint;
    IF NOT FOUND OR p.verse_id IS NULL OR btrim(p.verse_id) !~ '^[1-9][0-9]{0,9}$' THEN RETURN NULL; END IF;
    v_verse := btrim(p.verse_id)::bigint;
    IF NOT EXISTS (SELECT 1 FROM public.verses v WHERE v.verse_id = v_verse) THEN RETURN NULL; END IF;
    -- The same surfaces as the API: a Showcase work, a Reader work, otherwise a post (display only, never authority).
    v_surface := CASE
      WHEN jsonb_typeof(p.metadata) = 'object'
           AND coalesce(p.metadata -> 'showcase', 'null'::jsonb) NOT IN ('null'::jsonb, 'false'::jsonb, '0'::jsonb, '""'::jsonb)
        THEN 'showcase_work'
      WHEN jsonb_typeof(p.metadata) = 'object'
           AND coalesce(p.metadata -> 'reader', 'null'::jsonb) NOT IN ('null'::jsonb, 'false'::jsonb, '0'::jsonb, '""'::jsonb)
        THEN 'reader_work'
      ELSE 'post' END;
    v_user := CASE WHEN p.user_id > 0 THEN p.user_id END;
    v_persona := CASE WHEN p.verse_subaccount_id > 0 THEN p.verse_subaccount_id END;
    INSERT INTO public.verse_owner_audit_events
      (verse_id, actor_user_id, actor_subaccount_id, action_type, target_type, target_id, summary, metadata)
    VALUES (v_verse, v_user, v_persona, 'verse.post.removed', v_surface, p.id::text,
            'A post was taken down after it was posted. It didn''t meet the rules for posting here.',
            jsonb_build_object('contract', 'verse-post-outcome-log-2026-11-08.3', 'outcome', 'removed', 'surface', v_surface))
    ON CONFLICT (verse_id, target_id) WHERE action_type = 'verse.post.removed' DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    -- Never fail or block the removal because of the owner log. The SQLSTATE only: no row content.
    RAISE WARNING 'verse_post_outcome_note_removed_v1 skipped (%)', SQLSTATE;
  END;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.verse_post_outcome_note_removed_v1() FROM PUBLIC;

CREATE TRIGGER verse_post_outcome_removed
  AFTER INSERT OR UPDATE OF visibility_state ON public.moderation_subject_state
  FOR EACH ROW EXECUTE FUNCTION public.verse_post_outcome_note_removed_v1();

COMMIT;
