-- PLATFORM_SWEEP migration 72 (REFINEMENT #2713/#2714, coordinator under the owner's approval to "release holds the bug
-- created", 24 Nov 2026): release the last two Verse-persona holds the whole-persona hook made, as migrations 69 and 71 did.
--
-- Server #2708 found two holds migration 71 left because they were not on a test account:
--   #7  a real account's persona, held 23 Nov 19:18:09.970Z. Its picture and banner had been admitted on their slot
--       subjects (`<subaccountId>:pfp`, `<subaccountId>:banner`) 20 s and 11 s earlier with decision `release` and no
--       reason codes. The persona save then fired the old hook (verseModel.js:668), which queued the same pictures under
--       the whole persona; their canonical stored URL is the internal storage gateway, which the worker's per-URL legacy
--       path cannot resolve, so it recorded `manual` / `screening_unavailable` and held the whole persona. The design
--       never holds the persona (verseProfileMediaAdmission.js).
--   #5  an orphan: the persona and its account are deleted (no persona row, no owner), the jobs went with the deletion,
--       and the hold row is left with its one system `auto_quarantined` event (14 Nov 06:05:57.289Z). Released for
--       tidiness: it hides nothing that still exists.
--
-- The checks are migration 71's, minus the test-account condition and with each hold's own evidence instead of the
-- legacy-host job: a pending quarantine carrying only `screening_unavailable`, nobody acted or was assigned, no admission
-- marker, the latest event the system's `auto_quarantined` on that one code at the hold instant, no open child-safety
-- case, no open admission on the whole persona. Then, pinned to each hold's instant (to the millisecond):
--   #7  a done `manual` / `screening_unavailable` job at the hold instant on the internal storage gateway; at least one
--       slot admission released in the 10 minutes before the hold, every one of them with the worker's decision
--       (`assessment.decision`) `release` and no reason codes; no slot admission open, refused or failed;
--   #5  no job at all, no persona row, no owner account, and exactly one moderation event.
-- Anything else is left and counted with its reason. More than 2 releases aborts the whole migration.
-- The release writes what the portal's clear writes (visible / clean with `humanClearedAt`, one system `cleared`
-- moderation event, one system `content_cleared` privilege_audit_log entry, operation_id platform-sweep-migration-72),
-- with migrations 69/71's owner-approved note. Idempotent: a released row is visible and is not read again.
-- Verify: PLATFORM_SWEEP_2026-11-24_72_release_remaining_verse_profile_holds.verify.sql (read-only).
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('rora-migration-72-verse-profile-hold-release', 0));
CREATE TEMP TABLE m72_outcome (outcome text NOT NULL, detail text) ON COMMIT DROP;
DO $m72$
DECLARE
  s public.moderation_subject_state;
  last_event public.moderation_events;
  note constant text := 'System error: profile check unavailable (legacy picture path); released with the owner''s approval, 23 Nov';
  hold7 constant timestamptz := '2026-11-23T19:18:09.970Z';
  hold5 constant timestamptz := '2026-11-14T06:05:57.289Z';
  prev jsonb; nxt jsonb; why text; n_released int := 0;
BEGIN
  FOR s IN SELECT * FROM public.moderation_subject_state
            WHERE subject_type = 'verse_profile' AND visibility_state <> 'visible' ORDER BY created_at FOR UPDATE LOOP
    why := NULL; last_event := NULL;
    SELECT * INTO last_event FROM public.moderation_events e
     WHERE e.subject_type = 'verse_profile' AND e.subject_id = s.subject_id ORDER BY e.created_at DESC LIMIT 1;
    IF s.visibility_state <> 'quarantined' OR s.decision_state <> 'pending_review' THEN why := 'not_a_pending_quarantine';
    ELSIF s.reason_codes IS DISTINCT FROM '["screening_unavailable"]'::jsonb THEN why := 'other_cause';
    ELSIF s.actioned_by IS NOT NULL OR s.assigned_to IS NOT NULL THEN why := 'a_person_acted';
    ELSIF coalesce(s.metadata, '{}'::jsonb) ? 'admission' THEN why := 'media_admission_marker';
    ELSIF last_event.id IS NULL OR last_event.event_type <> 'auto_quarantined' OR last_event.actor_type <> 'system'
       OR last_event.reason_codes IS DISTINCT FROM '["screening_unavailable"]'::jsonb
       OR last_event.created_at <> s.updated_at THEN why := 'history_differs';
    ELSIF EXISTS (SELECT 1 FROM public.child_safety_cases c WHERE c.subject_type = 'verse_profile' AND c.subject_id = s.subject_id
                    AND c.state NOT IN ('resolved', 'closed_no_escalation')) THEN why := 'child_safety_case_open';
    ELSIF EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type = 'verse_profile' AND a.subject_id = s.subject_id
                    AND a.state IN ('checking', 'awaiting_review', 'refused', 'failed')) THEN why := 'media_admission_open';
    ELSIF s.updated_at >= hold7 AND s.updated_at < hold7 + interval '1 millisecond' THEN
      -- #7: the internal-origin job at the hold instant, and the persona's pictures passed on their slots just before.
      IF NOT EXISTS (SELECT 1 FROM public.moderation_media_jobs j
                      WHERE j.subject_type = 'verse_profile' AND j.subject_id = s.subject_id AND j.status = 'done'
                        AND j.result->'legacy'->>'action' = 'manual' AND j.result->'legacy'->'reasonCodes' = '["screening_unavailable"]'::jsonb
                        AND j.updated_at = s.updated_at
                        AND j.media_url ~ '^http://[a-z0-9-]+\.railway\.internal(:[0-9]+)?/storage/v1/object/public/') THEN
        why := 'not_the_internal_origin_job';
      ELSIF NOT EXISTS (SELECT 1 FROM public.media_admissions a
                         WHERE a.subject_type = 'verse_profile' AND a.subject_id LIKE s.subject_id || ':%' AND a.state = 'released'
                           AND a.released_at BETWEEN s.updated_at - interval '10 minutes' AND s.updated_at
                           AND a.assessment->'decision'->>'action' = 'release' AND a.assessment->'decision'->'reasonCodes' = '[]'::jsonb) THEN
        why := 'no_slot_admission_passed';
      ELSIF EXISTS (SELECT 1 FROM public.media_admissions a
                     WHERE a.subject_type = 'verse_profile' AND a.subject_id LIKE s.subject_id || ':%'
                       AND (a.state IN ('checking', 'awaiting_review', 'refused', 'failed')
                            OR (a.state = 'released' AND a.released_at BETWEEN s.updated_at - interval '10 minutes' AND s.updated_at
                                AND (a.assessment->'decision'->>'action' IS DISTINCT FROM 'release'
                                     OR a.assessment->'decision'->'reasonCodes' IS DISTINCT FROM '[]'::jsonb)))) THEN
        why := 'slot_admission_not_clean';
      END IF;
    ELSIF s.updated_at >= hold5 AND s.updated_at < hold5 + interval '1 millisecond' THEN
      -- #5: the orphan of a deleted account: nothing left but the hold row and its one event.
      IF EXISTS (SELECT 1 FROM public.moderation_media_jobs j WHERE j.subject_type = 'verse_profile' AND j.subject_id = s.subject_id) THEN
        why := 'orphan_has_a_job';
      ELSIF EXISTS (SELECT 1 FROM public.verse_sub_accounts v WHERE v.id::text = s.subject_id) THEN why := 'orphan_persona_exists';
      ELSIF s.owner_user_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.user_profiles u WHERE u.user_id = s.owner_user_id) THEN
        why := 'orphan_owner_exists';
      ELSIF (SELECT count(*) FROM public.moderation_events e WHERE e.subject_type = 'verse_profile' AND e.subject_id = s.subject_id) <> 1 THEN
        why := 'orphan_history_differs';
      END IF;
    ELSE why := 'not_named_by_the_coordinator';
    END IF;
    IF why IS NOT NULL THEN INSERT INTO m72_outcome VALUES ('left', why); CONTINUE; END IF;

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
            false, 'platform-sweep-migration-72');
    n_released := n_released + 1;
    INSERT INTO m72_outcome VALUES ('released', NULL);
  END LOOP;
  IF n_released > 2 THEN RAISE EXCEPTION 'migration 72 would release % holds; at most 2 are named', n_released; END IF;
END $m72$;
SELECT outcome, coalesce(detail, '') AS detail, count(*) AS n FROM m72_outcome GROUP BY 1, 2 ORDER BY 1, 2;
COMMIT;
