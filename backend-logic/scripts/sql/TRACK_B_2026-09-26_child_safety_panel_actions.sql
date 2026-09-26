-- ─────────────────────────────────────────────────────────────────────────────
-- CHILD-SAFETY CASE HANDLING, REACHABLE FROM THE ADMIN PANEL (Phase 8A)
--
-- WHY THIS EXISTS. `TRACK_B_2026-09-23_child_safety_cases.sql` gave the table
-- two SECURITY DEFINER functions — `open_child_safety_case_v1` and
-- `record_child_safety_report_v1` — and left assign, acknowledge and resolve as
-- ordinary UPDATEs. That was coherent while the only caller was
-- `scripts/childSafetyCase.mjs`, which connects as a superuser and can UPDATE
-- anything. It is not coherent now that the owner has asked for this workflow
-- in the admin panel: the backend reaches the database as `service_role`, which
-- holds SELECT on this table and nothing else, so three of the six operations
-- were simply unreachable from any HTTP surface.
--
-- Verified before writing, against production on 2026-09-26:
--   service_role: SELECT true, INSERT false, UPDATE false, DELETE false
--   EXECUTE on both existing functions: true
--
-- So the missing operations become definer functions in the same shape as the
-- two that already exist, rather than the alternative — granting `service_role`
-- blanket UPDATE on a child-safety table. A grant would let any future code
-- path with the service key rewrite a case; a function can insist on who is
-- asking and what transition is legal, which is what the existing two do.
--
-- EVERY function here repeats the same actor check as its predecessors:
--   active `privileged_accounts` row, tier root or admin  →  else
--   `safety_operator_required`.
-- An ordinary `mod` can triage the moderation queue. A mod cannot touch a
-- child-safety case, and this file does not change that.
--
-- WHAT IT DELIBERATELY DOES NOT DO. Nothing here can move
-- `external_report_status` to `reported`. That axis moves only through
-- `record_child_safety_report_v1`, which demands a real external reference and
-- a timestamp that is not in the future. Resolving a case is an internal act
-- and leaves the external axis exactly where it was — the two are separate
-- columns on purpose, and a panel button must not blur them.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- ── assign ───────────────────────────────────────────────────────────────────
-- Mirrors the CLI's UPDATE, including its one piece of state logic: picking the
-- case up moves `open` to `assessing`, and never disturbs a case that has
-- already moved past assessment.
CREATE OR REPLACE FUNCTION public.assign_child_safety_case_v1(
  p_case text, p_actor uuid, p_assignee uuid
) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE next_state text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  -- The assignee has to be a real operator too. Assigning a case to somebody
  -- who cannot act on it is a queue that looks handled and is not.
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_assignee AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'assignee_must_be_a_safety_operator';
  END IF;

  UPDATE child_safety_cases
     SET assigned_to = p_assignee,
         state = CASE WHEN state='open' THEN 'assessing' ELSE state END,
         updated_at = now()
   WHERE case_reference = p_case
  RETURNING state INTO next_state;

  IF next_state IS NULL THEN RAISE EXCEPTION 'case_not_found'; END IF;
  RETURN next_state;
END;
$function$;

-- ── acknowledge ──────────────────────────────────────────────────────────────
-- An acknowledgment is a reply FROM the external authority, so it is only
-- meaningful once a report was actually recorded. The WHERE clause carries that
-- rule: acknowledging a case that was never reported finds no row, which is the
-- exact confusion this table exists to prevent.
CREATE OR REPLACE FUNCTION public.acknowledge_child_safety_report_v1(
  p_case text, p_actor uuid, p_reference text
) RETURNS timestamptz
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE ack timestamptz;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_reference IS NULL OR length(btrim(p_reference)) NOT BETWEEN 1 AND 300 THEN
    RAISE EXCEPTION 'acknowledgment_reference_required';
  END IF;

  UPDATE child_safety_cases
     SET external_report_status = 'acknowledged',
         acknowledgment_reference = btrim(p_reference),
         acknowledged_at = now(),
         updated_at = now()
   WHERE case_reference = p_case
     AND external_report_status = 'reported'
  RETURNING acknowledged_at INTO ack;

  IF ack IS NULL THEN RAISE EXCEPTION 'case_not_found_or_not_reported'; END IF;
  RETURN ack;
END;
$function$;

-- ── resolve ──────────────────────────────────────────────────────────────────
-- `p_escalated` selects between the two terminal states and means "this case
-- was escalated internally", NOT "an external report was filed". The external
-- axis is untouched here by design; a caller that wants `reported` must call
-- `record_child_safety_report_v1` with a real reference.
CREATE OR REPLACE FUNCTION public.resolve_child_safety_case_v1(
  p_case text, p_actor uuid, p_resolution text, p_escalated boolean
) RETURNS text
  LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE final_state text;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM privileged_accounts WHERE id=p_actor AND status='active' AND tier IN ('root','admin')) THEN
    RAISE EXCEPTION 'safety_operator_required';
  END IF;
  IF p_resolution IS NULL OR length(btrim(p_resolution)) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'resolution_required';
  END IF;

  UPDATE child_safety_cases
     SET state = CASE WHEN p_escalated THEN 'resolved' ELSE 'closed_no_escalation' END,
         resolution = btrim(p_resolution),
         resolved_at = now(),
         updated_at = now()
   WHERE case_reference = p_case
  RETURNING state INTO final_state;

  IF final_state IS NULL THEN RAISE EXCEPTION 'case_not_found'; END IF;
  RETURN final_state;
END;
$function$;

REVOKE ALL ON FUNCTION public.assign_child_safety_case_v1(text,uuid,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.acknowledge_child_safety_report_v1(text,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.resolve_child_safety_case_v1(text,uuid,text,boolean) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.assign_child_safety_case_v1(text,uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.acknowledge_child_safety_report_v1(text,uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.resolve_child_safety_case_v1(text,uuid,text,boolean) TO service_role;

COMMIT;
