-- PLATFORM-SWEEP 05 — the root-only deletion review in the portal (PS-DEL-API-008;
-- supersedes SR-PURGE-COPYREVIEW-01). Owner decision (29 Oct, Part 4): "Phase 3
-- builds the root-only portal flow." Pre-approved (A3); SENSITIVE: it lets the
-- API's role open a root privacy_request task, which until now only the
-- database owner could do (create_legal_admin_task_v1 has no service_role grant).
--
-- WHY. Both open requests (live read 29 Oct: 2 purging, both due) stop at the
-- copy-review gate on every claim, because the two reviews the purge requires
-- can only be recorded from rora-Server CLIs with the database owner's
-- credentials: the privacy_request task (create_legal_admin_task_v1, owner only),
-- the staff-record review (apply_admin_record_review_v1) and the copy-review
-- attestation (record_account_copy_review_v1). No account has ever been purged.
--
-- WHAT THIS ADDS (three functions; no table, column, constraint, RLS or existing
-- grant changes; nothing existing is replaced):
--   1. open_account_deletion_review_v1(actor, request): opens (or reuses) the
--      privacy_request task for ONE open deletion request. The subject is read
--      from the request, never passed in, so it cannot open a task about any
--      other person; only an active ROOT account may hold it; 72 hours, inside
--      the existing 7-day bound. Audited.
--   2. account_deletion_review_status_v1(task, actor, request, email): what the
--      purge's staff-record gate (assert_admin_erasure_ready_v1) would decide,
--      per candidate, without a claim and without raising. Read-only. Its loop
--      is the gate's loop line for line; the proof compares the two on every
--      verdict (tests/accountDeletionReview.pgproof.mjs).
--   3. apply_account_deletion_reviews_v1(task, actor, request, email, reviews):
--      up to 100 reviews in one transaction, each through the EXISTING writer
--      apply_admin_record_review_v1 (which re-checks the task, the record hash
--      and that the record belongs to this request). Only 'remove' and 'retain'
--      are accepted here; redaction, correction and holds stay with the
--      restricted CLI (scripts/legalAdminRecords.mjs).
--
-- UNCHANGED, deliberately: claim_account_purge_v2, assert_admin_erasure_ready_v1,
-- purge_account_database_v2, record_account_copy_review_v1, the legal hold
-- (account_child_safety_hold_v1) and runCleanupPrerequisites. The gate is not
-- weakened; this only gives the root reviewer a supported way to pass it.
--
-- Rollback (data-preserving; drops only these three functions):
--   PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.rollback.sql
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.open_account_deletion_review_v1(p_actor uuid, p_request bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r account_deletion_requests;
  t legal_admin_tasks;
  v_case text;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_actor IS NULL OR p_request IS NULL THEN RAISE EXCEPTION 'deletion_review_actor_and_request_required'; END IF;
  IF NOT EXISTS (SELECT 1 FROM privileged_accounts WHERE id = p_actor AND status = 'active' AND tier = 'root') THEN
    RAISE EXCEPTION 'task_actor_not_authorized';
  END IF;
  SELECT * INTO r FROM account_deletion_requests WHERE id = p_request FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'deletion_request_not_found'; END IF;
  IF r.status IS DISTINCT FROM 'pending' AND r.status IS DISTINCT FROM 'purging' THEN RAISE EXCEPTION 'deletion_request_not_open'; END IF;
  IF r.cleanup_user_id IS NULL THEN RAISE EXCEPTION 'deletion_request_has_no_subject'; END IF;

  v_case := 'account-deletion-request:' || r.id::text;
  -- Reuse this actor's open task for this request while it has at least an hour left.
  SELECT * INTO t FROM legal_admin_tasks
   WHERE actor_account_id = p_actor AND purpose = 'privacy_request' AND subject_user_id = r.cleanup_user_id
     AND case_reference = v_case AND closed_at IS NULL AND expires_at > v_now + interval '1 hour'
   ORDER BY expires_at DESC LIMIT 1;
  IF FOUND THEN
    RETURN jsonb_build_object('taskId', t.id, 'expiresAt', t.expires_at, 'reused', true);
  END IF;

  -- The identity reference states what the record shows and nothing more: the
  -- request row, where it came from, and whether it was forced by an operator.
  INSERT INTO legal_admin_tasks(case_reference, actor_account_id, purpose, subject_user_id, identity_review_reference, expires_at)
  VALUES (v_case, p_actor, 'privacy_request', r.cleanup_user_id,
          'account_deletion_requests:' || r.id::text || ' requested_from=' || coalesce(r.requested_from, 'unrecorded')
            || ' forced=' || r.forced::text,
          v_now + interval '72 hours')
  RETURNING * INTO t;

  -- Strings only, no identifier of the person: a payload value equal to the
  -- subject's id would make this row a staff-record candidate of its own purge.
  INSERT INTO privilege_audit_log(actor_account_id, actor_tier, action_type, target_type, target_id, payload)
  VALUES (p_actor, 'root', 'account_deletion_review_opened', 'platform', t.id::text,
          jsonb_build_object('purpose', 'privacy_request', 'authority', 'root_portal'));

  RETURN jsonb_build_object('taskId', t.id, 'expiresAt', t.expires_at, 'reused', false);
END $$;

CREATE OR REPLACE FUNCTION public.account_deletion_review_status_v1(p_task uuid, p_actor uuid, p_request bigint, p_email text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r account_deletion_requests;
  rv account_copy_reviews;
  rv_found boolean;
  candidate jsonb;
  c admin_record_controls;
  c_found boolean;
  exceptions jsonb;
  v_verdict text;
  v_items jsonb := '[]'::jsonb;
  v_pending integer := 0;
  v_total integer := 0;
  v_legacy integer;
BEGIN
  SELECT * INTO r FROM account_deletion_requests WHERE id = p_request;
  IF NOT FOUND THEN RAISE EXCEPTION 'deletion_request_not_found'; END IF;
  IF r.cleanup_user_id IS NULL THEN RAISE EXCEPTION 'deletion_request_has_no_subject'; END IF;
  PERFORM assert_legal_admin_task_v1(p_task, p_actor, r.cleanup_user_id, 'privacy_request');

  SELECT * INTO rv FROM account_copy_reviews WHERE request_id = p_request;
  rv_found := FOUND;
  -- The gate's own read of the exceptions (assert_admin_erasure_ready_v1).
  SELECT x.exceptions INTO exceptions FROM account_copy_reviews x
   WHERE x.request_id = p_request AND x.inventory_complete AND x.copy_actions_complete AND x.next_review_at > clock_timestamp();

  -- The gate's loop, line for line; a verdict where the gate would CONTINUE or RAISE.
  FOR candidate IN SELECT * FROM admin_privacy_candidates_internal_v1(r.cleanup_user_id, p_email) LOOP
    v_total := v_total + 1;
    SELECT * INTO c FROM admin_record_controls WHERE record_kind = candidate->>'kind' AND record_key = candidate->>'key';
    c_found := FOUND;
    IF NOT c_found OR c.content_hash IS DISTINCT FROM candidate->>'hash' OR c.review_due_at <= clock_timestamp() THEN
      v_verdict := 'review_required';
    ELSIF c.state NOT IN ('held','removed') AND c.erasure_clearances->r.cleanup_user_id::text->>'hash' = candidate->>'hash' THEN
      v_verdict := 'cleared';
    ELSIF ((c.state = 'held' AND c.hold_until > clock_timestamp() AND c.hold_review_at > clock_timestamp())
           OR (c.record_kind = 'audience' AND c.state = 'reviewed' AND c.expires_at > clock_timestamp()))
      AND EXISTS (SELECT 1 FROM jsonb_array_elements(coalesce(exceptions, '[]')) x
                   WHERE x->>'kind' = c.record_kind AND x->>'key' = c.record_key AND x->>'hash' = c.content_hash
                     AND x->>'assessmentReference' = c.assessment_reference AND length(btrim(x->>'reason')) > 0) THEN
      v_verdict := 'exception';
    ELSE
      v_verdict := 'erasure_or_hold_required';
    END IF;
    IF v_verdict IN ('review_required', 'erasure_or_hold_required') THEN v_pending := v_pending + 1; END IF;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'kind', candidate->>'kind', 'key', candidate->>'key', 'hash', candidate->>'hash', 'verdict', v_verdict,
      'record', candidate->'record',
      'control', CASE WHEN c_found THEN jsonb_build_object('state', c.state, 'purpose', c.purpose,
        'reviewDueAt', c.review_due_at, 'expiresAt', c.expires_at, 'hashCurrent', c.content_hash IS NOT DISTINCT FROM candidate->>'hash')
        ELSE NULL END));
  END LOOP;

  -- The same objects list_account_legacy_media_v1 walks during a claim (counted, not listed).
  SELECT count(*) INTO v_legacy FROM (
    SELECT 1 FROM verse_resources vr WHERE vr.created_by_user_id = r.cleanup_user_id
       OR EXISTS (SELECT 1 FROM verse_sub_accounts a WHERE a.id = vr.created_by_subaccount_id AND a.user_id = r.cleanup_user_id)
    UNION ALL SELECT 1 FROM channel_hub_attachment_stages s WHERE s.actor_user_id = r.cleanup_user_id) objects;

  RETURN jsonb_build_object(
    'request', jsonb_build_object('id', r.id, 'status', r.status, 'due', r.purge_after <= clock_timestamp(),
      'purgeAfter', r.purge_after, 'attempts', r.attempts, 'lastErrorCode', r.last_error_code,
      'leaseActive', coalesce(r.lease_until > clock_timestamp(), false)),
    'copyReview', CASE WHEN rv_found THEN jsonb_build_object('outcome', rv.outcome, 'reviewedAt', rv.reviewed_at,
      'nextReviewAt', rv.next_review_at, 'current', exceptions IS NOT NULL) ELSE NULL END,
    'records', jsonb_build_object('total', v_total, 'pending', v_pending, 'items', v_items),
    'legacyMediaCount', v_legacy,
    'ready', (exceptions IS NOT NULL AND v_pending = 0 AND r.status IN ('pending','purging')));
END $$;

CREATE OR REPLACE FUNCTION public.apply_account_deletion_reviews_v1(p_task uuid, p_actor uuid, p_request bigint, p_email text, p_reviews jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r account_deletion_requests;
  item jsonb;
  n integer := 0;
BEGIN
  SELECT * INTO r FROM account_deletion_requests WHERE id = p_request;
  IF NOT FOUND THEN RAISE EXCEPTION 'deletion_request_not_found'; END IF;
  IF r.status IS DISTINCT FROM 'pending' AND r.status IS DISTINCT FROM 'purging' THEN RAISE EXCEPTION 'deletion_request_not_open'; END IF;
  IF r.cleanup_user_id IS NULL THEN RAISE EXCEPTION 'deletion_request_has_no_subject'; END IF;
  IF jsonb_typeof(p_reviews) IS DISTINCT FROM 'array' OR jsonb_array_length(p_reviews) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'deletion_reviews_batch_1_to_100_required';
  END IF;
  FOR item IN SELECT * FROM jsonb_array_elements(p_reviews) LOOP
    IF coalesce(item->>'action', '') NOT IN ('remove', 'retain') THEN RAISE EXCEPTION 'deletion_review_action_not_supported'; END IF;
    IF jsonb_typeof(item->'control') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'deletion_review_control_required'; END IF;
    -- The existing writer: task authority, record hash (compare-and-set) and
    -- that the record is one of THIS request's candidates are all checked there.
    PERFORM apply_admin_record_review_v1(p_task, p_actor, r.cleanup_user_id, item->>'kind', item->>'key', item->>'hash',
      item->>'action', NULL, item->'control', p_email);
    n := n + 1;
  END LOOP;
  RETURN jsonb_build_object('applied', n);
END $$;

REVOKE ALL ON FUNCTION public.open_account_deletion_review_v1(uuid, bigint),
  public.account_deletion_review_status_v1(uuid, uuid, bigint, text),
  public.apply_account_deletion_reviews_v1(uuid, uuid, bigint, text, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.open_account_deletion_review_v1(uuid, bigint),
  public.account_deletion_review_status_v1(uuid, uuid, bigint, text),
  public.apply_account_deletion_reviews_v1(uuid, uuid, bigint, text, jsonb)
  TO service_role;

COMMIT;
