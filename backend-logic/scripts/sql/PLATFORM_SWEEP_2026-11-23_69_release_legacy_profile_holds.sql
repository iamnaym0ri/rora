-- PLATFORM_SWEEP migration 69 (REFINEMENT #2697, owner-approved 23 Nov 2026): release the account-profile holds that the
-- legacy-picture bug created (server #2684/#2690).
--
-- The bug: a profile update fired the old write-time hook (identityService.js:625-634), which queued the account's
-- live pictures against the account-level subject `user_profile:<id>`. For a picture still on the legacy storage host
-- the worker's legacy per-URL path cannot reach a screened file, records `manual` / `screening_unavailable`, and upserts
-- the profile to `quarantined` / `pending_review` (rora_embed_worker.py:1780-1851). An account-level hold silences every
-- DM notification to and from the account. No person decided any of these holds.
--
-- What this does, for each `user_profile` row that is not visible: release it ONLY when every part of that signature
-- holds, and leave it (counted, with the reason) otherwise:
--   * quarantined / pending_review, reason codes exactly ["screening_unavailable"];
--   * nobody acted on it (actioned_by and assigned_to empty), no media admission marker;
--   * its latest moderation event is the system's auto_quarantined ["screening_unavailable"], written at the moment
--     the hold was (created_at = the row's updated_at);
--   * the job that wrote it is a done legacy job (`manual`, ["screening_unavailable"]) for a URL on the legacy
--     storage host (*.supabase.co), finished at that same moment;
--   * no open child-safety case and no open media admission on the subject.
-- The release writes what the portal's clear writes for such a subject (privilegeRouter.js /actions/clear →
-- applyGuardedContentDecision, recordPrivilegedEvent, recordDecisionAudit): the row becomes visible / clean with
-- `humanClearedAt` (a person, the owner, approved it), one `cleared` moderation event and one `content_cleared`
-- privilege_audit_log entry with the note below in both states. The actor is the SYSTEM (actor_type 'system',
-- actor_kind 'system'), because no privileged session performed it; the note carries the owner's approval.
-- Idempotent: a released row is visible, so a second run finds nothing to release.
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('rora-migration-69-profile-hold-release', 0));
CREATE TEMP TABLE m69_outcome (outcome text NOT NULL, detail text) ON COMMIT DROP;
DO $m69$
DECLARE
  s public.moderation_subject_state;
  last_event public.moderation_events;
  hold_job public.moderation_media_jobs;
  note constant text := 'System error: profile check unavailable (legacy picture path); released with the owner''s approval, 23 Nov';
  prev jsonb; nxt jsonb; why text;
BEGIN
  FOR s IN SELECT * FROM public.moderation_subject_state
            WHERE subject_type = 'user_profile' AND visibility_state <> 'visible' ORDER BY created_at FOR UPDATE LOOP
    why := NULL; last_event := NULL; hold_job := NULL;
    SELECT * INTO last_event FROM public.moderation_events e
     WHERE e.subject_type = 'user_profile' AND e.subject_id = s.subject_id ORDER BY e.created_at DESC LIMIT 1;
    SELECT * INTO hold_job FROM public.moderation_media_jobs j
     WHERE j.subject_type = 'user_profile' AND j.subject_id = s.subject_id AND j.status = 'done'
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
    ELSIF EXISTS (SELECT 1 FROM public.child_safety_cases c WHERE c.subject_type = 'user_profile' AND c.subject_id = s.subject_id
                    AND c.state NOT IN ('resolved', 'closed_no_escalation')) THEN why := 'child_safety_case_open';
    ELSIF EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type = 'user_profile' AND a.subject_id = s.subject_id
                    AND a.state IN ('checking', 'awaiting_review', 'refused', 'failed')) THEN why := 'media_admission_open';
    END IF;
    IF why IS NOT NULL THEN INSERT INTO m69_outcome VALUES ('left', why); CONTINUE; END IF;

    prev := jsonb_build_object('visibility', s.visibility_state, 'decision', s.decision_state, 'note', note);
    nxt := jsonb_build_object('visibility', 'visible', 'decision', 'clean', 'note', note);
    UPDATE public.moderation_subject_state
       SET visibility_state = 'visible', decision_state = 'clean',
           metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('humanClearedAt', to_jsonb(clock_timestamp()), 'humanClearedBy', NULL),
           updated_at = clock_timestamp()
     WHERE id = s.id;
    INSERT INTO public.moderation_events (subject_type, subject_id, event_type, actor_type, actor_id, previous_state, new_state, reason_codes)
    VALUES ('user_profile', s.subject_id, 'cleared', 'system', NULL, prev, nxt, '[]'::jsonb);
    INSERT INTO public.privilege_audit_log (actor_kind, actor_account_id, actor_tier, action_type, target_type, target_id, payload,
                                            step_up_verified, operation_id)
    VALUES ('system', NULL, NULL, 'content_cleared', 'content', 'user_profile:' || s.subject_id,
            jsonb_build_object('subjectType', 'user_profile', 'previousState', prev, 'newState', nxt, 'reasonCodes', '[]'::jsonb, 'note', note),
            false, 'platform-sweep-migration-69');
    INSERT INTO m69_outcome VALUES ('released', NULL);
  END LOOP;
END $m69$;
SELECT outcome, coalesce(detail, '') AS detail, count(*) AS n FROM m69_outcome GROUP BY 1, 2 ORDER BY 1, 2;
COMMIT;
