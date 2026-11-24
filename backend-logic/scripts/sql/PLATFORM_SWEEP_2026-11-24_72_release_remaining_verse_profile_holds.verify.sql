-- Read-only checks after migration 72 (counts and states only; no account identifiers are printed).
SELECT 'personas_not_visible' AS check, visibility_state, decision_state, reason_codes::text, count(*)
  FROM public.moderation_subject_state WHERE subject_type = 'verse_profile' AND visibility_state <> 'visible' GROUP BY 2, 3, 4;
SELECT 'released_rows' AS check, count(*) AS n,
       count(*) FILTER (WHERE s.visibility_state = 'visible' AND s.decision_state = 'clean' AND s.metadata ? 'humanClearedAt') AS visible_clean_marked
  FROM public.privilege_audit_log a
  JOIN public.moderation_subject_state s ON s.subject_type = 'verse_profile' AND 'verse_profile:' || s.subject_id = a.target_id
 WHERE a.operation_id = 'platform-sweep-migration-72';
SELECT 'audit_entries' AS check, a.actor_kind, a.action_type, a.target_type, a.payload->>'note' AS note,
       a.payload->'previousState'->>'visibility' AS was, a.payload->'newState'->>'visibility' AS now, count(*)
  FROM public.privilege_audit_log a WHERE a.operation_id = 'platform-sweep-migration-72' GROUP BY 2, 3, 4, 5, 6, 7;
SELECT 'moderation_events' AS check, e.event_type, e.actor_type, e.new_state->>'note' AS note, count(*)
  FROM public.moderation_events e
 WHERE e.subject_type = 'verse_profile' AND e.event_type = 'cleared' AND e.actor_type = 'system'
   AND e.new_state->>'note' LIKE 'System error: profile check unavailable (legacy picture path)%' GROUP BY 2, 3, 4;
SELECT 'named_holds' AS check, to_char(e.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS') AS hold_at,
       s.visibility_state, s.decision_state, s.metadata ? 'humanClearedAt' AS marked
  FROM public.moderation_subject_state s
  JOIN public.moderation_events e ON e.subject_type = 'verse_profile' AND e.subject_id = s.subject_id AND e.event_type = 'auto_quarantined'
 WHERE s.subject_type = 'verse_profile'
   AND (e.created_at >= '2026-11-23T19:18:09.970Z' AND e.created_at < '2026-11-23T19:18:09.971Z'
        OR e.created_at >= '2026-11-14T06:05:57.289Z' AND e.created_at < '2026-11-14T06:05:57.290Z')
 ORDER BY 2;
