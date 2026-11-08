-- Rollback of migration 46 (PLATFORM-SWEEP round 2.2.7, Verse Logs once-only recording). Data-preserving: drops the
-- removal trigger, its function and the two once-only indexes; every verse_owner_audit_events row stays (an entry
-- already written remains the owner's record). After it, removals are no longer logged by the database and the API's
-- refused/failed writer is no longer de-duplicated (both fail open to "more entries", never to a lost removal).
-- Lock-first: the moderation state table (no new removal starts mid-rollback), then the owner log.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.moderation_subject_state IN SHARE ROW EXCLUSIVE MODE;
LOCK TABLE public.verse_owner_audit_events IN SHARE ROW EXCLUSIVE MODE;
DROP TRIGGER IF EXISTS verse_post_outcome_removed ON public.moderation_subject_state;
DROP FUNCTION IF EXISTS public.verse_post_outcome_note_removed_v1();
DROP INDEX IF EXISTS public.verse_owner_audit_post_removed_once;
DROP INDEX IF EXISTS public.verse_owner_audit_post_operation_once;
COMMIT;
