-- PLATFORM_SWEEP migration 71 (REFINEMENT #2708, owner-approved 23 Nov 2026): release the Verse-persona holds that the
-- legacy-picture bug created on the TEST accounts (28, 30), exactly as migration 69 did for account profiles.
--
-- The bug (server #2706/#2708): a persona save fired the old write-time hook (verseModel.js:668, moderateVerseProfile),
-- which queued the persona's live pictures against the whole-persona subject `verse_profile:<subaccountId>`. For a
-- picture on the legacy storage host the worker's per-URL legacy path cannot reach a screened file, records `manual` /
-- `screening_unavailable`, and upserts the persona to `quarantined` / `pending_review` (rora_embed_worker.py). The
-- design holds only the picture slots (`<subaccountId>:<slot>`, verseProfileMediaAdmission.js), never the persona.
--
-- Same signature as migration 69, on `verse_profile`, plus one condition: the owner is test account 28 or 30. A real
-- account's hold is left (`not_a_test_account`) for the coordinator, as are holds whose job used another host
-- (`not_the_legacy_picture_path`, e.g. the canonical internal storage origin), holds with no job, and holds a person
-- decided (`not_a_pending_quarantine`). The release writes what the portal's clear writes (visible / clean with
-- `humanClearedAt`, one system `cleared` moderation event, one system `content_cleared` privilege_audit_log entry,
-- operation_id platform-sweep-migration-71) with the same owner-approved note. Idempotent: a released row is visible.
-- Verify: PLATFORM_SWEEP_2026-11-24_71_release_test_verse_profile_holds.verify.sql (read-only).
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('rora-migration-71-verse-profile-hold-release', 0));
CREATE TEMP TABLE m71_outcome (outcome text NOT NULL, detail text) ON COMMIT DROP;
DO $m71$
DECLARE
  s public.moderation_subject_state;
  last_event public.moderation_events;
  hold_job public.moderation_media_jobs;
  note constant text := 'System error: profile check unavailable (legacy picture path); released with the owner''s approval, 23 Nov';
  prev jsonb; nxt jsonb; why text;
BEGIN
  FOR s IN SELECT * FROM public.moderation_subject_state
            WHERE subject_type = 'verse_profile' AND visibility_state <> 'visible' ORDER BY created_at FOR UPDATE LOOP
    why := NULL; last_event := NULL; hold_job := NULL;
    SELECT * INTO last_event FROM public.moderation_events e
     WHERE e.subject_type = 'verse_profile' AND e.subject_id = s.subject_id ORDER BY e.created_at DESC LIMIT 1;
    SELECT * INTO hold_job FROM public.moderation_media_jobs j
     WHERE j.subject_type = 'verse_profile' AND j.subject_id = s.subject_id AND j.status = 'done'
       AND j.result->'legacy'->>'action' = 'manual' AND j.result->'legacy'->'reasonCodes' = '["screening_unavailable"]'::jsonb
       AND j.updated_at = s.updated_at
     ORDER BY j.id LIMIT 1;
    IF s.visibility_state <> 'quarantined' OR s.decision_state <> 'pending_review' THEN why := 'not_a_pending_quarantine';
    ELSIF s.reason_codes IS DISTINCT FROM '["screening_unavailable"]'::jsonb THEN why := 'other_cause';
    ELSIF s.actioned_by IS NOT NULL OR s.assigned_to IS NOT NULL THEN why := 'a_person_acted';
    ELSIF coalesce(s.metadata, '{}'::jsonb) ? 'admission' THEN why := 'media_admission_marker';
    ELSIF last_event.id IS NULL OR last_event.event_type <> 'auto_quarantined' OR last_event.actor_type <> 'system'
       OR last_event.reason_codes IS DISTINCT FROM '["screening_unavailable"]'::jsonb
       OR last_event.created_at <> s.updated_at THEN why := 'history_differs';
    ELSIF hold_job.id IS NULL OR hold_job.media_url !~ '^https://[a-z0-9]+\.supabase\.co/' THEN why := 'not_the_legacy_picture_path';
    ELSIF EXISTS (SELECT 1 FROM public.child_safety_cases c WHERE c.subject_type = 'verse_profile' AND c.subject_id = s.subject_id
                    AND c.state NOT IN ('resolved', 'closed_no_escalation')) THEN why := 'child_safety_case_open';
    ELSIF EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type = 'verse_profile' AND a.subject_id = s.subject_id
                    AND a.state IN ('checking', 'awaiting_review', 'refused', 'failed')) THEN why := 'media_admission_open';
    ELSIF s.owner_user_id IS DISTINCT FROM 28 AND s.owner_user_id IS DISTINCT FROM 30 THEN why := 'not_a_test_account';
    END IF;
    IF why IS NOT NULL THEN INSERT INTO m71_outcome VALUES ('left', why); CONTINUE; END IF;

    prev := jsonb_build_object('visibility', s.visibility_state, 'decision', s.decision_state, 'note', note);
    nxt := jsonb_build_object('visibility', 'visible', 'decision', 'clean', 'note', note);
    UPDATE public.moderation_subject_state
       SET visibility_state = 'visible', decision_state = 'clean',
           metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('humanClearedAt', to_jsonb(clock_timestamp()), 'humanClearedBy', NULL),
           updated_at = clock_timestamp()
     WHERE id = s.id;
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes)
    VALUES ('verse_profile', s.subject_id, 'cleared', 'system', NULL, prev, nxt, '[]'::jsonb);
    INSERT INTO public.privilege_audit_log (actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload,
                                            step_up_verified, operation_id)
    VALUES ('system', NULL, NULL, 'content_cleared', 'content', 'verse_profile:' || s.subject_id,
            jsonb_build_object('subjectType', 'verse_profile', 'previousState', prev, 'newState', nxt, 'reasonCodes', '[]'::jsonb, 'note', note),
            false, 'platform-sweep-migration-71');
    INSERT INTO m71_outcome VALUES ('released', NULL);
  END LOOP;
END $m71$;
SELECT outcome, coalesce(detail, '') AS detail, count(*) AS n FROM m71_outcome GROUP BY 1, 2 ORDER BY 1, 2;
COMMIT;
