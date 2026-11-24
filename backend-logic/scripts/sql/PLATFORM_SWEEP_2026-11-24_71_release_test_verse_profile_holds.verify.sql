-- Read-only checks after migration 71 (counts and states only; no account identifiers are printed).
SELECT 'personas_not_visible' AS check, visibility_state, decision_state, reason_codes::text, count(*)
  FROM public.moderation_subject_state WHERE subject_type = 'verse_profile' AND visibility_state <> 'visible' GROUP BY 2, 3, 4;
SELECT 'released_rows' AS check, count(*) AS n,
       count(*) FILTER (WHERE s.visibility_state = 'visible' AND s.decision_state = 'clean' AND s.metadata ? 'humanClearedAt') AS visible_clean_marked
  FROM public.privilege_audit_log a
  JOIN public.moderation_subject_state s ON s.subject_type = 'verse_profile' AND 'verse_profile:' || s.subject_id = a.target_id
 WHERE a.operation_id = 'platform-sweep-migration-71';
SELECT 'audit_entries' AS check, a.actor_kind, a.action_type, a.target_type, a.payload->>'note' AS note,
       a.payload->'previousState'->>'visibility' AS was, a.payload->'newState'->>'visibility' AS now, count(*)
  FROM public.privilege_audit_log a WHERE a.operation_id = 'platform-sweep-migration-71' GROUP BY 2, 3, 4, 5, 6, 7;
SELECT 'moderation_events' AS check, e.event_type, e.actor_type, e.new_state->>'note' AS note, count(*)
  FROM public.moderation_events e
 WHERE e.subject_type = 'verse_profile' AND e.event_type = 'cleared' AND e.actor_type = 'system'
   AND e.new_state->>'note' LIKE 'System error: profile check unavailable (legacy picture path)%' GROUP BY 2, 3, 4;
