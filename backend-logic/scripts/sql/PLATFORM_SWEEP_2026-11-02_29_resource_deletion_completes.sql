-- PLATFORM-SWEEP 29 (release 2.2.3; PS-FUNC-API-070, P2, and the PS-FUNC-ADMIN-069 extension, P3): a deleted Verse
-- resource's cleanup can finish, and its open media check settles.
--
-- 1. THE STUCK REMOVAL (070; live R2.2.2: 3 open media_removal_steps, 0 completed, 161 retries 'kind=resource
--    media_cleanup_failed'). completeResourceMediaRemoval (verseResourceService.js) removes the bytes, waits for the
--    purge checkpoint, deletes the placement links, then scrubs the soft-deleted row (title '[deleted]', url,
--    description, storage_* and file facts NULL, metadata {cleanupStatus, bytesDisposition}). That last UPDATE always
--    fails the live CHECK verse_resources_content_chk (2026-06-20_verse_resources.sql), which requires a file, image or
--    pdf row to keep a non-empty storage_object_key, a link row a url and a text row a description or metadata.body,
--    whatever its status. So the step retries forever and no resource deletion has ever completed (the cleanup code
--    is from 26 Aug; the first deletions to reach it are the three on R2.2.2). The bytes are removed BEFORE the
--    scrub (a deleted row's reference is inactive, so begin_media_storage_removal_v1 answers 'removing'), and every
--    retry repeats that step idempotently.
--    CHANGE: the CHECK keeps its exact live expression for every row that is not deleted, and a row whose status is
--    'deleted' may be content-free:  CHECK ((<live expression>) OR (status = 'deleted')).
--    Every existing row satisfied the old expression, so it satisfies the new one (validated in the same step).
--    After this, the next claim of each open step completes it (bytes step idempotent; checkpoint already reached;
--    links none; the scrub passes) with NO manual write, under the R2.2.2 API or later.
--
-- 2. THE OPEN CHECK OF A DELETED FILE (069 extension; live: 1 media_admissions row 'awaiting_review' /
--    'screening_unavailable', admitted 04:51:56-04:52:03Z = grant smoke S5's Reader work-file stage, discarded at
--    04:52:02Z). A discard or deletion removes the resource and its bytes, but nothing settles the resource's
--    admission: the worker can no longer screen the removed object, holds it 'screening_unavailable' for a person,
--    and it stays in the review queue for content that no longer exists. (Messages already settle: the release
--    function cancels a message admission whose subject is gone.)
--    CHANGE: settle_deleted_resource_admission_v1, AFTER UPDATE OF status ON verse_resources, when a row becomes
--    'deleted': its verse_resource admission that is still 'checking', or 'awaiting_review' ONLY for an operational
--    reason (screening_unavailable, required_capability_unavailable, coverage_incomplete, unsupported_media_class,
--    external_media_unverified), and not child-safety restricted (media_safety_admission_restricted_v1), becomes
--    'cancelled' (decided_at set) and its pending media jobs 'skipped' (reason subject_deleted), as the release
--    function does for a missing message. A hold for a classifier result (e.g. adult_policy_violation), a person's
--    hold, a refusal, and anything child-safety restricted are NOT touched: those stay with a person or the case.
--    It writes as the database's 'release' writer (the media_admissions write guard's own rule).
--
-- 3. BACKFILL (SENSITIVE: rewrites existing rows; pre-approved migration class, listed separately in the proposal):
--    the same settle for admissions of resources that are ALREADY deleted. Expected live: exactly 1 row (the S5 stage
--    above); the grant session reads the count first (read-only) and records the NOTICE count.
--
-- LOCKS. ACCESS EXCLUSIVE on verse_resources for the constraint swap and trigger creation only (a small table;
-- lock_timeout 5s; the CHECK validation reads every row once). No column change; no row of verse_resources changes.
-- GUARD. The live constraint definition must hash to e3cc54e42e29517b4b218b103459d1bf (read 2 Nov 2026); a
-- definition already carrying the 'deleted' exemption is left as it is (NOTICE); anything else refuses and changes
-- nothing.
-- COMPATIBILITY. R2.2.2 and later APIs: unchanged writes succeed as before; the scrub now succeeds.
-- VERIFY (grant session, read-only): pg_get_constraintdef = the new definition; the trigger and function exist
-- (SECURITY DEFINER, EXECUTE for no API role); media_removal_steps open 0 after the scheduler's next runs; the
-- awaiting_review verse_resource admissions on deleted resources 0; D-066: the API's own scheduler completes the open
-- steps (logs 'Media cleanup' without kind=resource failures).
-- ROLLBACK: ..._29_resource_deletion_completes.rollback.sql (lock first; restores the live CHECK, NOT VALID when
-- scrubbed rows exist so no row is lost; drops the trigger and function; cancelled admissions stay cancelled).
-- Proof: tests/resourceDeletionCompletes.pgproof.mjs.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.verse_resources IN ACCESS EXCLUSIVE MODE;

DO $migration$
DECLARE
  def text;
  live_md5 constant text := 'e3cc54e42e29517b4b218b103459d1bf';
BEGIN
  SELECT pg_get_constraintdef(c.oid) INTO def FROM pg_constraint c
   WHERE c.conrelid = 'public.verse_resources'::regclass AND c.conname = 'verse_resources_content_chk';
  IF def IS NULL THEN
    RAISE EXCEPTION 'PS-SWEEP 29 refused: verse_resources_content_chk is missing';
  END IF;
  -- A constraint this file's rollback restored as NOT VALID (scrubbed rows were kept) is the same live rule.
  def := regexp_replace(def, ' NOT VALID$', '');
  IF position('''deleted''::text' IN def) > 0 THEN
    RAISE NOTICE 'PS-SWEEP 29: verse_resources_content_chk already exempts deleted rows; constraint unchanged';
  ELSIF md5(def) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 29 refused: verse_resources_content_chk md5 is % (expected %); the live constraint drifted', md5(def), live_md5;
  ELSE
    EXECUTE 'ALTER TABLE public.verse_resources DROP CONSTRAINT verse_resources_content_chk';
    EXECUTE format('ALTER TABLE public.verse_resources ADD CONSTRAINT verse_resources_content_chk CHECK ((%s) OR (status = %L))',
      substr(def, 7), 'deleted');
  END IF;
END
$migration$;

CREATE OR REPLACE FUNCTION public.settle_deleted_resource_admission_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
  a record;
BEGIN
  IF NEW.status IS DISTINCT FROM 'deleted' OR OLD.status IS NOT DISTINCT FROM 'deleted' THEN RETURN NULL; END IF;
  FOR a IN SELECT ma.id FROM public.media_admissions ma
            WHERE ma.subject_type = 'verse_resource' AND ma.subject_id = NEW.id::text
              AND (ma.state = 'checking'
                   OR (ma.state = 'awaiting_review' AND ma.human_decision IS NULL
                       AND ma.hold_reason IN ('screening_unavailable','required_capability_unavailable','coverage_incomplete',
                                              'unsupported_media_class','external_media_unverified')))
            FOR UPDATE LOOP
    -- Child-safety restricted checks stay open for the case (L4); nothing here touches them.
    IF coalesce(public.media_safety_admission_restricted_v1(a.id), true) THEN CONTINUE; END IF;
    PERFORM set_config('rora.media_safety_writer', 'release', true);
    UPDATE public.media_admissions SET state = 'cancelled', decided_at = coalesce(decided_at, clock_timestamp()) WHERE id = a.id;
    UPDATE public.moderation_media_jobs SET status = 'skipped', updated_at = now(),
           result = coalesce(result, '{}'::jsonb) || jsonb_build_object('reason', 'subject_deleted')
     WHERE admission_id = a.id AND status = 'pending';
    PERFORM set_config('rora.media_safety_writer', writer, true);
  END LOOP;
  RETURN NULL;
END
$function$;
REVOKE ALL ON FUNCTION public.settle_deleted_resource_admission_v1() FROM PUBLIC, anon, authenticated, service_role;
COMMENT ON FUNCTION public.settle_deleted_resource_admission_v1() IS
  'PS-SWEEP 29 (069 extension): a deleted resource''s still-checking or operationally held admission is cancelled; classifier holds, person holds, refusals and child-safety restricted checks are untouched.';

DROP TRIGGER IF EXISTS settle_deleted_resource_admission ON public.verse_resources;
CREATE TRIGGER settle_deleted_resource_admission AFTER UPDATE OF status ON public.verse_resources
  FOR EACH ROW EXECUTE FUNCTION public.settle_deleted_resource_admission_v1();

-- 3. Backfill (SENSITIVE, listed separately): admissions of resources that are already deleted.
DO $backfill$
DECLARE
  writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
  a record;
  settled int := 0;
BEGIN
  FOR a IN SELECT ma.id FROM public.media_admissions ma
             JOIN public.verse_resources r ON r.id::text = ma.subject_id
            WHERE ma.subject_type = 'verse_resource' AND r.status = 'deleted'
              AND (ma.state = 'checking'
                   OR (ma.state = 'awaiting_review' AND ma.human_decision IS NULL
                       AND ma.hold_reason IN ('screening_unavailable','required_capability_unavailable','coverage_incomplete',
                                              'unsupported_media_class','external_media_unverified')))
            FOR UPDATE OF ma LOOP
    IF coalesce(public.media_safety_admission_restricted_v1(a.id), true) THEN CONTINUE; END IF;
    PERFORM set_config('rora.media_safety_writer', 'release', true);
    UPDATE public.media_admissions SET state = 'cancelled', decided_at = coalesce(decided_at, clock_timestamp()) WHERE id = a.id;
    UPDATE public.moderation_media_jobs SET status = 'skipped', updated_at = now(),
           result = coalesce(result, '{}'::jsonb) || jsonb_build_object('reason', 'subject_deleted')
     WHERE admission_id = a.id AND status = 'pending';
    PERFORM set_config('rora.media_safety_writer', writer, true);
    settled := settled + 1;
  END LOOP;
  RAISE NOTICE 'PS-SWEEP 29 backfill: % admission(s) of deleted resources settled', settled;
END
$backfill$;

COMMIT;
