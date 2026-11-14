-- Release 2.2.18, owner item 15, grant step P15: re-run the held Verse profile pictures through both layers.
--
-- What is held (read-only, 13 Nov 20:16Z): the only two verse_profile admissions ever made (one picture, one banner,
-- the owner's test account on the A16), both awaiting_review with hold_reason screening_unavailable, because their
-- admission object had no bucket and no key (the upload helper's reshaped result; fixed in the 2.2.18 API), so the
-- worker answered object_reference_missing and the slot waited for a person. Their staged objects are intact
-- (stored, the admitted digest, the same owner, not deleted).
--
-- The re-run is exactly what the fixed API does for a new upload of those same bytes: one NEW admission per slot,
-- state checking, the same subject, owner, capability and pending target, the same object now naming its stored
-- bucket and key, and a salted revision (as admitSlotMedia salts a repeat of the same bytes). The database's own
-- triggers then supersede the held admission (media_safety_admission_supersede_v1) and queue the job
-- (media_safety_admission_job_v1); the worker screens it: layer 1 already ran at upload (known-content and
-- child-safety matching, before the bytes were stored), layer 2 is SafeSearch under the 8 Nov rule (refused only
-- when certain; published when unsure or uncheckable), and the database releases or refuses it. No person.
--
-- Touches ONLY a verse_profile admission that is awaiting_review for screening_unavailable whose one object failed
-- object_reference_missing, with no human decision, and whose staged object is stored with the admitted digest by the
-- same owner. A slot held for any other reason (a layer-1 or child-safety reason included) is never selected. Fails
-- closed unless exactly the expected number of slots qualifies.
--   psql -v expected=2 -f verse-profile-rerun.sql     (inside the DB container, as postgres)
\set ON_ERROR_STOP 1
BEGIN;
SET LOCAL lock_timeout = '5s';
-- psql does not substitute variables inside DO bodies: the expected count travels as a transaction setting.
SELECT set_config('p15.expected', :'expected', true);
CREATE TEMP TABLE p15_candidates ON COMMIT DROP AS
SELECT a.id AS held_id, a.subject_type, a.subject_id, a.revision, a.owner_user_id, a.required_capabilities, a.pending_target,
       (a.objects->0) || jsonb_build_object('bucket', o.bucket, 'objectKey', o.object_key) AS object
  FROM public.media_admissions a
  JOIN public.owned_media_objects o ON o.id::text = a.objects->0->>'objectId'
 WHERE a.subject_type = 'verse_profile'
   AND a.state = 'awaiting_review'
   AND a.hold_reason = 'screening_unavailable'
   AND a.human_decision IS NULL
   AND jsonb_array_length(a.objects) = 1
   AND (a.objects->0->>'bucket') IS NULL AND (a.objects->0->>'objectKey') IS NULL
   AND a.assessment->'objects'->0->'capabilities'->'suitability.image'->'error'->>'code' = 'object_reference_missing'
   AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(a.assessment->'decision'->'reasonCodes', '[]'::jsonb)) r
                    WHERE r #>> '{}' <> 'screening_unavailable')
   AND o.deleted_at IS NULL AND o.owner_user_id = a.owner_user_id AND o.bucket IS NOT NULL AND o.object_key IS NOT NULL
   AND EXISTS (SELECT 1 FROM public.media_upload_stages s
                WHERE s.object_id = o.id AND s.status IN ('stored', 'published') AND s.sha256 = a.objects->0->>'sha256');
DO $$
DECLARE n int := (SELECT count(*) FROM p15_candidates); expected int := current_setting('p15.expected')::int;
BEGIN
  IF n <> expected THEN RAISE EXCEPTION 'p15_unexpected_candidates: % (expected %)', n, expected; END IF;
END $$;
INSERT INTO public.media_admissions (subject_type, subject_id, revision, owner_user_id, state, required_capabilities, objects, hold_reason, pending_target)
SELECT subject_type, subject_id, encode(sha256(convert_to(revision || ':release-2218-p15-rerun', 'UTF8')), 'hex'), owner_user_id,
       'checking', required_capabilities, jsonb_build_array(object), NULL, pending_target
  FROM p15_candidates;
DO $$
DECLARE superseded int; queued int; fresh int; expected int := current_setting('p15.expected')::int;
BEGIN
  SELECT count(*) INTO superseded FROM public.media_admissions a JOIN p15_candidates c ON c.held_id = a.id WHERE a.state = 'superseded';
  SELECT count(*) INTO fresh FROM public.media_admissions a JOIN p15_candidates c ON c.subject_id = a.subject_id
   WHERE a.subject_type = 'verse_profile' AND a.state = 'checking' AND a.objects->0->>'bucket' IS NOT NULL AND a.objects->0->>'objectKey' IS NOT NULL;
  SELECT count(*) INTO queued FROM public.moderation_media_jobs j JOIN public.media_admissions a ON a.id = j.admission_id
    JOIN p15_candidates c ON c.subject_id = a.subject_id WHERE a.state = 'checking' AND j.status = 'pending';
  IF superseded <> expected OR fresh <> expected OR queued <> expected THEN
    RAISE EXCEPTION 'p15_postcondition: superseded % fresh % queued % (expected %)', superseded, fresh, queued, expected;
  END IF;
  RAISE NOTICE 'p15_ok: % slot(s) re-admitted, % held admission(s) superseded, % job(s) queued', fresh, superseded, queued;
END $$;
COMMIT;
